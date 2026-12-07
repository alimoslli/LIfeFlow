/**
 * Draws the three home-screen shortcut icons (public/icons/shortcut-*.png, 96 x 96) from the app's own pixel art
 * (src/components/pixel/art.ts): the sun (Today), the chat bubble (the skyling) and the to-do tick. Each 16 x 16 drawing is scaled
 * 4x with nearest-neighbour (so every pixel is a whole 4 x 4 block, nothing smoothed) and centred on a rounded
 * sky-blue tile (the manifest's theme colour).
 *
 *   npx tsx scripts/shortcut-icons.ts
 */
import path from "node:path";
import sharp from "sharp";
import { COLOR, PIXEL_PALETTE, SOFT } from "../src/components/pixel/art";

const ROOT = path.resolve(__dirname, "..");
const SIZE = 96;
const SCALE = 4;
const OFFSET = (SIZE - 16 * SCALE) / 2;
const TILE = "#1f63bd";
const RADIUS = 22;

const ICONS = [
  { file: "shortcut-today.png", name: "today" },
  { file: "shortcut-skyling.png", name: "chat" },
  { file: "shortcut-todo.png", name: "todo" },
] as const;

function hex(c: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
}

function art(name: (typeof ICONS)[number]["name"]): Buffer {
  const px = Buffer.alloc(SIZE * SIZE * 4);
  for (const rows of [COLOR[name], SOFT[name] ?? []]) {
    rows.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        const c = PIXEL_PALETTE[ch];
        if (!c) return;
        const [r, g, b] = hex(c);
        for (let dy = 0; dy < SCALE; dy++)
          for (let dx = 0; dx < SCALE; dx++) {
            const i = ((OFFSET + y * SCALE + dy) * SIZE + OFFSET + x * SCALE + dx) * 4;
            px.set([r, g, b, 255], i);
          }
      }),
    );
  }
  return px;
}

export async function renderShortcutIcon(name: (typeof ICONS)[number]["name"]): Promise<Buffer> {
  const tile = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><rect width="${SIZE}" height="${SIZE}" rx="${RADIUS}" fill="${TILE}"/></svg>`,
  );
  const overlay = await sharp(art(name), { raw: { width: SIZE, height: SIZE, channels: 4 } })
    .png()
    .toBuffer();
  return sharp(tile)
    .composite([{ input: overlay }])
    .png()
    .toBuffer();
}

async function main() {
  for (const i of ICONS) {
    await sharp(await renderShortcutIcon(i.name)).toFile(path.join(ROOT, "public/icons", i.file));
    console.log("wrote public/icons/" + i.file);
  }
}

if (require.main === module) void main();
