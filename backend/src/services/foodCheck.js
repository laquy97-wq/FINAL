// Chặn ảnh không có đồ ăn. Chạy ở SERVER, trước khi lưu bài.
// Bước 1: loại ảnh đen/trắng trơn. Bước 2: model CLIP phân loại đồ ăn / không phải đồ ăn.

export const FOOD_LABELS = [
  'a photo of a dish of food',
  'a photo of a drink in a cup or glass',
  'a photo of street food at a food stall',
  'a photo of a meal on a table',
  'a photo of dessert, cake or fruit'
];
export const OTHER_LABELS = [
  'a selfie or a portrait of a person',
  'a photo of a group of people',
  'a photo of a cat, dog or other pet',
  'a screenshot of a phone or computer screen',
  'a photo of a document or a page of text',
  'a photo of a street, building or landscape',
  'a photo of a car or motorbike',
  'a photo of a room or furniture',
  'a photo of an everyday object that is not food',
  'a blurry or dark photo of nothing'
];

export const MESSAGES = {
  blank: 'Ảnh quá tối hoặc trống. Hãy chụp lại.',
  no_food: 'Không thấy món ăn hay đồ uống trong ảnh.',
  unclear: 'Chưa nhìn rõ món. Hãy chụp gần và đủ sáng hơn.'
};

// Chỉnh hai ngưỡng này sau khi thử trên ảnh thật.
export const THRESHOLDS = { accept: 0.55, reject: 0.35 };

export function decide(scores, t = THRESHOLDS) {
  const foodScore = scores.filter((s) => FOOD_LABELS.includes(s.label))
    .reduce((sum, s) => sum + s.score, 0);
  if (foodScore >= t.accept) return { ok: true, foodScore };
  const reason = foodScore < t.reject ? 'no_food' : 'unclear';
  return { ok: false, reason, message: MESSAGES[reason], foodScore };
}

export async function isBlank(buffer) {
  const { default: sharp } = await import('sharp');
  const { channels } = await sharp(buffer).removeAlpha().toColourspace('srgb').stats();
  const mean = channels.reduce((s, c) => s + c.mean, 0) / channels.length;
  const spread = Math.max(...channels.map((c) => c.stdev));
  return mean < 12 || spread < 6;
}

let modelPromise;
export async function loadModel() {
  const { pipeline } = await import('@huggingface/transformers');
  modelPromise ??= pipeline('zero-shot-image-classification', 'Xenova/clip-vit-base-patch32', { dtype: 'q8' })
    .catch((e) => { modelPromise = undefined; throw e; });
  return modelPromise;
}
async function clipScores(buffer) {
  const classify = await loadModel();
  const { RawImage } = await import('@huggingface/transformers');
  const image = await RawImage.fromBlob(new Blob([buffer]));
  return classify(image, [...FOOD_LABELS, ...OTHER_LABELS], { hypothesis_template: '{}' });
}

/**
 * Mọi ảnh trong bài đều phải có đồ ăn.
 * Trả về { ok:true } hoặc { ok:false, index, reason, message }.
 * Model lỗi thì hàm ném lỗi: server trả 503, KHÔNG cho đăng.
 */
export async function checkPostImages(buffers, { scorer = clipScores, blank = isBlank } = {}) {
  if (!buffers?.length) return { ok: false, index: 0, reason: 'blank', message: MESSAGES.blank };
  for (const [index, buffer] of buffers.entries()) {
    if (await blank(buffer)) return { ok: false, index, reason: 'blank', message: MESSAGES.blank };
    const result = decide(await scorer(buffer));
    if (!result.ok) return { index, ...result };
  }
  return { ok: true };
}
