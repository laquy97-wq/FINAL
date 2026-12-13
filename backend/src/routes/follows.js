import { fail } from '../lib.js';
import { userList, assertUserVisible } from '../queries.js';
import { notBlocked } from '../views.js';

// Theo dõi, chặn.
export default function followRoutes(route, { db }) {
  const list = (viewer, sql, params) => userList(db, viewer, sql, params);
  const visibleUser = (viewer, id) => assertUserVisible(db, viewer, id);

  route('GET', '/users/:id/followers', (ctx) => list(ctx.userId,
    `SELECT f.follower AS id FROM follows f WHERE f.followee = $2 AND ${notBlocked('f.follower')} LIMIT 200`, [ctx.params.id]));
  route('GET', '/users/:id/following', (ctx) => list(ctx.userId,
    `SELECT f.followee AS id FROM follows f WHERE f.follower = $2 AND ${notBlocked('f.followee')} LIMIT 200`, [ctx.params.id]));

  route('POST', '/users/:id/follow', async (ctx) => {
    const me = ctx.need(), id = ctx.params.id;
    if (id === me) return false;
    const off = await db.query('DELETE FROM follows WHERE follower = $1 AND followee = $2 RETURNING 1', [me, id]);
    if (off.rows[0]) return false;
    await visibleUser(me, id);
    await db.query('INSERT INTO follows VALUES ($1,$2) ON CONFLICT DO NOTHING', [me, id]);
    await ctx.notify(id, 'follow');
    return true;
  });
  route('POST', '/users/:id/block', async (ctx) => {
    const me = ctx.need(), id = ctx.params.id;
    if (id === me) return;
    const { rows } = await db.query('SELECT 1 FROM users WHERE id = $1', [id]);
    if (!rows[0]) fail(404, 'Không tìm thấy người dùng.');
    await db.query('INSERT INTO blocks VALUES ($1,$2) ON CONFLICT DO NOTHING', [me, id]);
    await db.query('DELETE FROM follows WHERE (follower = $1 AND followee = $2) OR (follower = $2 AND followee = $1)', [me, id]);
  });
  route('DELETE', '/users/:id/block', async (ctx) => {
    await db.query('DELETE FROM blocks WHERE blocker = $1 AND blocked = $2', [ctx.need(), ctx.params.id]);
  });
  route('GET', '/me/blocked', (ctx) => list(ctx.need(), 'SELECT blocked AS id FROM blocks WHERE blocker = $1', []));

}
