// Đọc cấu hình từ biến môi trường (xem .env.example). Mọi `process.env` nằm ở đây.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  if (!env.DATABASE_URL) throw new Error('Thiếu DATABASE_URL (xem .env.example).');
  if (production && env.DEV_SHOW_OTP === '1') throw new Error('Không được bật DEV_SHOW_OTP khi NODE_ENV=production.');
  return {
    port: Number(env.PORT || 3000),
    databaseUrl: env.DATABASE_URL,
    uploadDir: path.resolve(env.UPLOAD_DIR || path.join(here, '../uploads')),
    frontendDir: path.resolve(env.FRONTEND_DIR || path.join(here, '../../frontend')),
    publicUrl: env.PUBLIC_URL || '',
    foodCheck: env.FOOD_CHECK !== 'off',
    showOtp: env.DEV_SHOW_OTP === '1',
    otpWebhook: env.OTP_WEBHOOK_URL,
    corsOrigins: (env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
    secureCookies: env.COOKIE_SECURE ? env.COOKIE_SECURE === '1' : production,
    trustProxy: env.TRUST_PROXY === '1',
    vapidSubject: env.VAPID_SUBJECT || undefined
  };
}
