import { fail, str } from '../lib.js';

// Địa điểm đã lưu.
export default function placeRoutes(route, { db }) {
  const places = async (me) =>
    (await db.query('SELECT name, lat, lng FROM saved_places WHERE user_id = $1 ORDER BY at DESC', [me])).rows;
  route('GET', '/me/places', (ctx) => places(ctx.need()));
  route('POST', '/me/places', async (ctx) => {
    const me = ctx.need(), name = str(ctx.body.name, 200);
    if (!name) fail(400, 'Không tìm thấy.');
    const off = await db.query('DELETE FROM saved_places WHERE user_id = $1 AND name = $2 RETURNING 1', [me, name]);
    if (off.rows[0]) return false;
    const { lat, lng } = ctx.body;
    await db.query('INSERT INTO saved_places VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
      [me, name, Number.isFinite(lat) ? lat : null, Number.isFinite(lng) ? lng : null, Date.now()]);
    return true;
  });
}
