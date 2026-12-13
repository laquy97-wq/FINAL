// Test toàn bộ API với PostgreSQL thật. Chạy: TEST_DATABASE_URL=postgres://.../snapbite_test npm test
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, signup, fakePhoto, dbReason } from './helpers/server.js';

describe('API', { skip: dbReason || false }, () => {
  let s, a, b, guest, ua, ub, photo;
  const ok = async (p) => { const r = await p; assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };
  const post = (caption, extra) => ok(a('POST', '/posts', { photos: [{ url: photo, selfie: false }], score: 8.5, caption, place: '', address: '', area: '', lat: null, lng: null, locVis: 0, sponsored: false, ...extra }));
  const search = async (q, c = b) => (await ok(c('GET', '/posts?q=' + encodeURIComponent(q)))).map((p) => p.caption).sort();

  before(async () => {
    s = await startServer(); photo = await fakePhoto();
    a = client(s.base); b = client(s.base); guest = client(s.base);
    ua = await signup(a, 'Lan Ăn Vặt', '+84912345678'); ub = await signup(b, 'Huy', '+84987654321');
  });
  after(() => s?.stop());

  test('health: máy chủ và database còn sống', async () => {
    assert.deepEqual(await ok(guest('GET', '/health')), { ok: true });
  });

  test('đăng ký: tên ID tự tạo, mã sai bị từ chối', async () => {
    assert.equal(ua.handle, 'lan.an.vat');
    const c = client(s.base);
    const r = await ok(c('POST', '/auth/register', { name: 'Test', method: 'phone', ident: '+84900000001', password: 'matkhau123' }));
    assert.equal((await c('POST', '/auth/verify-otp', { code: '000000' })).status, 400);
    await ok(c('POST', '/auth/verify-otp', { code: r.code }));
  });

  test('đăng nhập và chặn khách', async () => {
    assert.equal((await guest('GET', '/me')).status, 401);
    assert.equal((await guest('POST', '/posts', {})).status, 401);
    assert.equal((await guest('POST', '/auth/login', { method: 'phone', ident: '0912345678', password: 'sai' })).status, 401);
    await ok(client(s.base)('POST', '/auth/login', { method: 'phone', ident: '0912345678', password: 'matkhau123' }));
  });

  test('mật khẩu yếu bị từ chối; sai quá nhiều lần bị giới hạn', async () => {
    const weak = await guest('POST', '/auth/register', { name: 'Yeu', method: 'phone', ident: '+84900000002', password: 'abc' });
    assert.equal(weak.status, 400);
    const c = client(s.base); let last;
    for (let i = 0; i < 12; i++) last = await c('POST', '/auth/login', { method: 'phone', ident: '+84911111111', password: 'x' + i });
    assert.equal(last.status, 429);
  });

  test('ảnh không có đồ ăn bị từ chối, model hỏng thì không cho đăng', async () => {
    s.state.score = 0.05;
    const r = await a('POST', '/posts', { photos: [{ url: photo }], score: 8 });
    assert.equal(r.status, 422); assert.equal(r.data.error, 'no_food');
    s.state.score = 0.95; s.state.broken = true;
    assert.equal((await a('POST', '/posts', { photos: [{ url: photo }], score: 8 })).status, 503);
    s.state.broken = false;
    assert.equal((await ok(a('GET', '/feed?tab=explore'))).length, 0);
  });

  let p1, secret;
  test('đăng bài, ảnh được lưu và tải được', async () => {
    p1 = await post('Bún bò Huế ngon', { place: 'O Xuân, Quận 1', lat: 10.77, lng: 106.7 });
    await post('Phô mai que'); await post('Phở bò');
    secret = await post('Trà sữa', { place: 'Quán Bí Mật', area: 'Quận 3', lat: 10.78, lng: 106.69, locVis: 1 });
    assert.equal((await fetch(s.base + p1.photos[0].url)).status, 200);
  });

  test('tìm kiếm: viết tắt, không dấu, kèm quận, chống chèn SQL', async () => {
    assert.deepEqual(await search('bbh'), ['Bún bò Huế ngon']);
    assert.deepEqual(await search('bbh q1'), ['Bún bò Huế ngon']);
    assert.deepEqual(await search('bbh quận 3'), []);
    assert.deepEqual(await search('pho'), ['Phở bò']);
    assert.deepEqual(await search('ts'), ['Trà sữa']);
    assert.deepEqual(await search('bún'), ['Bún bò Huế ngon']);
    assert.deepEqual(await search('xuan'), ['Bún bò Huế ngon']);
    assert.deepEqual(await search("100%' OR 1=1 --"), []);
  });

  test('quyền riêng tư vị trí, kể cả khi tìm kiếm', async () => {
    const seen = await ok(b('GET', '/posts/' + secret.id));
    assert.deepEqual([seen.place, seen.lat], ['Quận 3', null]);
    assert.deepEqual(await search('bí mật'), []);
    assert.deepEqual(await search('bí mật', a), ['Trà sữa']);
    assert.ok(!(await ok(b('GET', '/posts?pinned=true'))).some((p) => p.id === secret.id));
  });

  test('theo dõi, thích, lưu, bình luận, thông báo', async () => {
    assert.equal(await ok(b('POST', `/users/${ua.id}/follow`)), true);
    assert.equal((await ok(b('GET', '/feed?tab=following'))).length, 4);
    assert.equal(await ok(b('POST', `/posts/${p1.id}/like`)), true);
    assert.equal(await ok(b('POST', `/posts/${p1.id}/save`)), true);
    await ok(b('POST', `/posts/${p1.id}/want`));
    const saved = (await ok(b('GET', '/me/saved')))[0];
    assert.deepEqual([saved.saved, saved.want, saved.likeCount], [true, false, 1]);
    await ok(b('POST', `/posts/${p1.id}/comments`, { text: 'Ngon quá' }));
    const c = (await ok(a('GET', `/posts/${p1.id}/comments`)))[0];
    await ok(a('POST', `/posts/${p1.id}/comments`, { text: 'Cảm ơn', parentId: c.id, replyTo: 'Huy' }));
    await ok(a('PATCH', `/comments/${c.id}`, { text: 'sửa trộm' }));
    assert.equal((await ok(b('GET', `/posts/${p1.id}/comments`)))[0].text, 'Ngon quá');
    assert.equal((await ok(a('GET', '/notifications/unread-count'))).count, 4);
    await ok(a('POST', '/notifications/read'));
    assert.equal(await ok(b('POST', '/me/places', { name: 'O Xuân', lat: 10.7, lng: 106.7 })), true);
    assert.equal((await ok(b('GET', '/me/places')))[0].name, 'O Xuân');
    assert.equal((await ok(guest('GET', '/posts?place=' + encodeURIComponent('O Xuân, Quận 1')))).length, 1);
  });

  test('tin nhắn và cài đặt quyền nhận tin', async () => {
    await ok(b('POST', `/threads/${ua.id}/messages`, { text: 'Chào' }));
    await ok(b('POST', `/threads/${ua.id}/messages`, { postId: p1.id }));
    assert.equal((await ok(a('GET', '/threads')))[0].unread, true);
    assert.equal((await ok(a('GET', `/threads/${ub.id}/messages`)))[1].post.id, p1.id);
    await ok(a('PATCH', '/me/settings', { msg: 2 }));
    assert.equal((await b('POST', `/threads/${ua.id}/messages`, { text: 'x' })).status, 403);
    await ok(a('PATCH', '/me/settings', { msg: 0 }));
  });

  test('phân quyền, CSRF, trùng ID, báo cáo, chặn', async () => {
    assert.equal((await b('PATCH', `/posts/${p1.id}`, { caption: 'hack' })).status, 403);
    assert.equal((await b('DELETE', `/posts/${p1.id}`)).status, 403);
    assert.equal((await a('POST', '/posts', {}, { origin: 'https://evil.example' })).status, 403);
    assert.equal((await b('PATCH', '/me', { handle: ua.handle })).status, 409);
    await ok(b('PATCH', '/me', { avatar: photo, bio: 'hi' }));
    assert.match((await ok(b('GET', '/me'))).avatar, /^\/uploads\//);
    await ok(b('POST', '/reports', { type: 'post', targetId: p1.id, reason: 'spam' }));
    assert.ok(!(await ok(b('GET', '/feed?tab=explore'))).some((p) => p.id === p1.id));
    await ok(a('POST', `/users/${ub.id}/block`));
    assert.equal((await ok(b('GET', '/feed?tab=explore'))).length, 0);
    assert.equal((await b('GET', `/users/${ua.id}`)).status, 404);
    await ok(a('DELETE', `/users/${ub.id}/block`));
  });

  test('đặt lại mật khẩu, xóa bài, xóa tài khoản, đăng xuất', async () => {
    const r = await ok(guest('POST', '/auth/request-reset', { method: 'phone', ident: '+84912345678' }));
    await ok(guest('POST', '/auth/reset-password', { code: r.code, password: 'matkhaumoi1' }));
    assert.equal((await a('GET', '/me')).status, 401);
    await ok(a('POST', '/auth/login', { method: 'phone', ident: '+84912345678', password: 'matkhaumoi1' }));
    await ok(a('DELETE', `/posts/${p1.id}`));
    assert.equal((await fetch(s.base + p1.photos[0].url)).status, 404);
    await ok(a('DELETE', '/me'));
    await ok(b('POST', '/auth/logout'));
    assert.equal((await b('GET', '/me')).status, 401);
  });
});
