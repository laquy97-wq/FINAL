import { fail, str } from '../lib.js';

// Chỉ nhận đúng các trường được phép (không cho client tự đặt author, id, ngày đăng...).
export function postFields(b) {
  const o = {};
  if (b.score !== undefined) {
    const s = Number(b.score);
    if (!(s >= 1 && s <= 10)) fail(400, 'Điểm phải từ 1.0 đến 10.0.');
    o.score = Math.round(s * 10) / 10;
  }
  for (const [k, max] of [['caption', 500], ['place', 120], ['address', 200], ['area', 120]])
    if (b[k] !== undefined) o[k] = str(b[k], max);
  if (b.lat !== undefined || b.lng !== undefined) {
    const ok = Number.isFinite(b.lat) && Number.isFinite(b.lng) && Math.abs(b.lat) <= 90 && Math.abs(b.lng) <= 180;
    o.lat = ok ? b.lat : null; o.lng = ok ? b.lng : null;
  }
  if (b.locVis !== undefined) o.loc_vis = [0, 1, 2].includes(b.locVis) ? b.locVis : 2;
  if (b.sponsored !== undefined) o.sponsored = !!b.sponsored;
  return o;
}
