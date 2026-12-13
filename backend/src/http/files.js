// Phục vụ giao diện, ảnh/video đã tải lên và các file tĩnh của frontend.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fail } from '../lib.js';

// File tĩnh trong frontend/public (thông báo đẩy, cài lên màn hình chính).
const STATIC = {
  '/sw.js': 'text/javascript; charset=utf-8', '/manifest.webmanifest': 'application/manifest+json',
  '/icon-192.png': 'image/png', '/icon-512.png': 'image/png'
};
const UPLOAD = /^\/uploads\/([A-Za-z0-9_-]+\.(jpg|mp4))$/;

export function createFiles({ uploadDir, frontendDir }) {
  // iPhone chỉ phát video khi máy chủ trả được từng đoạn (Range).
  async function sendUpload(req, res, name, ext) {
    const file = await readFile(path.join(uploadDir, name)).catch(() => fail(404, 'Không tìm thấy.'));
    const headers = {
      'Content-Type': ext === 'mp4' ? 'video/mp4' : 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000, immutable', 'Accept-Ranges': 'bytes'
    };
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0, file.length - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), file.length - 1) : file.length - 1;
      if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${file.length}` }); return res.end(); }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${file.length}`, 'Content-Length': end - start + 1 });
      return res.end(file.subarray(start, end + 1));
    }
    res.writeHead(200, { ...headers, 'Content-Length': file.length });
    res.end(file);
  }

  async function sendPage(res) {
    const html = await readFile(path.join(frontendDir, 'dist/index.html'), 'utf8');
    // Bật chế độ máy chủ cho giao diện mà không phải sửa file build.
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(html.replace('<script>', () => `<script>window.SNAPBITE_CONFIG={apiBaseUrl:'/v1'};</script>\n<script>`));
  }

  /** Trả về true nếu đã xử lý yêu cầu. */
  return async function serve(req, res, pathname) {
    const upload = UPLOAD.exec(pathname);
    if (upload) { await sendUpload(req, res, upload[1], upload[2]); return true; }
    if (STATIC[pathname]) {
      const file = await readFile(path.join(frontendDir, 'public', pathname));
      res.writeHead(200, { 'Content-Type': STATIC[pathname], 'Cache-Control': 'no-cache' });
      res.end(file);
      return true;
    }
    if (pathname === '/') { await sendPage(res); return true; }
    return false;
  };
}
