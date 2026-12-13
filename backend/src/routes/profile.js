import { fail, str } from '../lib.js';
import { notBlocked } from '../views.js';
import { users } from '../views.js';
import { userList, assertUserVisible } from '../queries.js';
import { decodeDataUrl, mediaUrls } from '../services/images.js';

// Hồ sơ của tôi và xem hồ sơ người khác.
export default function profileRoutes(route, { db, images }) {
  const list = (viewer, sql, params) => userList(db, viewer, sql, params);
  const visibleUser = (viewer, id) => assertUserVisible(db, viewer, id);

  route('PATCH', '/me', async (ctx) => {
    const me = ctx.need(), b = ctx.body, set = [], params = [me], old = [];
    const put = (col, v) => { params.push(v); set.push(`${col} = $${params.length}`); };
    if (b.name !== undefined) { const v = str(b.name, 60); if (v.length < 2) fail(400, 'Tên và ID cần ít nhất 2 ký tự.'); put('name', v); }
    if (b.handle !== undefined) {
      const v = str(b.handle, 30).toLowerCase();
      if (!/^[a-z0-9._]{2,30}$/.test(v)) fail(400, 'Tên và ID cần ít nhất 2 ký tự.');
      put('handle', v);
    }
    if (b.bio !== undefined) put('bio', str(b.bio, 300));
    const { rows } = await db.query('SELECT avatar, cover FROM users WHERE id = $1', [me]);
    for (const [key, size] of [['avatar', 480], ['cover', 1200]]) {
      if (b[key] === undefined) continue;
      put(key, b[key] === '' ? '' : await images.save(decodeDataUrl(b[key]), size));
      old.push(rows[0][key]);
    }
    if (!set.length) return;
    try { await db.query(`UPDATE users SET ${set.join(', ')} WHERE id = $1`, params); }
    catch (e) { if (e.code === '23505') fail(409, 'ID này đã có người dùng.'); throw e; }
    await images.remove(old);
  });

  route('DELETE', '/me', async (ctx) => {
    const me = ctx.need();
    const u = await db.query('SELECT avatar, cover FROM users WHERE id = $1', [me]);
    const p = await db.query('SELECT photos FROM posts WHERE author_id = $1', [me]);
    await db.query('DELETE FROM users WHERE id = $1', [me]);
    await images.remove([u.rows[0].avatar, u.rows[0].cover, ...p.rows.flatMap((r) => mediaUrls(r.photos))]);
    ctx.setCookie('sb_session', '', 0);
  });

  route('GET', '/users', async (ctx) => {
    const q = str(ctx.query.q, 60).replace(/[\\%_]/g, '\\$&');
    return list(ctx.userId, `SELECT u.id FROM users u WHERE u.id IS DISTINCT FROM $1::text AND ${notBlocked('u.id')}
      AND sb_unaccent(lower(u.name || ' ' || u.handle)) LIKE '%' || sb_unaccent(lower($2)) || '%' ORDER BY u.name LIMIT 30`, [q]);
  });
  route('GET', '/users/:id', async (ctx) => {
    await visibleUser(ctx.userId, ctx.params.id);
    return (await users(db, ctx.userId, [ctx.params.id]))[0];
  });
}
