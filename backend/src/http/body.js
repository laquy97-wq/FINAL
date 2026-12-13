import { HttpError } from '../lib.js';

const MAX_BODY = 42 * 1024 * 1024; // đủ cho 5 ảnh + đoạn Live dạng base64

export function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new HttpError(413, 'Ảnh quá lớn.')); req.removeAllListeners('data'); req.resume(); }
      else chunks.push(c);
    });
    req.on('error', reject);
    req.on('end', () => {
      if (!size) return resolve({});
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(body && typeof body === 'object' ? body : {});
      } catch { reject(new HttpError(400, 'Dữ liệu không hợp lệ.')); }
    });
  });
}
