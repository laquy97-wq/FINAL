// Đối tượng `ctx` truyền cho mọi route: người dùng hiện tại, cookie, thông báo.
import { fail, newId, sha } from '../lib.js';
import { PREF } from '../services/push.js';

export async function createContext(req, url, { db, push, config }) {
  const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((c) => c.length === 2));
  const setCookies = [];
  const secure = config.secureCookies, cross = (config.corsOrigins || []).length && secure;
  const ctx = {
    cookies, setCookies, query: Object.fromEntries(url.searchParams), userId: null, sessionHash: null, params: {}, body: {},
    ip: (config.trustProxy && req.headers['x-forwarded-for']?.split(',').pop().trim()) || req.socket.remoteAddress,
    setCookie(name, value, maxAge) {
      setCookies.push(`${name}=${value}; Path=/; HttpOnly; Max-Age=${Math.floor(maxAge)}; SameSite=${cross ? 'None' : 'Lax'}${secure ? '; Secure' : ''}`);
    },
    need() { return ctx.userId || fail(401, 'Bạn cần đăng nhập.'); },
    // Ghi thông báo trong app và đẩy tới thiết bị của người nhận (nếu họ bật).
    async notify(to, type, postId = null, text = null) {
      if (!ctx.userId || to === ctx.userId) return;
      const { rows } = await db.query('SELECT settings FROM users WHERE id = $1', [to]);
      if (!rows[0] || rows[0].settings.notif[PREF[type]] === false) return;
      await db.query('INSERT INTO notifications (id,to_id,from_id,type,post_id,text,at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [newId(), to, ctx.userId, type, postId, text, Date.now()]);
      ctx.push(to, type, postId ? `PostDetail?id=${postId}` : `Profile?id=${ctx.userId}`);
    },
    // Gửi nền: người thao tác không phải chờ máy chủ đẩy.
    push(to, type, url_) { push.notify(to, type, ctx.userId, url_).catch((e) => console.warn('push:', e.message)); }
  };
  if (cookies.sb_session) {
    ctx.sessionHash = sha(cookies.sb_session);
    const { rows } = await db.query('SELECT user_id FROM sessions WHERE token = $1 AND expires_at > $2', [ctx.sessionHash, Date.now()]);
    ctx.userId = rows[0]?.user_id || null;
  }
  return ctx;
}
