// Kiểm tra và xử lý ảnh + đoạn Live của một bài đăng trước khi lưu.
import { fail } from '../lib.js';
import { decodeDataUrl } from './images.js';
import { decodeVideo, processLive } from './video.js';

export const MAX_PHOTOS = 5;
const ERRORS = {
  blank: 'Ảnh {n} quá tối hoặc trống. Hãy chụp lại.',
  no_food: 'Ảnh {n} không có món ăn hay đồ uống nên không đăng được.',
  unclear: 'Ảnh {n} chưa nhìn rõ món. Hãy chụp gần và đủ sáng hơn.'
};
const LIVE_ERROR = 'Đoạn Live của ảnh {n} không thấy món ăn. Hãy chụp lại.';

/**
 * `list` là mảng { url (data URL), selfie, live (data URL video, tùy chọn) } từ client.
 * Trả về { buffers, live } với live[i] = { video, frames } đã chuyển sang MP4.
 * Ném lỗi 4xx nếu ảnh/Live không hợp lệ hoặc không có đồ ăn; 503 nếu chưa kiểm tra được.
 */
export async function verifyPostMedia(list, foodCheck) {
  if (!Array.isArray(list) || !list.length) fail(400, 'Hãy chụp ít nhất 1 ảnh.');
  if (list.length > MAX_PHOTOS) fail(400, 'Mỗi bài tối đa 5 ảnh.');
  const buffers = list.map((p) => decodeDataUrl(p?.url));
  const clips = list.map((p) => (p?.live ? decodeVideo(p.live) : null));
  const verify = async (images) => {
    try { return await foodCheck(images); }
    catch (e) { console.error('food check:', e.message); return fail(503, 'Chưa kiểm tra được ảnh. Hãy thử lại sau.'); }
  };

  const check = await verify(buffers);
  if (!check.ok) {
    const key = ERRORS[check.reason] || ERRORS.no_food, n = (check.index || 0) + 1;
    fail(422, key.replace('{n}', n), { error: check.reason, key, vars: { n } });
  }

  // Đoạn quay cũng phải là đồ ăn: ít nhất một nửa số khung lấy mẫu đạt.
  const live = [];
  for (const [i, clip] of clips.entries()) {
    if (!clip) continue;
    live[i] = await processLive(clip, !!list[i].selfie);
    let passed = 0;
    for (const frame of live[i].frames) if ((await verify([frame])).ok) passed++;
    if (passed * 2 < live[i].frames.length)
      fail(422, LIVE_ERROR.replace('{n}', i + 1), { error: 'live_no_food', key: LIVE_ERROR, vars: { n: i + 1 } });
  }
  return { buffers, live };
}

// Lưu ảnh (và video) ra đĩa. Trả về mảng photos để ghi vào DB; lỗi giữa chừng thì tự dọn.
export async function storePostMedia(images, list, { buffers, live }, save) {
  const photos = [];
  try {
    for (const [i, buffer] of buffers.entries()) {
      const photo = { url: await images.save(buffer), selfie: !!list[i].selfie };
      photos.push(photo);
      if (live[i]) photo.live = await images.saveVideo(live[i].video);
    }
    return await save(photos);
  } catch (e) {
    await images.remove(photos.flatMap((p) => [p.url, p.live]).filter(Boolean));
    throw e;
  }
}
