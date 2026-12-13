import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPostImages, decide, FOOD_LABELS, OTHER_LABELS } from '../src/services/foodCheck.js';

// Điểm giả: chỉ kiểm tra luật quyết định, KHÔNG kiểm tra độ chính xác của model.
const fake = (p) => [{ label: FOOD_LABELS[0], score: p }, { label: OTHER_LABELS[0], score: 1 - p }];
const notBlank = async () => false;

test('ngưỡng', () => {
  assert.equal(decide(fake(0.9)).ok, true);
  assert.equal(decide(fake(0.45)).reason, 'unclear');
  assert.equal(decide(fake(0.1)).reason, 'no_food');
});
test('một ảnh không có đồ ăn thì từ chối cả bài', async () => {
  const scores = [0.9, 0.1];
  const r = await checkPostImages(['a', 'b'], { scorer: async () => fake(scores.shift()), blank: notBlank });
  assert.equal(r.ok, false);
  assert.equal(r.index, 1);
});
test('model lỗi thì không cho qua', async () => {
  await assert.rejects(checkPostImages(['a'], { scorer: async () => { throw new Error('model'); }, blank: notBlank }));
});
