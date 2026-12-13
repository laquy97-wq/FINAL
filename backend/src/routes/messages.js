import { fail, newId, str } from '../lib.js';
import { users, posts, notBlocked } from '../views.js';

export default function messageRoutes(route, { db, limit }) {
  route('GET', '/threads', async (ctx) => {
    const me = ctx.need();
    const { rows } = await db.query(
      `SELECT * FROM (SELECT DISTINCT ON (other) other, text, at, (to_id = $1 AND NOT read) AS unread FROM
         (SELECT *, CASE WHEN from_id = $1 THEN to_id ELSE from_id END AS other FROM messages WHERE $1 IN (from_id, to_id)) m
         ORDER BY other, at DESC) t WHERE ${notBlocked('t.other')} ORDER BY at DESC LIMIT 100`, [me]);
    const map = new Map((await users(db, me, rows.map((r) => r.other))).map((u) => [u.id, u]));
    return rows.map((r) => ({ user: map.get(r.other), last: r.text, at: r.at, unread: r.unread }));
  });

  route('GET', '/threads/:id/messages', async (ctx) => {
    const me = ctx.need(), other = ctx.params.id;
    await db.query('UPDATE messages SET read = true WHERE to_id = $1 AND from_id = $2', [me, other]);
    const { rows } = await db.query(
      `SELECT * FROM (SELECT * FROM messages WHERE (from_id = $1 AND to_id = $2) OR (from_id = $2 AND to_id = $1)
       ORDER BY at DESC LIMIT 200) m ORDER BY at`, [me, other]);
    const ids = rows.map((r) => r.post_id).filter(Boolean);
    const shared = new Map((ids.length ? await posts(db, me, { where: 'p.id = ANY($2::text[])', params: [ids], limit: 200 }) : [])
      .map((p) => [p.id, p]));
    return rows.map((m) => ({ id: m.id, mine: m.from_id === me, text: m.text, createdAt: m.at, read: m.read, post: shared.get(m.post_id) || null }));
  });

  route('POST', '/threads/:id/messages', async (ctx) => {
    const me = ctx.need(), to = ctx.params.id, text = str(ctx.body.text, 2000);
    limit(`msg:${me}`, 60, 60e3);
    const { rows } = await db.query(
      `SELECT (u.settings->>'msg')::int AS msg, EXISTS (SELECT 1 FROM follows f WHERE f.follower = u.id AND f.followee = $1) AS follows_me
       FROM users u WHERE u.id = $2 AND ${notBlocked('u.id')}`, [me, to]);
    const u = rows[0];
    if (!u || to === me || !(u.msg === 0 || (u.msg === 1 && u.follows_me))) fail(403, 'Người này không nhận tin nhắn từ bạn.');
    let postId = null;
    if (ctx.body.postId) {
      const [p] = await posts(db, me, { where: 'p.id = $2', params: [String(ctx.body.postId)], keepHidden: true });
      if (!p) fail(404, 'Bài đăng không còn tồn tại.');
      postId = p.id;
    }
    if (!text && !postId) fail(400, 'Hãy nhập tin nhắn.');
    await db.query('INSERT INTO messages (id,from_id,to_id,text,post_id,at) VALUES ($1,$2,$3,$4,$5,$6)',
      [newId(), me, to, text, postId, Date.now()]);
    ctx.push(to, 'message', `Chat?id=${me}`);
  });
}
