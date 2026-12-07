// Regenerate the static fallback artwork with Node 22.18+.
import { crc32, deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { escapeTime } from "../src/engine/math.ts";
import presets from "../public/art/presets.json" with { type: "json" };

function rgb(hex) {
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
}

// PNG chunks store a big-endian length and checksum around the tagged data.
function chunk(type, data) {
  const bytes = Buffer.alloc(12 + data.length);
  bytes.writeUInt32BE(data.length);
  bytes.write(type, 4, "ascii");
  data.copy(bytes, 8);
  bytes.writeUInt32BE(
    crc32(bytes.subarray(4, 8 + data.length)),
    8 + data.length,
  );
  return bytes;
}

function encodePNG(width, height, rows, colors) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 3; // Indexed color.
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("PLTE", colors),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Ordered dither preserves gradual tone changes in the 8-bit fallback.
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function render(view, width, height) {
  const stops = presets.palettes[view.palette].map(rgb);
  // Entry zero marks unescaped samples. The other entries sample the cyclic
  // gradient in sRGB, keeping the fallback small even with a Retina viewport.
  const colors = Buffer.alloc(256 * 3);
  colors.set(rgb(presets.interior));
  for (let i = 0; i < 255; i++) {
    const position = (i * stops.length) / 255;
    const index = Math.floor(position);
    const blend = position - index;
    const next = stops[(index + 1) % stops.length];
    const sample = stops[index].map((v, channel) =>
      Math.round(v + (next[channel] - v) * blend),
    );
    colors.set(sample, (1 + i) * 3);
  }
  const centerRe = Number(view.camera.re);
  const centerIm = Number(view.camera.im);
  const unitsPerPixel = Number(view.camera.width) / width;
  const stride = 1 + width; // Unfiltered scanline plus one index per pixel.
  const rows = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const im = centerIm + (height / 2 - y - 0.5) * unitsPerPixel;
    for (let x = 0; x < width; x++) {
      const re = centerRe + (x + 0.5 - width / 2) * unitsPerPixel;
      const { smooth } = escapeTime({ re, im }, view.iterations);
      if (smooth === null) continue;
      const phase = Math.log2(1 + smooth) * view.frequency + view.offset;
      const position = (phase - Math.floor(phase)) * 255;
      const threshold = (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
      rows[y * stride + 1 + x] = 1 + (Math.floor(position + threshold) % 255);
    }
  }
  return encodePNG(width, height, rows, colors);
}

for (const [id, view] of Object.entries(presets.views)) {
  const filename = id === "seahorse" ? "seahorse-valley" : id;
  const width = id === "hero" ? 1600 : 768;
  const height = id === "hero" ? 900 : 480;
  writeFileSync(
    new URL(`../public/art/${filename}.png`, import.meta.url),
    render(view, width, height),
  );
}
