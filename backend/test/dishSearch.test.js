import test from 'node:test';
import assert from 'node:assert/strict';
import { recognize } from '../src/services/dishSearch.js';

const first = (q) => recognize(q).matches[0]?.name;
const names = (q) => recognize(q).matches.map((m) => m.name);

for (const [query, dish] of [
  ['phở', 'phở'], ['pho', 'phở'], ['bun bo hue', 'bún bò huế'], ['bunbohue', 'bún bò huế'],
  ['bbh', 'bún bò huế'], ['bdmt', 'bún đậu mắm tôm'], ['bm', 'bánh mì'], ['BÁNH MỲ', 'bánh mì'],
  ['ts', 'trà sữa'], ['milk tea', 'trà sữa'], ['cf', 'cà phê'], ['com tam', 'cơm tấm'],
  ['hu tiu', 'hủ tiếu'], ['banh xeo', 'bánh xèo'], ['bánh xè', 'bánh xèo'], ['piza', 'pizza'],
  ['spagetti', 'mì ý'], ['tra sau', 'trà sữa']
]) test(`"${query}" -> ${dish}`, () => assert.equal(first(query), dish));

test('tách khu vực khỏi tên món', () => {
  const r = recognize('bbh quận 1');
  assert.equal(r.matches[0].name, 'bún bò huế');
  assert.equal(r.rest, 'quận 1');
});
test('viết tắt trùng trả về nhiều món', () => {
  for (const n of ['bánh cuốn', 'bánh canh', 'bánh chưng']) assert.ok(names('bc').includes(n), n);
});
test('đúng dấu: "phô" không ra "phở"', () => assert.ok(!names('phô mai').includes('phở')));
test('không đoán bừa', () => {
  for (const q of ['', 'quận 1', 'quán ngon gần đây', 'xyzabc']) assert.deepEqual(names(q), [], q);
});
