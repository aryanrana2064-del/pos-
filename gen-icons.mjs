import zlib from "zlib";
import fs from "fs";

// --- CRC32 ---
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function renderIcon(size) {
  const px = new Uint8Array(size * size * 4);
  const bg = [23, 23, 23];      // #171717
  const fg = [255, 255, 255];   // white letter
  const radius = size * 0.18;

  // 5x7 bitmap for "P"
  const glyph = [
    "11110",
    "10001",
    "10001",
    "11110",
    "10000",
    "10000",
    "10000",
  ];
  const cols = 5, rows = 7;
  const cell = Math.floor(size / 8);          // block size
  const gw = cols * cell, gh = rows * cell;
  const ox = Math.floor((size - gw) / 2);
  const oy = Math.floor((size - gh) / 2);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // rounded rect: transparent outside bounds or outside corner radius
      let transparent = false;
      if (x < 0 || x >= size || y < 0 || y >= size) transparent = true;
      else if (x < radius && y < radius) {
        const dx = x - radius, dy = y - radius;
        transparent = dx * dx + dy * dy > radius * radius;
      } else if (x >= size - radius && y < radius) {
        const dx = x - (size - radius), dy = y - radius;
        transparent = dx * dx + dy * dy > radius * radius;
      } else if (x < radius && y >= size - radius) {
        const dx = x - radius, dy = y - (size - radius);
        transparent = dx * dx + dy * dy > radius * radius;
      } else if (x >= size - radius && y >= size - radius) {
        const dx = x - (size - radius), dy = y - (size - radius);
        transparent = dx * dx + dy * dy > radius * radius;
      }
      if (transparent) { px[i + 3] = 0; continue; }
      // glyph test
      const gx = Math.floor((x - ox) / cell);
      const gy = Math.floor((y - oy) / cell);
      let col = bg;
      if (gx >= 0 && gx < cols && gy >= 0 && gy < rows && glyph[gy][gx] === "1") col = fg;
      px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA

  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(px.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-icon.png", 180]]) {
  fs.writeFileSync(`public/${name}`, renderIcon(size));
  console.log("wrote", name);
}
