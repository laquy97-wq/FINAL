// Đoạn Live Photo: chuyển về MP4 H.264 vuông, không tiếng, không metadata (iPhone và Android đều phát được),
// và lấy vài khung hình để kiểm tra đồ ăn. Cần ffmpeg.
import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fail } from '../lib.js';

const run = promisify(execFile);
const MAX_BYTES = 6 * 1024 * 1024;

export function decodeVideo(value) {
  const m = /^data:video\/(mp4|webm)(?:;[^;]{0,80})*?;base64,/.exec(typeof value === 'string' ? value : '');
  if (!m) fail(400, 'Đoạn Live không hợp lệ.');
  const buffer = Buffer.from(value.slice(m[0].length), 'base64');
  if (!buffer.length || buffer.length > MAX_BYTES) fail(413, 'Đoạn Live quá lớn.');
  return { buffer, format: m[1] === 'mp4' ? 'mov' : 'matroska' };
}

export async function processLive({ buffer, format }, mirror) {
  const dir = await mkdtemp(path.join(tmpdir(), 'sb-live-'));
  const ffmpeg = (args) => run('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', ...args], { timeout: 30000 });
  try {
    const input = path.join(dir, 'in'), output = path.join(dir, 'out.mp4');
    await writeFile(input, buffer);
    const filter = `crop='min(iw,ih)':'min(iw,ih)',scale=720:720${mirror ? ',hflip' : ''}`;
    // Ép định dạng đầu vào và chỉ cho đọc file, để file giả mạo không kéo được dữ liệu khác.
    await ffmpeg(['-protocol_whitelist', 'file', '-f', format, '-i', input, '-t', '3', '-an', '-vf', filter,
      '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p',
      '-map_metadata', '-1', '-movflags', '+faststart', output]);
    await ffmpeg(['-i', output, '-vf', 'fps=1.5', '-frames:v', '3', path.join(dir, 'f%d.jpg')]);
    const names = (await readdir(dir)).filter((n) => n.endsWith('.jpg'));
    if (!names.length) fail(400, 'Đoạn Live không hợp lệ.');
    return { video: await readFile(output), frames: await Promise.all(names.map((n) => readFile(path.join(dir, n)))) };
  } catch (e) {
    if (e.status) throw e;
    if (e.code === 'ENOENT') fail(503, 'Máy chủ chưa xử lý được Live Photo. Hãy tắt Live rồi chụp lại.');
    return fail(400, 'Đoạn Live không hợp lệ.');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
