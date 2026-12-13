import { users, notBlocked } from '../views.js';

export default function notificationRoutes(route, { db }) {
  route('GET', '/notifications', async (ctx) => {
    const me = ctx.need();
    const { rows } = await db.query(
      `SELECT n.* FROM notifications n WHERE n.to_id = $1 AND ${notBlocked('n.from_id')} ORDER BY n.at DESC LIMIT 50`, [me]);
    const map = new Map((await users(db, me, [...new Set(rows.map((r) => r.from_id))])).map((u) => [u.id, u]));
    return rows.map((n) => ({ type: n.type, from: map.get(n.from_id), postId: n.post_id ?? undefined, text: n.text ?? undefined, createdAt: n.at, read: n.read }));
  });
  route('POST', '/notifications/read', async (ctx) => {
    await db.query('UPDATE notifications SET read = true WHERE to_id = $1', [ctx.need()]);
  });
  route('GET', '/notifications/unread-count', async (ctx) => {
    if (!ctx.userId) return { count: 0 };
    const { rows } = await db.query('SELECT count(*)::int AS count FROM notifications WHERE to_id = $1 AND NOT read', [ctx.userId]);
    return rows[0];
  });
}
