// Chuyển dữ liệu trong DB thành JSON đúng hình dạng pubUser / pubPost của frontend.
// Quyền riêng tư vị trí và danh sách chặn được áp dụng ở đây.

// $1 luôn là id người đang xem (hoặc null).
export const notBlocked = (col) => `NOT EXISTS (SELECT 1 FROM blocks b WHERE
  (b.blocker = $1::text AND b.blocked = ${col}) OR (b.blocker = ${col} AND b.blocked = $1::text))`;

export async function users(db, viewer, ids) {
  if (!ids.length) return [];
  const { rows } = await db.query(
    `SELECT u.id, u.name, u.handle, u.bio, u.avatar, u.cover, u.method,
       (SELECT count(*)::int FROM posts p WHERE p.author_id = u.id) AS posts,
       (SELECT count(*)::int FROM follows f WHERE f.follower = u.id) AS following,
       (SELECT count(*)::int FROM follows f WHERE f.followee = u.id) AS followers,
       EXISTS (SELECT 1 FROM follows f WHERE f.follower = $1::text AND f.followee = u.id) AS is_following
     FROM users u WHERE u.id = ANY($2::text[])`, [viewer, ids]);
  const map = new Map(rows.map((u) => [u.id, {
    id: u.id, name: u.name, handle: u.handle, bio: u.bio, avatar: u.avatar, cover: u.cover,
    method: viewer === u.id ? u.method : undefined,
    postCount: u.posts, followingCount: u.following, followerCount: u.followers,
    isMe: viewer === u.id, isFollowing: u.is_following
  }]));
  return ids.map((id) => map.get(id)).filter(Boolean);
}

export async function posts(db, viewer, { where = 'TRUE', params = [], limit = 50, keepHidden = false } = {}) {
  const hide = keepHidden ? '' : 'AND NOT EXISTS (SELECT 1 FROM hidden h WHERE h.user_id = $1::text AND h.post_id = p.id)';
  const { rows } = await db.query(
    `SELECT p.*,
       (SELECT count(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
       (SELECT count(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
       EXISTS (SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = $1::text) AS liked,
       (SELECT s.want FROM saves s WHERE s.post_id = p.id AND s.user_id = $1::text) AS want
     FROM posts p WHERE ${notBlocked('p.author_id')} ${hide} AND (${where})
     ORDER BY p.created_at DESC LIMIT ${Number(limit)}`, [viewer, ...params]);
  const authors = new Map((await users(db, viewer, [...new Set(rows.map((r) => r.author_id))])).map((u) => [u.id, u]));
  return rows.map((p) => {
    const mine = viewer === p.author_id;
    const o = {
      id: p.id, author: authors.get(p.author_id), photos: p.photos, score: p.score, caption: p.caption,
      place: p.place, address: p.address, area: p.area, lat: p.lat, lng: p.lng, locVis: p.loc_vis,
      sponsored: p.sponsored, createdAt: p.created_at, likeCount: p.like_count, commentCount: p.comment_count,
      liked: p.liked, saved: p.want !== null, want: p.want === true, mine
    };
    if (!mine && p.loc_vis === 1) Object.assign(o, { place: p.area, address: '', lat: null, lng: null });
    if (!mine && p.loc_vis === 2) Object.assign(o, { place: '', address: '', area: '', lat: null, lng: null });
    return o;
  });
}
