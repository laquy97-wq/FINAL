import { fail, newId } from '../lib.js';
import { posts } from '../views.js';
import { onePost } from '../queries.js';
import { searchCondition } from '../services/search.js';
import { postFields } from '../services/postFields.js';
import { verifyPostMedia, storePostMedia } from '../services/postMedia.js';
import { mediaUrls } from '../services/images.js';

// Bảng tin, tìm kiếm, xem, đăng, sửa, xóa bài.
export default function postRoutes(route, { db, images, foodCheck, limit, pinnedLabels }) {
  const one = (viewer, id) => onePost(db, viewer, id);

  route('GET', '/feed', (ctx) => posts(db, ctx.userId, ctx.query.tab === 'following'
    ? { where: 'EXISTS (SELECT 1 FROM follows f WHERE f.follower = $1::text AND f.followee = p.author_id)' }
    : {}));

  route('GET', '/posts', (ctx) => {
    const f = ctx.query, params = [], where = [];
    const add = (v) => { params.push(v); return `$${params.length + 1}`; };
    if (f.q) where.push(searchCondition(f.q, params));
    if (Number(f.minScore)) where.push(`p.score >= ${add(Number(f.minScore))}`);
    // Lọc "đã ghim" chỉ tính toạ độ người xem được thấy.
    const seen = '(p.author_id = $1::text OR p.loc_vis = 0)';
    if (f.pinned && f.pinned !== 'false') where.push(`p.lat IS NOT NULL AND ${seen}`);
    if (f.place) {
      const name = add(String(f.place));
      const label = `CASE WHEN ${seen} THEN coalesce(nullif(p.place,''), p.address) WHEN p.loc_vis = 1 THEN p.area ELSE '' END`;
      where.push(pinnedLabels.includes(f.place)
        ? `(${label} = ${name} OR (${seen} AND p.place = '' AND p.address = '' AND p.lat IS NOT NULL))`
        : `${label} = ${name}`);
    }
    return posts(db, ctx.userId, { where: where.join(' AND ') || 'TRUE', params, limit: 200 });
  });

  route('GET', '/posts/:id', (ctx) => one(ctx.userId, ctx.params.id));
  route('GET', '/users/:id/posts', (ctx) =>
    posts(db, ctx.userId, { where: 'p.author_id = $2', params: [ctx.params.id], limit: 200 }));

  route('POST', '/posts', async (ctx) => {
    const me = ctx.need();
    limit(`post:${me}`, 30, 3600e3);
    const list = ctx.body.photos;
    const f = { score: 7, caption: '', place: '', address: '', area: '', lat: null, lng: null, loc_vis: 0, sponsored: false, ...postFields(ctx.body) };
    const media = await verifyPostMedia(list, foodCheck);
    const id = newId();
    await storePostMedia(images, list, media, (photos) => db.query(
      `INSERT INTO posts (id,author_id,photos,score,caption,place,address,area,lat,lng,loc_vis,sponsored,created_at)
       VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [id, me, JSON.stringify(photos), f.score, f.caption, f.place, f.address, f.area, f.lat, f.lng, f.loc_vis, f.sponsored, Date.now()]));
    return one(me, id);
  });

  route('PATCH', '/posts/:id', async (ctx) => {
    const me = ctx.need(), id = ctx.params.id;
    const f = postFields(ctx.body), keys = Object.keys(f); // ảnh không đổi được sau khi đăng
    const sql = keys.length
      ? `UPDATE posts SET ${keys.map((k, i) => `${k} = $${i + 3}`).join(', ')} WHERE id = $1 AND author_id = $2 RETURNING id`
      : 'SELECT id FROM posts WHERE id = $1 AND author_id = $2';
    const { rows } = await db.query(sql, [id, me, ...keys.map((k) => f[k])]);
    if (!rows[0]) fail(403, 'Không sửa được bài này.');
    return one(me, id);
  });

  route('DELETE', '/posts/:id', async (ctx) => {
    const { rows } = await db.query('DELETE FROM posts WHERE id = $1 AND author_id = $2 RETURNING photos', [ctx.params.id, ctx.need()]);
    if (!rows[0]) fail(403, 'Không xóa được bài này.');
    await images.remove(mediaUrls(rows[0].photos));
  });
}
