// Tìm bài đăng. Chỉ tìm trong phần chữ mà người xem được phép thấy.
import { recognize, dishWhere, fold } from './dishSearch.js';

const FILLER = new Set(['quan', 'ngon', 'gan', 'day', 'o', 'tai', 'mon', 'an', 'uong', 'tiem']);
const CONFIDENT = new Set(['exact', 'no_accent', 'joined', 'abbr', 'initials']);

export const visibleText = `lower(CASE
  WHEN p.author_id = $1::text OR p.loc_vis = 0 THEN concat_ws(' ', p.caption, p.place, p.address, p.area)
  WHEN p.loc_vis = 1 THEN concat_ws(' ', p.caption, p.area)
  ELSE p.caption END)`;

const like = (s) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;

/** Thêm điều kiện tìm vào params (params[0] sẽ là $2). Trả về đoạn SQL. */
export function searchCondition(q, params) {
  const text = String(q).normalize('NFC').toLowerCase().replace(/\bq\.?\s*(\d{1,2})\b/g, 'quận $1').trim().slice(0, 80);
  if (!text) return 'TRUE';
  const add = (value) => { params.push(value); return `$${params.length + 1}`; };
  // Có gõ dấu thì so đúng dấu, không gõ dấu thì bỏ dấu cả hai bên.
  const raw = () => (/[^\x00-\x7f]/.test(text)
    ? `${visibleText} LIKE ${add(like(text))}`
    : `sb_unaccent(${visibleText}) LIKE ${add(like(text))}`);

  const found = recognize(text);
  if (!found.matches.length) return raw();

  const dish = dishWhere(found, visibleText, params.length + 2);
  params.push(...dish.params);
  const parts = [dish.sql];
  const rest = fold(found.rest).split(' ').filter((w) => w && !FILLER.has(w)).join(' ');
  if (rest) parts.push(`sb_unaccent(${visibleText}) ~ ${add(`(^|[^[:alnum:]])${rest}($|[^[:alnum:]])`)}`);
  const strict = `(${parts.join(' AND ')})`;
  if (CONFIDENT.has(found.matches[0].type) && !text.includes(' ')) return strict;
  return `(${strict} OR ${raw()})`;
}
