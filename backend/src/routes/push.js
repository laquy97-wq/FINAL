import { fail } from '../lib.js';
import { validEndpoint, lang } from '../services/push.js';

export default function pushRoutes(route, { db, push }) {
  route('GET', '/push/key', async (ctx) => { ctx.need(); return { key: await push.publicKey() }; });
  route('POST', '/push/subscribe', async (ctx) => {
    ctx.need();
    const { endpoint } = ctx.body;
    if (typeof endpoint !== 'string' || !validEndpoint(endpoint)) fail(400, 'Dữ liệu không hợp lệ.');
    await db.query(
      `INSERT INTO push_subs (endpoint, session, lang) VALUES ($1,$2,$3)
       ON CONFLICT (endpoint) DO UPDATE SET session = $2, lang = $3, pending = NULL`,
      [endpoint, ctx.sessionHash, lang(ctx.body.lang)]);
  });
  route('POST', '/push/unsubscribe', async (ctx) => {
    ctx.need();
    await db.query('DELETE FROM push_subs WHERE endpoint = $1 AND session = $2', [String(ctx.body.endpoint), ctx.sessionHash]);
  });
  // Service worker gọi khi nhận được gói đẩy.
  route('POST', '/push/pending', async (ctx) => {
    ctx.need();
    const { rows } = await db.query('SELECT pending FROM push_subs WHERE endpoint = $1 AND session = $2',
      [String(ctx.body.endpoint), ctx.sessionHash]);
    return rows[0]?.pending || null;
  });
}
