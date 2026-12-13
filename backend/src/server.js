// Điểm khởi động: đọc cấu hình, nối database, lắp các dịch vụ, mở cổng.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { createImageStore } from './services/images.js';
import { createOtpSender } from './services/otp.js';
import { checkPostImages, loadModel } from './services/foodCheck.js';

const cfg = loadConfig();

const db = new pg.Pool({ connectionString: cfg.databaseUrl });
db.on('error', (e) => console.error('db:', e.message));
await db.query(await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), 'schema.sql'), 'utf8'));

if (!cfg.foodCheck) console.warn('CẢNH BÁO: FOOD_CHECK=off, ảnh không có đồ ăn vẫn đăng được.');
else loadModel().then(() => console.log('Đã sẵn sàng nhận diện đồ ăn.'),
  (e) => console.error('Chưa tải được model nhận diện đồ ăn, tạm thời không đăng bài được:', e.message));
if (cfg.showOtp) console.warn('CẢNH BÁO: DEV_SHOW_OTP=1, ai truy cập được cũng đổi được mật khẩu người khác. Chỉ dùng để thử.');

createApp({
  db, uploadDir: cfg.uploadDir, frontendDir: cfg.frontendDir,
  images: createImageStore(cfg.uploadDir, cfg.publicUrl),
  foodCheck: cfg.foodCheck ? checkPostImages : async () => ({ ok: true }),
  sendCode: createOtpSender({ webhook: cfg.otpWebhook, showCode: cfg.showOtp }),
  corsOrigins: cfg.corsOrigins, secureCookies: cfg.secureCookies, trustProxy: cfg.trustProxy,
  push: { subject: cfg.vapidSubject }
}).listen(cfg.port, () => console.log(`SnapBite: http://localhost:${cfg.port}`));
