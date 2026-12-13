import { fail } from '../lib.js';

// Gửi mã xác thực. Bản thật: đặt OTP_WEBHOOK_URL tới dịch vụ gửi SMS/email của bạn,
// máy chủ sẽ POST { method: "phone"|"email", to, code }.
export function createOtpSender({ webhook, showCode }) {
  return async (method, to, code) => {
    if (webhook) {
      const res = await fetch(webhook, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method, to, code }), signal: AbortSignal.timeout(10000)
      }).catch(() => null);
      if (!res?.ok) fail(502, 'Chưa gửi được mã. Hãy thử lại.');
      return {};
    }
    if (showCode) return { code };
    return fail(503, 'Máy chủ chưa cấu hình gửi mã.');
  };
}
