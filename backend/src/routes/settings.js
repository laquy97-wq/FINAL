// Cài đặt quyền riêng tư và thông báo.
export default function settingsRoutes(route, { db }) {
  route('GET', '/me/settings', async (ctx) =>
    (await db.query('SELECT settings FROM users WHERE id = $1', [ctx.need()])).rows[0].settings);
  route('PATCH', '/me/settings', async (ctx) => {
    const me = ctx.need(), b = ctx.body, patch = {};
    if ([0, 1, 2].includes(b.loc)) patch.loc = b.loc;
    if ([0, 1, 2].includes(b.msg)) patch.msg = b.msg;
    if (typeof b.push === 'boolean') patch.push = b.push;
    if (Array.isArray(b.notif) && b.notif.length === 5) patch.notif = b.notif.map(Boolean);
    await db.query('UPDATE users SET settings = settings || $2::jsonb WHERE id = $1', [me, patch]);
  });
}
