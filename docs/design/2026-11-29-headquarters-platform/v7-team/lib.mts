import { COLOR, MONO, PIXEL_PALETTE, SOFT } from "../../../../src/components/pixel/art";
const INK = "#262320";
const NO_GREEN: Record<string, string> = { g: "v", G: "V", e: "V", E: "V", m: "b", M: "B" };
type Rows = readonly string[];
export function rowsSvg(layers: { rows: Rows; mono?: boolean }[], px: number) {
  let d = "";
  for (const { rows, mono } of layers)
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        let ch = row[x];
        if (ch === ".") continue;
        ch = NO_GREEN[ch] ?? ch;
        const fill = mono ? "currentColor" : ch === "k" ? INK : (PIXEL_PALETTE[ch] ?? "currentColor");
        d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`;
      }
    });
  return `<svg class="px" width="${px}" height="${px}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}
function drawIcon(layers: ((set: (x: number, y: number, c: string) => void) => void)[]): string[] {
  const g: string[][] = Array.from({ length: 16 }, () => Array(16).fill("."));
  for (const layer of layers) {
    const own: string[][] = Array.from({ length: 16 }, () => Array(16).fill("."));
    layer((x, y, c) => {
      if (x >= 0 && y >= 0 && x < 16 && y < 16) own[y][x] = c;
    });
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        if (own[y][x] === "." && [own[y]?.[x - 1], own[y]?.[x + 1], own[y - 1]?.[x], own[y + 1]?.[x]].some((c) => c && c !== "." && c !== "k")) g[y][x] = "k";
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (own[y][x] !== ".") g[y][x] = own[y][x];
  }
  return g.map((r) => r.join(""));
}
const NEW: Record<string, string[]> = {
  code: drawIcon([
    (s) => {
      for (let y = 2; y <= 10; y++) for (let x = 1; x <= 14; x++) s(x, y, x === 14 || y === 10 ? "S" : "s");
      for (let y = 3; y <= 9; y++) for (let x = 2; x <= 13; x++) s(x, y, "n");
      s(1, 2, "w");
      s(2, 2, "w");
      for (const [x, y] of [[5, 4], [4, 5], [3, 6], [4, 7], [5, 8], [10, 4], [11, 5], [12, 6], [11, 7], [10, 8]]) s(x, y, "b");
      for (const [x, y] of [[8, 4], [8, 5], [7, 6], [7, 7], [6, 8]]) s(x, y, "y");
      s(7, 11, "S");
      s(8, 11, "S");
      for (let x = 5; x <= 10; x++) s(x, 12, x >= 9 ? "S" : "s");
    },
  ]),
  chip: drawIcon([
    (s) => {
      for (const p of [5, 8, 10]) {
        s(p, 1, "k"), s(p, 2, "k"), s(p, 13, "k"), s(p, 14, "k"), s(1, p, "k"), s(2, p, "k"), s(13, p, "k"), s(14, p, "k");
      }
      for (let y = 3; y <= 12; y++) for (let x = 3; x <= 12; x++) s(x, y, x === 12 || y === 12 ? "V" : "v");
      s(4, 4, "w");
      s(5, 4, "w");
      s(4, 5, "w");
      for (let y = 6; y <= 9; y++) for (let x = 6; x <= 9; x++) s(x, y, x === 9 || y === 9 ? "Y" : "y");
      s(6, 6, "c");
    },
  ]),
  megaphone: drawIcon([
    (s) => {
      for (let x = 3; x <= 12; x++) {
        const h = 1.6 + (x - 3) * 0.55;
        for (let y = Math.round(7.5 - h); y <= Math.round(7.5 + h); y++) s(x, y, x === 12 ? "c" : y >= Math.round(7.5 + h) - 1 ? "O" : "o");
      }
      for (let y = 6; y <= 9; y++) s(2, y, "n");
      s(5, 6, "c");
      s(6, 5, "c");
    },
    (s) => {
      for (let y = 10; y <= 13; y++) for (let x = 5; x <= 6; x++) s(x, y, x === 6 ? "N" : "n");
    },
  ]),
  team: drawIcon([
    (s) => {
      for (let y = 1; y <= 4; y++) for (let x = 6; x <= 9; x++) s(x, y, x === 9 || y === 4 ? "Y" : "y");
      s(6, 1, "c");
      for (const [x0, base, shade] of [[1, "b", "B"], [6, "v", "V"], [11, "r", "R"]] as [number, string, string][])
        for (let y = 10; y <= 13; y++) for (let x = x0; x <= x0 + 3; x++) s(x, y, x === x0 + 3 || y === 13 ? shade : base);
      s(1, 10, "w");
      s(6, 10, "w");
      s(11, 10, "w");
    },
    (s) => {
      for (const y of [6, 7]) s(7, y, "k"), s(8, y, "k");
      for (let x = 2; x <= 13; x++) s(x, 7, "k");
      for (const x of [2, 3, 7, 8, 12, 13]) s(x, 8, "k");
    },
  ]),
  feedback: drawIcon([
    (s) => {
      for (let y = 2; y <= 10; y++) for (let x = 1; x <= 14; x++) if (!((y === 2 || y === 10) && (x === 1 || x === 14))) s(x, y, x === 14 || y === 10 ? "R" : "r");
      s(4, 11, "r");
      s(5, 11, "R");
      s(4, 12, "R");
      s(2, 3, "p");
      s(3, 3, "p");
      for (const x of [5, 6, 9, 10]) s(x, 4, "w");
      for (let x = 4; x <= 11; x++) s(x, 5, "w");
      for (let x = 5; x <= 10; x++) s(x, 6, "w");
      for (let x = 6; x <= 9; x++) s(x, 7, "w");
      s(7, 8, "w");
      s(8, 8, "w");
    },
  ]),
};
export function icon(name: string, px = 32) {
  if (name in NEW) return rowsSvg([{ rows: NEW[name] }], px);
  if (name in MONO) return rowsSvg([{ rows: (MONO as any)[name], mono: true }], px);
  const layers: { rows: Rows }[] = [{ rows: (COLOR as any)[name] }];
  if ((SOFT as any)[name]) layers.push({ rows: (SOFT as any)[name] });
  return rowsSvg(layers, px);
}
// the Chief Design Officer's own icon: a painter's palette (the app's "pencil" reads as a clipboard at this size)
NEW.palette = drawIcon([
  (s) => {
    for (let y = 2; y <= 13; y++)
      for (let x = 1; x <= 14; x++) {
        const dx = (x - 7.5) / 6.9,
          dy = (y - 7.5) / 5.9;
        if (dx * dx + dy * dy > 1) continue;
        if ((x - 10.5) ** 2 + (y - 10.6) ** 2 < 3.2) continue; // the thumb hole
        s(x, y, x >= 12 || y >= 12 ? "D" : "d");
      }
    s(4, 3, "c");
    s(5, 3, "c");
    s(3, 4, "c");
    for (const [x, y, c] of [
      [4, 6, "r"],
      [7, 4, "y"],
      [10, 5, "b"],
      [5, 9, "v"],
    ] as [number, number, string][]) {
      s(x, y, c);
      s(x + 1, y, c);
      s(x, y + 1, c);
      s(x + 1, y + 1, c);
    }
  },
]);
