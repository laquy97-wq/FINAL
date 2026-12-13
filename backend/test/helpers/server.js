// Dựng máy chủ thật trên một database TEST. Model nhận diện ảnh được thay bằng điểm giả
// (test này kiểm tra luật của app, không kiểm tra độ chính xác của model).
import { readFile } from 'node:fs/promises';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, '../../src');

export const dbUrl = process.env.TEST_DATABASE_URL || '';
export const dbReason = !dbUrl ? 'đặt TEST_DATABASE_URL để chạy test với database'
  : !/test/i.test(new URL(dbUrl).pathname) ? 'tên database trong TEST_DATABASE_URL phải chứa chữ "test" (test sẽ xóa sạch dữ liệu)' : '';
export const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

export async function startServer() {
  if (dbReason) throw new Error(dbReason);
  const { default: pg } = await import('pg');
  const { createApp } = await import(`${src}/app.js`);
  const { createImageStore } = await import(`${src}/services/images.js`);
  const { createOtpSender } = await import(`${src}/services/otp.js`);
  const { checkPostImages, FOOD_LABELS, OTHER_LABELS } = await import(`${src}/services/foodCheck.js`);

  const db = new pg.Pool({ connectionString: dbUrl });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await db.query(await readFile(`${src}/schema.sql`, 'utf8'));

  const dir = await mkdtemp(path.join(tmpdir(), 'snapbite-test-'));
  // state.score: xác suất "có đồ ăn" mà model giả trả về. state.broken: giả lập model hỏng.
  const state = { score: 0.95, broken: false, pushes: [], pushStatus: 201 };
  const scorer = async () => {
    if (state.broken) throw new Error('model down');
    return [{ label: FOOD_LABELS[0], score: state.score }, { label: OTHER_LABELS[0], score: 1 - state.score }];
  };
  const server = createApp({
    db, uploadDir: path.join(dir, 'uploads'), frontendDir: path.join(src, '../../frontend'),
    images: createImageStore(path.join(dir, 'uploads'), ''),
    foodCheck: (buffers) => checkPostImages(buffers, { scorer }),
    sendCode: createOtpSender({ showCode: true }),
    push: { send: async (url, init) => { state.pushes.push({ url, init }); return { status: state.pushStatus }; } }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    db, state, dir, base: `http://127.0.0.1:${server.address().port}`,
    async stop() { await new Promise((r) => server.close(r)); await db.end(); await rm(dir, { recursive: true, force: true }); }
  };
}

// Một "trình duyệt": giữ cookie giữa các lần gọi.
export function client(base) {
  const jar = {};
  const call = async (method, url, body, headers = {}) => {
    const res = await fetch(`${base}/v1${url}`, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '), ...headers }
    });
    for (const c of res.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); jar[k] = v; }
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : null };
  };
  return call;
}

export async function signup(call, name, phone) {
  const reg = await call('POST', '/auth/register', { name, method: 'phone', ident: phone, password: 'matkhau123' });
  if (reg.status !== 200) throw new Error(`register ${reg.status}: ${JSON.stringify(reg.data)}`);
  const ok = await call('POST', '/auth/verify-otp', { code: reg.data.code });
  if (ok.status !== 200) throw new Error(`verify ${ok.status}`);
  return (await call('GET', '/me')).data;
}

// Ảnh giả có nhiều chi tiết (không bị coi là ảnh trơn).
export async function fakePhoto() {
  const raw = Buffer.from(Array.from({ length: 120000 }, (_, i) => (i * 7919) % 255));
  const jpeg = await sharp(raw, { raw: { width: 200, height: 200, channels: 3 } }).jpeg().toBuffer();
  return 'data:image/jpeg;base64,' + jpeg.toString('base64');
}
