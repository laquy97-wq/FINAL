import { fail, newId, str } from '../lib.js';

// Ẩn bài và báo cáo vi phạm.
export default function moderationRoutes(route, { db, limit }) {
  const hide = (me, id) => db.query(
    'INSERT INTO hidden SELECT $1::text, p.id FROM posts p WHERE p.id = $2 ON CONFLICT DO NOTHING', [me, id]);
  route('POST', '/posts/:id/hide', async (ctx) => { await hide(ctx.need(), ctx.params.id); });
  route('POST', '/reports', async (ctx) => {
    const me = ctx.need(), { type } = ctx.body, target = str(ctx.body.targetId, 40);
    if (!['post', 'user', 'comment'].includes(type) || !target) fail(400, 'Không tìm thấy.');
    limit(`report:${me}`, 30, 3600e3);
    await db.query('INSERT INTO reports VALUES ($1,$2,$3,$4,$5,$6)', [newId(), me, type, target, str(ctx.body.reason, 300), Date.now()]);
    if (type === 'post') await hide(me, target);
  });
}
