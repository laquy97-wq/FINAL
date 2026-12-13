// Truy vấn dùng chung cho nhiều route.
import { fail } from './lib.js';
import { users, posts, notBlocked } from './views.js';

export async function onePost(db, viewer, id) {
  const [p] = await posts(db, viewer, { where: 'p.id = $2', params: [id], keepHidden: true });
  if (!p) fail(404, 'Bài đăng không còn tồn tại.');
  return p;
}

// Bật/tắt một dòng (thích, lưu...). Trả về true nếu vừa bật.
export async function toggleRow(db, table, column, id, me) {
  const off = await db.query(`DELETE FROM ${table} WHERE ${column} = $1 AND user_id = $2 RETURNING 1`, [id, me]);
  if (off.rows[0]) return false;
  await db.query(`INSERT INTO ${table} (${column}, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, me]);
  return true;
}

// $1 của `sql` là người xem; câu lệnh phải trả về cột `id`.
export async function userList(db, viewer, sql, params) {
  const { rows } = await db.query(sql, [viewer, ...params]);
  return users(db, viewer, rows.map((r) => r.id));
}

export async function assertUserVisible(db, viewer, id) {
  const { rows } = await db.query(`SELECT u.id FROM users u WHERE u.id = $2 AND ${notBlocked('u.id')}`, [viewer, id]);
  if (!rows[0]) fail(404, 'Không tìm thấy người dùng.');
}
