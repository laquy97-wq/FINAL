import { fail, newId, str } from '../lib.js';
import { posts, users, notBlocked } from '../views.js';
import { onePost, toggleRow } from '../queries.js';

export default function commentRoutes(route, { db, limit }) {
  const one = (viewer, id) => onePost(db, viewer, id);
  const toggle = (table, column, id, me) => toggleRow(db, table, column, id, me);

  route('GET', '/posts/:id/comments', async (ctx) => {
    const viewer = ctx.userId;
    const [p] = await posts(db, viewer, { where: 'p.id = $2', params: [ctx.params.id], keepHidden: true });
    if (!p) return [];
    const { rows } = await db.query(
      `SELECT c.*, (SELECT count(*)::int FROM comment_likes l WHERE l.comment_id = c.id) AS like_count,
         EXISTS (SELECT 1 FROM comment_likes l WHERE l.comment_id = c.id AND l.user_id = $1::text) AS liked
       FROM comments c WHERE c.post_id = $2 AND ${notBlocked('c.author_id')} ORDER BY c.at LIMIT 500`, [viewer, p.id]);
    const authors = new Map((await users(db, viewer, [...new Set(rows.map((r) => r.author_id))])).map((u) => [u.id, u]));
    return rows.map((c) => ({
      id: c.id, parentId: c.parent_id, replyTo: c.reply_to, text: c.text, createdAt: c.at, edited: c.edited,
      author: authors.get(c.author_id), likeCount: c.like_count, liked: c.liked,
      mine: viewer === c.author_id, byOwner: c.author_id === p.author.id
    }));
  });
  route('POST', '/posts/:id/comments', async (ctx) => {
    const me = ctx.need(), p = await one(me, ctx.params.id), text = str(ctx.body.text, 1000);
    if (!text) fail(400, 'Hãy nhập bình luận.');
    limit(`comment:${me}`, 60, 600e3);
    let parent = null;
    if (ctx.body.parentId) {
      const { rows } = await db.query('SELECT id FROM comments WHERE id = $1 AND post_id = $2', [ctx.body.parentId, p.id]);
      parent = rows[0]?.id ?? null;
    }
    await db.query('INSERT INTO comments (id,post_id,author_id,parent_id,reply_to,text,at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [newId(), p.id, me, parent, str(ctx.body.replyTo, 60), text, Date.now()]);
    await ctx.notify(p.author.id, 'comment', p.id, text);
  });
  route('PATCH', '/comments/:id', async (ctx) => {
    const text = str(ctx.body.text, 1000);
    if (!text) fail(400, 'Hãy nhập bình luận.');
    await db.query('UPDATE comments SET text = $1, edited = true WHERE id = $2 AND author_id = $3', [text, ctx.params.id, ctx.need()]);
  });
  route('DELETE', '/comments/:id', async (ctx) => {
    await db.query('DELETE FROM comments WHERE id = $1 AND author_id = $2', [ctx.params.id, ctx.need()]);
  });
  route('POST', '/comments/:id/like', async (ctx) => {
    const me = ctx.need();
    const { rows } = await db.query('SELECT 1 FROM comments WHERE id = $1', [ctx.params.id]);
    if (rows[0]) await toggle('comment_likes', 'comment_id', ctx.params.id, me);
  });
}
