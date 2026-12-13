// Thông báo đẩy và Live Photo, với PostgreSQL thật.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { startServer, client, signup, fakePhoto, dbReason, hasFfmpeg } from './helpers/server.js';

const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const endpoint = 'https://fcm.googleapis.com/fcm/send/abc';

describe('thông báo đẩy', { skip: dbReason || false }, () => {
  let s, a, b, ua;
  const ok = async (p) => { const r = await p; assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };
  before(async () => {
    s = await startServer(); a = client(s.base); b = client(s.base);
    ua = await signup(a, 'Lan', '+84912345678'); await signup(b, 'Huy', '+84987654321');
  });
  after(() => s?.stop());

  test('chỉ nhận địa chỉ của dịch vụ đẩy thật, qua https', async () => {
    assert.equal((await a('POST', '/push/subscribe', { endpoint: 'https://127.0.0.1/x' })).status, 400);
    assert.equal((await a('POST', '/push/subscribe', { endpoint: 'http://fcm.googleapis.com/x' })).status, 400);
  });

  test('chưa bật thì không gửi; bật rồi gửi đúng chữ ký VAPID và nội dung theo ngôn ngữ', async () => {
    const { key } = await ok(a('GET', '/push/key'));
    await ok(a('POST', '/push/subscribe', { endpoint, lang: 'en' }));
    await ok(b('POST', `/users/${ua.id}/follow`)); await wait();
    assert.equal(s.state.pushes.length, 0);

    await ok(a('PATCH', '/me/settings', { push: true }));
    await ok(b('POST', `/threads/${ua.id}/messages`, { text: 'hi' })); await wait();
    assert.equal(s.state.pushes.length, 1);
    const m = s.state.pushes[0].init.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
    assert.equal(m[2], key);
    const raw = Buffer.from(m[2], 'base64url');
    const pub = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } });
    const [h, c, sig] = m[1].split('.');
    assert.ok(verify('sha256', Buffer.from(`${h}.${c}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
    assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, 'https://fcm.googleapis.com');
    assert.equal((await ok(a('POST', '/push/pending', { endpoint }))).body, 'New message from Huy');
    assert.equal(await ok(b('POST', '/push/pending', { endpoint })), null);
  });

  test('tôn trọng cài đặt thông báo và ngừng gửi khi đăng xuất', async () => {
    await ok(a('PATCH', '/me/settings', { notif: [true, true, true, false, false] }));
    await ok(b('POST', `/threads/${ua.id}/messages`, { text: 'hi' })); await wait();
    assert.equal(s.state.pushes.length, 1);
    await ok(a('PATCH', '/me/settings', { notif: [true, true, true, true, false] }));
    await ok(a('POST', '/auth/logout'));
    await ok(b('POST', `/threads/${ua.id}/messages`, { text: 'hi' })); await wait();
    assert.equal(s.state.pushes.length, 1);
  });

  test('thiết bị đã hủy (410) bị xóa khỏi danh sách', async () => {
    await ok(a('POST', '/auth/login', { method: 'phone', ident: '+84912345678', password: 'matkhau123' }));
    await ok(a('POST', '/push/subscribe', { endpoint, lang: 'vi' }));
    s.state.pushStatus = 410;
    await ok(b('POST', `/threads/${ua.id}/messages`, { text: 'hi' })); await wait();
    assert.equal((await s.db.query('SELECT 1 FROM push_subs')).rows.length, 0);
  });
});

describe('Live Photo', { skip: dbReason || (!hasFfmpeg && 'cần cài ffmpeg') || false }, () => {
  let s, a, photo, clip;
  const ok = async (p) => { const r = await p; assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };
  before(async () => {
    s = await startServer(); photo = await fakePhoto();
    a = client(s.base); await signup(a, 'Lan', '+84912345678');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x480:rate=30', '-t', '2.5', '-c:v', 'libvpx', '-metadata', 'title=GPS-secret', `${s.dir}/clip.webm`]);
    clip = 'data:video/webm;codecs=vp8;base64,' + readFileSync(`${s.dir}/clip.webm`).toString('base64');
  });
  after(() => s?.stop());

  test('đoạn quay thành MP4 vuông, xóa metadata, phát được từng đoạn, xóa bài thì xóa video', async () => {
    const post = await ok(a('POST', '/posts', { photos: [{ url: photo, live: clip }], score: 8 }));
    const live = post.photos[0].live;
    assert.match(live, /\.mp4$/);
    let r = await fetch(s.base + live);
    const bytes = Buffer.from(await r.arrayBuffer());
    assert.equal(r.headers.get('content-type'), 'video/mp4');
    assert.ok(!bytes.includes('GPS-secret'));
    r = await fetch(s.base + live, { headers: { range: 'bytes=0-1' } });
    assert.equal(r.status, 206); assert.equal((await r.arrayBuffer()).byteLength, 2);
    const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height', '-of', 'csv=p=0', `${s.dir}${live}`]).toString().trim();
    assert.equal(probe, 'h264,720,720');
    await ok(a('DELETE', `/posts/${post.id}`));
    assert.equal((await fetch(s.base + live)).status, 404);
  });

  test('từ chối file giả mạo video', async () => {
    const fake = 'data:video/mp4;base64,' + Buffer.from('#EXTM3U\n/etc/passwd').toString('base64');
    assert.equal((await a('POST', '/posts', { photos: [{ url: photo, live: fake }], score: 8 })).status, 400);
  });

  test('ảnh có món nhưng đoạn quay không có món thì từ chối và không để lại file', async () => {
    const before = readdirSync(`${s.dir}/uploads`).length;
    let n = 0; // lần kiểm tra đầu (ảnh) đạt, các lần sau (khung của đoạn quay) trượt
    Object.defineProperty(s.state, 'score', { get: () => (n++ === 0 ? 0.95 : 0.05), configurable: true });
    const r = await a('POST', '/posts', { photos: [{ url: photo, live: clip }], score: 8 });
    assert.equal(r.status, 422); assert.equal(r.data.error, 'live_no_food');
    assert.equal(readdirSync(`${s.dir}/uploads`).length, before);
  });
});
