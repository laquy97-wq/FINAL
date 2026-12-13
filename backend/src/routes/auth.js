import { fail, newId, newToken, newCode, sha, hashPassword, checkPassword, str } from '../lib.js';
import { users } from '../views.js';

const OTP_MS = 10 * 60e3, SESSION_MS = 30 * 86400e3;

export function normIdent(method, ident) {
  const s = str(ident, 120);
  if (method === 'email') {
    if (!/^\S+@\S+\.\S+$/.test(s)) fail(400, 'Thông tin đăng nhập chưa đúng.');
    return s.toLowerCase();
  }
  if (method !== 'phone') fail(400, 'Thông tin đăng nhập chưa đúng.');
  const digits = s.replace(/\D/g, '');
  const full = s.startsWith('+') ? `+${digits}` : `+84${digits.replace(/^0/, '')}`;
  if (full.length < 8 || full.length > 18) fail(400, 'Thông tin đăng nhập chưa đúng.');
  return full;
}

function strongPassword(p) {
  if (typeof p !== 'string' || p.length < 8 || p.length > 200 || !/[A-Za-z]/.test(p) || !/\d/.test(p))
    fail(400, 'Mật khẩu cần ít nhất 8 ký tự, gồm chữ và số.');
  return p;
}

export default function authRoutes(route, { db, sendCode, limit }) {
  async function startSession(ctx, userId) {
    const token = newToken();
    await db.query('INSERT INTO sessions VALUES ($1,$2,$3)', [sha(token), userId, Date.now() + SESSION_MS]);
    ctx.setCookie('sb_session', token, SESSION_MS / 1000);
  }
  async function startFlow(ctx, kind, data) {
    const flow = newToken(), code = newCode();
    const sent = await sendCode(data.method, data.ident, code);
    await db.query('DELETE FROM otps WHERE expires_at < $1', [Date.now()]);
    await db.query('INSERT INTO otps (flow, kind, code, data, expires_at) VALUES ($1,$2,$3,$4,$5)',
      [sha(flow), kind, sha(code), data, Date.now() + OTP_MS]);
    ctx.setCookie(`sb_${kind}`, flow, OTP_MS / 1000);
    return sent;
  }
  // Mỗi phiên mã chỉ được thử 5 lần.
  async function useFlow(ctx, kind, code, expired) {
    const key = sha(ctx.cookies[`sb_${kind}`] || '');
    const { rows } = await db.query(
      'UPDATE otps SET attempts = attempts + 1 WHERE flow = $1 AND kind = $2 AND expires_at > $3 AND attempts < 5 RETURNING *',
      [key, kind, Date.now()]);
    if (!rows[0]) fail(400, expired);
    if (code !== undefined && rows[0].code !== sha(code)) fail(400, 'Mã chưa đúng.');
    return { key, data: rows[0].data };
  }

  route('POST', '/auth/register', async (ctx) => {
    limit(`reg:${ctx.ip}`, 10, 3600e3);
    const name = str(ctx.body.name, 60), method = ctx.body.method;
    if (name.length < 2) fail(400, 'Tên và ID cần ít nhất 2 ký tự.');
    const ident = normIdent(method, ctx.body.ident);
    limit(`code:${ident}`, 5, 3600e3);
    const password = strongPassword(ctx.body.password);
    const { rows } = await db.query('SELECT 1 FROM users WHERE method = $1 AND ident = $2', [method, ident]);
    if (rows[0]) fail(409, 'Tài khoản này đã đăng ký. Hãy đăng nhập.');
    const sent = await startFlow(ctx, 'register', { name, method, ident, pass: await hashPassword(password) });
    return { needsOtp: true, ...sent };
  });

  route('POST', '/auth/resend-otp', async (ctx) => {
    const flow = await useFlow(ctx, 'register', undefined, 'Phiên đăng ký đã hết. Hãy đăng ký lại.');
    limit(`code:${flow.data.ident}`, 5, 3600e3);
    const code = newCode();
    const sent = await sendCode(flow.data.method, flow.data.ident, code);
    await db.query('UPDATE otps SET code = $1, attempts = 0 WHERE flow = $2', [sha(code), flow.key]);
    return sent;
  });

  route('POST', '/auth/verify-otp', async (ctx) => {
    const flow = await useFlow(ctx, 'register', String(ctx.body.code), 'Phiên đăng ký đã hết. Hãy đăng ký lại.');
    const d = flow.data, id = newId();
    const base = d.name.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()
      .replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 24) || 'user';
    const settings = { loc: 0, msg: 0, push: false, notif: [true, true, true, true, false] };
    for (let n = 1; ; n++) {
      const handle = n === 1 ? base : n < 50 ? base + n : base + newId().slice(0, 6).toLowerCase();
      try {
        await db.query('INSERT INTO users (id,name,handle,method,ident,pass,settings) VALUES ($1,$2,$3,$4,$5,$6,$7)',
          [id, d.name, handle, d.method, d.ident, d.pass, settings]);
        break;
      } catch (e) {
        if (e.code !== '23505') throw e;
        if (!String(e.constraint || e.message).includes('handle')) fail(409, 'Tài khoản này đã đăng ký. Hãy đăng nhập.');
      }
    }
    await db.query('DELETE FROM otps WHERE flow = $1', [flow.key]);
    await startSession(ctx, id);
  });

  route('POST', '/auth/login', async (ctx) => {
    const method = ctx.body.method, ident = normIdent(method, ctx.body.ident);
    limit(`login:${ctx.ip}`, 30, 15 * 60e3);
    limit(`login:${ident}`, 10, 15 * 60e3);
    const { rows } = await db.query('SELECT id, pass FROM users WHERE method = $1 AND ident = $2', [method, ident]);
    if (!(await checkPassword(ctx.body.password, rows[0]?.pass)) || !rows[0]) fail(401, 'Thông tin đăng nhập chưa đúng.');
    await startSession(ctx, rows[0].id);
  });

  route('POST', '/auth/request-reset', async (ctx) => {
    const method = ctx.body.method, ident = normIdent(method, ctx.body.ident);
    limit(`reset:${ctx.ip}`, 10, 3600e3);
    limit(`code:${ident}`, 5, 3600e3);
    const { rows } = await db.query('SELECT id FROM users WHERE method = $1 AND ident = $2', [method, ident]);
    if (!rows[0]) fail(404, 'Không tìm thấy tài khoản này.');
    return startFlow(ctx, 'reset', { method, ident, userId: rows[0].id });
  });

  route('POST', '/auth/reset-password', async (ctx) => {
    const password = strongPassword(ctx.body.password);
    const flow = await useFlow(ctx, 'reset', String(ctx.body.code), 'Mã chưa đúng hoặc đã hết hạn.');
    await db.query('UPDATE users SET pass = $1 WHERE id = $2', [await hashPassword(password), flow.data.userId]);
    await db.query('DELETE FROM sessions WHERE user_id = $1', [flow.data.userId]);
    await db.query('DELETE FROM otps WHERE flow = $1', [flow.key]);
  });

  route('POST', '/auth/logout', async (ctx) => {
    await db.query('DELETE FROM sessions WHERE token = $1', [sha(ctx.cookies.sb_session || '')]);
    ctx.setCookie('sb_session', '', 0);
  });

  route('GET', '/me', async (ctx) => (await users(db, ctx.need(), [ctx.userId]))[0]);
}
