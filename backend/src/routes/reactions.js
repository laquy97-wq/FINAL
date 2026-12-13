import { posts } from '../views.js';
import { onePost, toggleRow } from '../queries.js';

// Thích, lưu, "muốn thử" và danh sách đã lưu.
export default function reactionRoutes(route, { db }) {
  const one = (viewer, id) => onePost(db, viewer, id);
  const toggle = (table, column, id, me) => toggleRow(db, table, column, id, me);

  route('POST', '/posts/:id/like', async (ctx) => {
    const me = ctx.need(), p = await one(me, ctx.params.id);
    const on = await toggle('likes', 'post_id', p.id, me);
    if (on) await ctx.notify(p.author.id, 'like', p.id);
    return on;
  });
  route('POST', '/posts/:id/save', async (ctx) => {
    const me = ctx.need(), p = await one(me, ctx.params.id);
    const on = await toggle('saves', 'post_id', p.id, me);
    if (on) await ctx.notify(p.author.id, 'save', p.id);
    return on;
  });
  route('POST', '/posts/:id/want', async (ctx) => {
    await db.query('UPDATE saves SET want = NOT want WHERE user_id = $1 AND post_id = $2', [ctx.need(), ctx.params.id]);
  });
  route('GET', '/me/saved', (ctx) => {
    ctx.need();
    return posts(db, ctx.userId, { where: 'EXISTS (SELECT 1 FROM saves s WHERE s.post_id = p.id AND s.user_id = $1::text)', limit: 200 });
  });
}
