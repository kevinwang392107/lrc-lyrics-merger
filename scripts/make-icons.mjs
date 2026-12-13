// Draws the app icon into public/: PNGs for installing (192, 512, and 180
// for iPhones) and an SVG for the browser tab. Run with `node scripts/make-icons.mjs`
// after changing the shapes below; the files it writes are committed.
//
// The icon is a music note beside lyric lines in pairs (original in white,
// translation in light blue), on the app's accent colour. Everything sits
// inside the middle 80% so phones that cut the icon into a circle keep it whole.
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const SIZE = 512;
const BACKGROUND = "#2f5f8a";
const WHITE = "#ffffff";
const LIGHT_BLUE = "#a9c9e8";

/** Shapes in drawing order, on a 512 by 512 grid. */
const SHAPES = [
  { kind: "circle", cx: 165, cy: 340, r: 46, color: WHITE },
  { kind: "rect", x: 189, y: 150, w: 22, h: 190, r: 4, color: WHITE },
  { kind: "rect", x: 189, y: 150, w: 73, h: 36, r: 8, color: WHITE },
  { kind: "rect", x: 290, y: 200, w: 112, h: 22, r: 11, color: WHITE },
  { kind: "rect", x: 290, y: 236, w: 84, h: 22, r: 11, color: LIGHT_BLUE },
  { kind: "rect", x: 290, y: 290, w: 100, h: 22, r: 11, color: WHITE },
  { kind: "rect", x: 290, y: 326, w: 76, h: 22, r: 11, color: LIGHT_BLUE },
];

function contains(shape, x, y) {
  if (shape.kind === "circle") {
    return (x - shape.cx) ** 2 + (y - shape.cy) ** 2 <= shape.r ** 2;
  }
  // A rounded rectangle: the point's distance past the inner rectangle.
  const dx = Math.max(
    shape.x + shape.r - x,
    0,
    x - (shape.x + shape.w - shape.r),
  );
  const dy = Math.max(
    shape.y + shape.r - y,
    0,
    y - (shape.y + shape.h - shape.r),
  );
  return dx * dx + dy * dy <= shape.r * shape.r;
}

function rgb(hex) {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}

/** Colours each pixel from 4 by 4 samples, so edges are smooth. */
function draw(pixels) {
  const scale = SIZE / pixels;
  const samples = 4;
  const data = Buffer.alloc(pixels * pixels * 4);
  for (let py = 0; py < pixels; py++) {
    for (let px = 0; px < pixels; px++) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const x = (px + (sx + 0.5) / samples) * scale;
          const y = (py + (sy + 0.5) / samples) * scale;
          let color = BACKGROUND;
          for (const shape of SHAPES) {
            if (contains(shape, x, y)) color = shape.color;
          }
          rgb(color).forEach((value, channel) => (sum[channel] += value));
        }
      }
      const offset = (py * pixels + px) * 4;
      sum.forEach((value, channel) => {
        data[offset + channel] = Math.round(value / samples ** 2);
      });
      data[offset + 3] = 255;
    }
  }
  return data;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, body) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(body.length);
  const typed = Buffer.concat([Buffer.from(type, "ascii"), body]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typed));
  return Buffer.concat([length, typed, crc]);
}

function png(pixels) {
  const rgba = draw(pixels);
  // Each row starts with filter type 0 (none).
  const rows = Buffer.alloc(pixels * (pixels * 4 + 1));
  for (let y = 0; y < pixels; y++) {
    rgba.copy(
      rows,
      y * (pixels * 4 + 1) + 1,
      y * pixels * 4,
      (y + 1) * pixels * 4,
    );
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(pixels, 0);
  header.writeUInt32BE(pixels, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function svg() {
  const parts = SHAPES.map((shape) =>
    shape.kind === "circle"
      ? `<circle cx="${shape.cx}" cy="${shape.cy}" r="${shape.r}" fill="${shape.color}"/>`
      : `<rect x="${shape.x}" y="${shape.y}" width="${shape.w}" height="${shape.h}" rx="${shape.r}" fill="${shape.color}"/>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}"><rect width="${SIZE}" height="${SIZE}" rx="96" fill="${BACKGROUND}"/>${parts.join("")}</svg>\n`;
}

writeFileSync("public/icon-192.png", png(192));
writeFileSync("public/icon-512.png", png(512));
writeFileSync("public/apple-touch-icon.png", png(180));
writeFileSync("public/icon.svg", svg());
console.log("Wrote the icons into public/");
