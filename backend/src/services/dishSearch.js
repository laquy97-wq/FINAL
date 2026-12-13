// Nhận diện tên món từ từ khóa: không dấu, viết liền, viết tắt, gõ dở, gõ sai.
// JavaScript thuần, dùng được cho cả backend và frontend.
import { DISHES } from './dishes.js';

const clean = (s) => String(s ?? '').normalize('NFC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const fold = (s) => clean(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');

// Từ chỉ nơi chốn/tính chất: không được đoán thành món.
const STOP = new Set(('quan ngon re gan o tai day nhat mon an uong duong phuong q p hn sg ' +
  'tp hcm huyen cho nha hang tiem').split(' '));

// Chữ có dấu người dùng gõ phải khớp đúng dấu; chữ không dấu thì khớp mọi dấu.
// Nhờ vậy "phô" không ra "phở", còn "pho" vẫn ra "phở".
function accentsAgree(query, form) {
  const q = query.replace(/ /g, ''), f = form.replace(/ /g, '');
  return q.length === f.length && [...q].every((c, i) => c === fold(c) || c === f[i]);
}

// Khoảng cách Damerau-Levenshtein (thêm, xóa, thay, đảo 2 ký tự).
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

export function createDishSearch(dishes = DISHES) {
  const index = dishes.map((dish) => {
    const forms = [dish.name, ...dish.aliases].map(clean);
    const initials = forms.filter((f) => f.includes(' '))
      .map((f) => f.split(' ').map((w) => w[0]).join(''));
    return { dish, forms, abbr: dish.abbr.map(clean), initials };
  });

  function score(span, entry, atEnd) {
    const folded = fold(span), compact = folded.replace(/ /g, '');
    const single = !span.includes(' ');
    if (single && STOP.has(folded)) return null;
    let best = null;
    const take = (value, type) => { if (!best || value > best.score) best = { score: value, type }; };

    for (const form of entry.forms) {
      const ff = fold(form), fc = ff.replace(/ /g, '');
      if (span === form) take(100, 'exact');
      else if (folded === ff && accentsAgree(span, form)) take(95, 'no_accent');
      else if (compact === fc && accentsAgree(span, form)) take(90, 'joined');
      else if (atEnd && compact.length >= 3 && fc.startsWith(compact) && fc !== compact &&
               accentsAgree(span, form.replace(/ /g, '').slice(0, compact.length))) take(70, 'prefix');
      else if (compact.length >= 4 && compact[0] === fc[0]) {
        const d = distance(compact, fc);
        if (d >= 1 && d <= (compact.length >= 8 ? 2 : 1)) take(65 - 5 * d, 'typo');
      }
    }
    if (single) {
      if (entry.abbr.some((a) => a === span || fold(a) === span)) take(88, 'abbr');
      else if (compact.length >= 2 && entry.initials.some((a) => fold(a) === span)) take(75, 'initials');
    }
    return best;
  }

  /**
   * recognize("bbh quận 1") ->
   *   { matches: [{ name: 'bún bò huế', type: 'abbr', ... }], rest: 'quận 1', matched: 'bbh' }
   * Viết tắt trùng nhau (vd. "bc") trả về nhiều món trong matches.
   */
  function recognize(query, { limit = 5 } = {}) {
    const words = clean(query).split(' ').filter(Boolean).slice(0, 12);
    let top = null;
    for (let i = 0; i < words.length; i++) {
      for (let j = i + 1; j <= Math.min(words.length, i + 6); j++) {
        const span = words.slice(i, j).join(' ');
        const hits = [];
        for (const entry of index) {
          const s = score(span, entry, j === words.length);
          if (s) hits.push({ name: entry.dish.name, entry, ...s });
        }
        if (!hits.length) continue;
        hits.sort((a, b) => b.score - a.score);
        const rank = hits[0].score + 10 * (j - i - 1);
        if (!top || rank > top.rank) top = { rank, i, j, span, hits };
      }
    }
    if (!top) return { matches: [], matched: '', rest: words.join(' ') };
    const best = top.hits[0].score;
    return {
      matches: top.hits.filter((h) => h.score >= best - 10).slice(0, limit)
        .map(({ entry, ...h }) => ({ ...h, forms: entry.forms })),
      matched: top.span,
      rest: [...words.slice(0, top.i), ...words.slice(top.j)].join(' ')
    };
  }

  return { recognize };
}

export const { recognize } = createDishSearch();

const wordRegex = (s) => `(^|[^[:alnum:]])${s}($|[^[:alnum:]])`;

/**
 * Điều kiện WHERE cho PostgreSQL (cần sql/search.sql).
 * Tên món lưu CÓ dấu thì so đúng dấu; lưu KHÔNG dấu thì so không dấu.
 */
export function dishWhere(result, column, firstParam = 1) {
  const forms = result.matches.length
    ? [...new Set(result.matches.flatMap((m) => m.forms))]
    : [clean(result.rest)].filter(Boolean);
  if (!forms.length) return { sql: 'TRUE', params: [] };
  const a = `$${firstParam}`, b = `$${firstParam + 1}`;
  const col = `lower(${column})`;
  return {
    sql: `(${col} ~ ANY(${a}::text[]) OR (${col} = sb_unaccent(${col}) AND ${col} ~ ANY(${b}::text[])))`,
    params: [forms.map(wordRegex), [...new Set(forms.map(fold))].map(wordRegex)]
  };
}
