// CORS và chặn trang web lạ dùng cookie của người dùng để gọi API (CSRF).
import { fail } from '../lib.js';

/** Trả về true nếu đã trả lời xong (yêu cầu OPTIONS). */
export function guardOrigin(req, res, allowed) {
  const origin = req.headers.origin;
  let sameHost = false;
  try { sameHost = !!origin && new URL(origin).host === req.headers.host; } catch { /* origin lạ */ }
  if (origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE', 'Access-Control-Allow-Headers': 'Content-Type' });
    res.end();
    return true;
  }
  if (req.method !== 'GET' && origin && !sameHost && !allowed.includes(origin)) fail(403, 'Nguồn truy cập không được phép.');
  return false;
}
