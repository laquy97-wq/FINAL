// Ghép các phần lại: route → middleware → máy chủ HTTP. Chỉ dùng thư viện có sẵn của Node.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { HttpError, fail, createLimiter } from './lib.js';
import { createRouter } from './http/router.js';
import { createContext } from './http/context.js';
import { createFiles } from './http/files.js';
import { guardOrigin } from './http/guard.js';
import { readBody } from './http/body.js';
import { createPush } from './services/push.js';
import routes from './routes/index.js';

// Tên "Vị trí đã ghim" ở mọi ngôn ngữ, lấy từ file dịch của frontend.
function pinnedLabels(frontendDir) {
  try {
    const line = readFileSync(path.join(frontendDir, 'src/lang/strings.txt'), 'utf8')
      .split(/\r?\n/).find((l) => l.startsWith('Vị trí đã ghim|'));
    return line.split('|');
  } catch { return ['Vị trí đã ghim']; }
}

export function createApp(config) {
  const { db, frontendDir } = config;
  const router = createRouter();
  const push = createPush(db, config.push);
  const deps = {
    db, push, limit: createLimiter(), images: config.images, foodCheck: config.foodCheck,
    sendCode: config.sendCode, pinnedLabels: pinnedLabels(frontendDir)
  };
  for (const register of routes) register(router.route, deps);
  const serveFile = createFiles(config);

  async function api(req, res, url) {
    if (guardOrigin(req, res, config.corsOrigins || [])) return;
    const found = router.find(req.method, url.pathname.slice(3));
    if (!found) fail(404, 'Không tìm thấy.');
    const ctx = await createContext(req, url, { db, push, config });
    ctx.params = found.params;
    ctx.body = req.method === 'GET' ? {} : await readBody(req);
    const result = await found.handler(ctx);
    if (ctx.setCookies.length) res.setHeader('Set-Cookie', ctx.setCookies);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(result === undefined ? '' : JSON.stringify(result));
  }

  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const url = new URL(req.url, 'http://x');
      if (url.pathname.startsWith('/v1/')) return await api(req, res, url);
      if (await serveFile(req, res, url.pathname)) return;
      fail(404, 'Không tìm thấy.');
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      if (res.headersSent) return res.end();
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ message: status === 500 ? 'Có lỗi xảy ra.' : e.message, ...e.extra }));
    }
  });
}
