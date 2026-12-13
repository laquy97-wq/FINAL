// Web Push (chuẩn VAPID). Gói đẩy KHÔNG mang nội dung: service worker tự hỏi lại máy chủ,
// nên nội dung thông báo không đi qua máy chủ của Google/Apple.
import { generateKeyPairSync, createPrivateKey, sign } from 'node:crypto';

const PUSH_HOSTS = /^(fcm\.googleapis\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
export function validEndpoint(value) {
  try { const u = new URL(value); return value.length < 1000 && u.protocol === 'https:' && !u.port && PUSH_HOSTS.test(u.hostname); }
  catch { return false; }
}

const LANGS = ['vi', 'en', 'fr', 'es', 'zh', 'th', 'id'];
const TEXT = {
  like: ['{n} đã thích bài của bạn', '{n} liked your post', '{n} a aimé votre publication', 'A {n} le gustó tu publicación', '{n} 赞了你的帖子', '{n} ถูกใจโพสต์ของคุณ', '{n} menyukai postingan Anda'],
  save: ['{n} đã lưu bài của bạn', '{n} saved your post', '{n} a enregistré votre publication', '{n} guardó tu publicación', '{n} 收藏了你的帖子', '{n} บันทึกโพสต์ของคุณ', '{n} menyimpan postingan Anda'],
  comment: ['{n} đã bình luận bài của bạn', '{n} commented on your post', '{n} a commenté votre publication', '{n} comentó tu publicación', '{n} 评论了你的帖子', '{n} แสดงความคิดเห็นในโพสต์ของคุณ', '{n} mengomentari postingan Anda'],
  follow: ['{n} đã theo dõi bạn', '{n} started following you', '{n} vous suit', '{n} empezó a seguirte', '{n} 关注了你', '{n} เริ่มติดตามคุณ', '{n} mulai mengikuti Anda'],
  message: ['Tin nhắn mới từ {n}', 'New message from {n}', 'Nouveau message de {n}', 'Nuevo mensaje de {n}', '{n} 发来新消息', 'ข้อความใหม่จาก {n}', 'Pesan baru dari {n}']
};
// Vị trí trong settings.notif
export const PREF = { like: 0, save: 0, comment: 1, follow: 2, message: 3 };
export const lang = (l) => (LANGS.includes(l) ? l : 'vi');

const b64 = (v) => Buffer.from(v).toString('base64url');

async function vapidKeys(db) {
  const jwk = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' });
  await db.query(`INSERT INTO app_config VALUES ('vapid', $1) ON CONFLICT DO NOTHING`, [jwk]);
  const stored = (await db.query(`SELECT value FROM app_config WHERE key = 'vapid'`)).rows[0].value;
  return {
    privateKey: createPrivateKey({ key: stored, format: 'jwk' }),
    publicKey: b64(Buffer.concat([Buffer.from([4]), Buffer.from(stored.x, 'base64url'), Buffer.from(stored.y, 'base64url')]))
  };
}

export function createPush(db, { subject = 'mailto:admin@example.com', send = fetch } = {}) {
  let keys;
  const load = () => (keys ??= vapidKeys(db).catch((e) => { keys = undefined; throw e; }));

  async function deliver(endpoint) {
    const { privateKey, publicKey } = await load();
    const head = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
    const claims = b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }));
    const signature = b64(sign('sha256', Buffer.from(`${head}.${claims}`), { key: privateKey, dsaEncoding: 'ieee-p1363' }));
    const res = await send(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { Authorization: `vapid t=${head}.${claims}.${signature}, k=${publicKey}`, TTL: '86400', Urgency: 'high', 'Content-Length': '0' }
    });
    if (res.status === 404 || res.status === 410) await db.query('DELETE FROM push_subs WHERE endpoint = $1', [endpoint]);
    else if (res.status >= 300) console.warn('push:', res.status, new URL(endpoint).hostname);
  }

  return {
    publicKey: async () => (await load()).publicKey,
    /** Báo cho mọi thiết bị đang đăng nhập của `to`, theo cài đặt của họ. */
    async notify(to, type, fromId, url) {
      const { rows } = await db.query(
        `SELECT s.endpoint, s.lang, u.settings, f.name FROM push_subs s
         JOIN sessions x ON x.token = s.session AND x.expires_at > $3
         JOIN users u ON u.id = x.user_id JOIN users f ON f.id = $2 WHERE x.user_id = $1`, [to, fromId, Date.now()]);
      for (const s of rows) {
        if (s.settings.push !== true || s.settings.notif[PREF[type]] === false) continue;
        const body = TEXT[type][LANGS.indexOf(s.lang)].replace('{n}', () => s.name);
        await db.query('UPDATE push_subs SET pending = $2 WHERE endpoint = $1', [s.endpoint, { body, url, tag: `${type}:${fromId}` }]);
        await deliver(s.endpoint).catch((e) => console.warn('push:', e.message));
      }
    }
  };
}
