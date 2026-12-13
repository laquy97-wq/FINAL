import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fail, newToken } from '../lib.js';

// Mọi tệp (ảnh và video Live) của các ảnh trong một bài.
export const mediaUrls = (photos) => photos.flatMap((p) => [p.url, p.live]).filter(Boolean);

const MAX_BYTES = 6 * 1024 * 1024;

export function decodeDataUrl(value) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(typeof value === 'string' ? value : '');
  if (!m) fail(400, 'Ảnh không hợp lệ.');
  const buffer = Buffer.from(m[2], 'base64');
  if (!buffer.length || buffer.length > MAX_BYTES) fail(413, 'Ảnh quá lớn.');
  return buffer;
}

export function createImageStore(dir, publicUrl) {
  const prefix = `${publicUrl}/uploads/`;
  return {
    // Mã hóa lại bằng sharp: loại file giả ảnh và xóa EXIF (có thể chứa toạ độ GPS).
    async save(buffer, size = 1600) {
      const { default: sharp } = await import('sharp');
      let out;
      try {
        out = await sharp(buffer, { limitInputPixels: 40e6 }).rotate()
          .resize(size, size, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 84 }).toBuffer();
      } catch { fail(400, 'Ảnh không hợp lệ.'); }
      const name = `${newToken()}.jpg`;
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, name), out);
      return prefix + name;
    },
    async saveVideo(buffer) {
      const name = `${newToken()}.mp4`;
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, name), buffer);
      return prefix + name;
    },
    async remove(urls) {
      for (const url of urls) {
        if (typeof url !== 'string' || !url.startsWith(prefix)) continue;
        await unlink(path.join(dir, path.basename(url))).catch(() => {});
      }
    }
  };
}
