// Cho nền tảng hosting kiểm tra máy chủ còn sống và nối được database.
export default function healthRoutes(route, { db }) {
  route('GET', '/health', async () => { await db.query('SELECT 1'); return { ok: true }; });
}
