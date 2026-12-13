import { randomBytes, randomInt, scrypt, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
export const fail = (status, message, extra) => { throw new HttpError(status, message, extra); };

export const newId = () => randomBytes(12).toString('base64url');
export const newToken = () => randomBytes(32).toString('base64url');
export const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
export const newCode = () => String(randomInt(100000, 1000000));

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await scryptAsync(password, salt, 64)).toString('hex')}`;
}
export async function checkPassword(password, stored) {
  const [salt, hash] = String(stored || '00:00').split(':');
  const got = await scryptAsync(String(password), Buffer.from(salt, 'hex'), 64);
  const want = Buffer.from(hash, 'hex');
  return want.length === got.length && timingSafeEqual(got, want);
}

// Chuỗi người dùng gửi lên: cắt khoảng trắng, giới hạn độ dài.
export const str = (v, max) => (typeof v === 'string' ? v.replace(/\0/g, '').trim().slice(0, max) : '');

// Giới hạn tần suất trong bộ nhớ (đủ cho một máy chủ).
export function createLimiter() {
  const hits = new Map();
  return (key, max, windowMs) => {
    const now = Date.now();
    if (hits.size > 50000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
    let h = hits.get(key);
    if (!h || h.until < now) hits.set(key, (h = { n: 0, until: now + windowMs }));
    if (++h.n > max) fail(429, 'Bạn thao tác quá nhanh. Hãy thử lại sau.');
  };
}
