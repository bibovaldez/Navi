/**
 * Generates crisp pure-black + electric-blue NAVI chevron PNG icons
 * for Xiaomi Smart Band 10 (192x192) and iPhone 13 iOS AppIcon (1024x1024).
 * Zero external dependencies — pure Node.js zlib PNG encoder.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function renderNaviIconPng(size) {
  const stride = 1 + size * 4;
  const raw = Buffer.alloc(stride * size);
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size * 0.44;
  const rInner = size * 0.39;

  for (let y = 0; y < size; y++) {
    const rowOff = y * stride;
    raw[rowOff] = 0; // filter: None
    for (let x = 0; x < size; x++) {
      const px = rowOff + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Default pure AMOLED black background
      let r = 0, g = 0, b = 0, a = 255;

      // Subtle dark slate ring
      if (dist <= rOuter && dist >= rInner) {
        r = 30; g = 144; b = 255;
      }

      // Crisp upward navigation chevron inside ring
      const nx = dx / (size * 0.24);
      const ny = (dy + size * 0.02) / (size * 0.26);
      // Triangle tip at (0, -1), bottom-left (-0.9, 0.85), bottom-right (0.9, 0.85), inner notch at (0, 0.32)
      const inOuterTri = ny >= -1.0 && ny <= 0.85 && Math.abs(nx) <= (ny + 1.0) * 0.486;
      const inNotch = ny > 0.32 && Math.abs(nx) < (ny - 0.32) * 1.45;
      if (inOuterTri && !inNotch) {
        r = 30; g = 144; b = 255;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

const root = path.resolve(import.meta.dirname, '../..');
const bandIconPath = path.join(root, 'band-app/src/common/logo.png');
const iosIconDir = path.join(root, 'ios-companion/Assets.xcassets/AppIcon.appiconset');
fs.mkdirSync(path.dirname(bandIconPath), { recursive: true });
fs.mkdirSync(iosIconDir, { recursive: true });

fs.writeFileSync(bandIconPath, renderNaviIconPng(192));
fs.writeFileSync(path.join(iosIconDir, 'AppIcon-1024.png'), renderNaviIconPng(1024));
fs.writeFileSync(
  path.join(root, 'ios-companion/Assets.xcassets/Contents.json'),
  JSON.stringify({ info: { version: 1, author: 'xcode' } }, null, 2)
);
fs.writeFileSync(
  path.join(iosIconDir, 'Contents.json'),
  JSON.stringify({
    images: [{ filename: 'AppIcon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
    info: { version: 1, author: 'xcode' }
  }, null, 2)
);

console.log('[NAVI] Generated Band 10 icon (192x192) and iOS AppIcon (1024x1024)');
