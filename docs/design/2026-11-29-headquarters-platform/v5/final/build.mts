// HQ v5, final: "Room first", after the review round. Home IS the meeting room, in the app's own language.
// Run from the repo root: npx tsx docs/design/2026-11-29-headquarters-platform/v5/final/build.mts
// Pixel icons, the cloud tile and the sky colours come straight from the app's code. All data is made up.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COLOR, MONO, PIXEL_PALETTE, SOFT } from "../../../../../src/components/pixel/art";
import { COMPANIONS } from "../../../../../src/lib/companions";
import { pixels } from "../../../../../src/components/day-clock/companion";
import { CLOUD_PALETTES, CLOUD_TEXT } from "../../../../../src/components/skylings/cloud-tile";

const OUT = dirname(fileURLToPath(import.meta.url));
const FONTS = "../../fonts";
const INK = "#262320";

// ---------------------------------------------------------------- pixel helpers
type Rows = readonly string[];
const NO_GREEN: Record<string, string> = { g: "b", G: "B", e: "B", E: "n", m: "b", M: "B" };
function rowsSvg(layers: { rows: Rows; mono?: boolean }[], px: number, cls = "") {
  let d = "";
  for (const { rows, mono } of layers)
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        let ch = row[x];
        if (ch === ".") continue;
        ch = NO_GREEN[ch] ?? ch; // owner's rule for HQ: no green anywhere (the app's greens become sky blue)
        const fill = mono ? "currentColor" : ch === "k" ? INK : (PIXEL_PALETTE[ch] ?? "currentColor");
        d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`;
      }
    });
  return `<svg class="px ${cls}" width="${px}" height="${px}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}

/** New 16 x 16 icons in the app's style (ink outline, base, shade, highlight), for things the app doesn't have yet. */
function drawIcon(layers: ((set: (x: number, y: number, c: string) => void) => void)[]): string[] {
  const g: string[][] = Array.from({ length: 16 }, () => Array(16).fill("."));
  for (const layer of layers) {
    const own: string[][] = Array.from({ length: 16 }, () => Array(16).fill("."));
    layer((x, y, c) => {
      if (x >= 0 && y >= 0 && x < 16 && y < 16) own[y][x] = c;
    });
    // this layer's own ink edge, painted over whatever is behind it
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        if (own[y][x] === "." && [own[y]?.[x - 1], own[y]?.[x + 1], own[y - 1]?.[x], own[y + 1]?.[x]].some((c) => c && c !== "." && c !== "k"))
          g[y][x] = "k";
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
      for (let y = 3; y <= 12; y++) for (let x = 3; x <= 12; x++) s(x, y, x === 12 || y === 12 ? "B" : "b");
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
      for (const cx of [3, 12]) {
        for (let y = 2; y <= 5; y++) for (let x = cx - 1; x <= cx + 2; x++) s(x, y, x === cx + 2 ? "P" : "p");
        for (let y = 7; y <= 11; y++) for (let x = cx - 2; x <= cx + 3; x++) if (!(y === 7 && (x === cx - 2 || x === cx + 3))) s(x, y, "B");
      }
    },
    (s) => {
      for (let y = 4; y <= 8; y++) for (let x = 6; x <= 9; x++) if (!((y === 4 || y === 8) && (x === 6 || x === 9))) s(x, y, x === 9 ? "P" : "p");
      s(7, 5, "w");
      for (let y = 10; y <= 14; y++) for (let x = 4; x <= 11; x++) if (!(y === 10 && (x === 4 || x === 11))) s(x, y, x >= 10 || y === 14 ? "B" : "b");
      s(5, 11, "w");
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
  moon: drawIcon([
    (s) => {
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          const a = (x - 7.5) ** 2 + (y - 8) ** 2 <= 36;
          const b = (x - 11) ** 2 + (y - 5.5) ** 2 <= 26;
          if (a && !b) s(x, y, x + y > 15 ? "L" : "l");
        }
      s(3, 6, "w");
      s(3, 7, "w");
    },
  ]),
};

// Button glyphs as real pixel art (ink outline, base, shade, highlight), never smooth vectors.
NEW.play = drawIcon([
  (s) => {
    for (let x = 4; x <= 11; x++) {
      const a = Math.round(3 + (x - 4) * 0.62), b = Math.round(12 - (x - 4) * 0.62);
      for (let y = a; y <= b; y++) s(x, y, y > 8 ? "Y" : "y");
    }
    s(5, 5, "w"), s(5, 6, "c");
  },
]);
NEW.pause = drawIcon([
  (s) => {
    for (const x0 of [3, 9]) for (let y = 3; y <= 12; y++) for (let x = x0; x <= x0 + 3; x++) s(x, y, x === x0 + 3 || y === 12 ? "S" : "s");
    s(4, 4, "w"), s(10, 4, "w");
  },
]);
NEW.playround = drawIcon([
  (s) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x - 7.5) ** 2 + (y - 7.5) ** 2 <= 46) s(x, y, x + y > 18 ? "N" : "n");
    for (let x = 6; x <= 10; x++) {
      const a = Math.round(4 + (x - 6) * 0.8), b = Math.round(11 - (x - 6) * 0.8);
      for (let y = a; y <= b; y++) s(x, y, "w");
    }
  },
]);
NEW.more = (COLOR as any).more.map((r: string) => r.replace(/g/g, "o").replace(/G/g, "O"));

/** Any icon by name: the app's own (COLOR, MONO, SOFT) or one of the new ones above. */
function icon(name: string, px = 32, cls = "") {
  if (name in NEW) return rowsSvg([{ rows: NEW[name] }], px, cls);
  if (name in MONO) return rowsSvg([{ rows: (MONO as any)[name], mono: true }], px, cls);
  const layers: { rows: Rows }[] = [{ rows: (COLOR as any)[name] }];
  if ((SOFT as any)[name]) layers.push({ rows: (SOFT as any)[name] });
  return rowsSvg(layers, px, cls);
}

/** A skyling from the app (only for the video thumbnail: it's the app's star in the video). */
function skyling(key: string, pose: any, size: number) {
  const info = COMPANIONS.find((c) => c.key === key)!;
  const body = pixels(info, pose, 1, false)
    .map(([x, y, c]: any) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`)
    .join("");
  return `<svg class="px" width="${size}" height="${size}" viewBox="0 0 24 24" shape-rendering="crispEdges">${body}</svg>`;
}

// ---------------------------------------------------------------- people: front-facing 24 x 24 pixel portraits
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixc = (a: string, b: string, t: number) => {
  const A = hex(a), B = hex(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
};
type Style = "short" | "part" | "curtain" | "bangs" | "buzz" | "bald" | "long" | "bob" | "bun" | "afro" | "spiky";
type Look = { skin: string; hair: string; style: Style; shirt: string; collar?: string; jacket?: string; glasses?: boolean; beard?: boolean; headset?: boolean; earring?: boolean; pin?: boolean };

function portrait(l: Look, size: number, mode: "bust" | "full" = "bust") {
  const G = 24;
  const px: (string | null)[][] = Array.from({ length: G }, () => Array(G).fill(null));
  const set = (x: number, y: number, c: string) => {
    if (x >= 0 && y >= 0 && x < G && y < G) px[y][x] = c;
  };
  const oy = mode === "full" ? -2 : 0;
  const skinS = mixc(l.skin, "#5a3020", 0.25);
  const hairS = mixc(l.hair, "#000000", 0.28);
  const hairL = mixc(l.hair, "#ffffff", 0.3);
  const shirtS = mixc(l.shirt, "#0a1630", 0.25);
  const blush = mixc(l.skin, "#f08a78", 0.55);

  // body
  if (mode === "bust") {
    const rows: [number, number, number][] = [[19, 7, 16], [20, 5, 18], [21, 4, 19], [22, 3, 20], [23, 3, 20]];
    for (const [y, a, b] of rows)
      for (let x = a; x <= b; x++) {
        const outer = l.jacket && (x < 10 || x > 13);
        const base = outer ? l.jacket! : l.shirt;
        set(x, y, x >= b - 1 ? mixc(base, "#0a1630", 0.25) : base);
      }
    set(6, 20, mixc(l.jacket ?? l.shirt, "#ffffff", 0.3));
    const col = l.collar ?? mixc(l.shirt, "#ffffff", 0.55);
    for (const [x, y] of [[10, 19], [13, 19], [11, 20], [12, 20]]) set(x, y, col);
    set(11, 19, l.skin);
    set(12, 19, l.skin);
    for (let y = 17; y <= 18; y++) for (let x = 10; x <= 13; x++) set(x, y, skinS);
  } else {
    const rows: [number, number, number][] = [[15, 8, 15], [16, 7, 16], [17, 7, 16], [18, 7, 16], [19, 7, 16], [20, 8, 15]];
    for (const [y, a, b] of rows) for (let x = a; x <= b; x++) set(x, y, x >= b - 1 || y === 20 ? shirtS : l.shirt);
    set(8, 16, mixc(l.shirt, "#ffffff", 0.3));
    for (const x of [11, 12]) set(x, 15, l.collar ?? mixc(l.shirt, "#ffffff", 0.55));
    set(6, 17, l.skin), set(6, 18, l.skin), set(17, 17, skinS), set(17, 18, skinS);
    if (l.pin) set(9, 17, "#ffdc6e");
    for (const x of [8, 9, 14, 15]) set(x, 21, INK), set(x, 22, INK);
  }
  // head
  const ins = [3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3];
  const head = (x: number, y: number) => {
    const r = y - oy - 4;
    return r >= 0 && r < ins.length && x >= 6 + ins[r] && x <= 17 - ins[r];
  };
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (head(x, y)) set(x, y, x === 17 - ins[y - oy - 4] || y - oy === 16 ? skinS : l.skin);
  for (const y of [10, 11]) set(5, y + oy, l.skin), set(18, y + oy, skinS);
  // hair
  const E = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const fringe = (x: number): number => {
    switch (l.style) {
      case "part": return x <= 9 ? 8 : x <= 12 ? 7 : 6;
      case "curtain": return Math.abs(x - 11.5) < 1 ? 5 : Math.abs(x - 11.5) < 3 ? 6 : 8;
      case "bangs": return 8;
      case "buzz": return 6;
      case "bob": return x <= 8 || x >= 15 ? 8 : 7;
      default: return 7;
    }
  };
  const hairAt = (x: number, y0: number): boolean => {
    const y = y0 - oy;
    if (l.style === "bald") return (x === 6 || x === 17 || x === 5 || x === 18) && y >= 7 && y <= 9;
    if (l.style === "afro") {
      const inA = E(x, y, 11.5, 7.6, 9.2, 7.4) && y <= 13;
      const edge = !E(x, y, 11.5, 7.6, 8.2, 6.4);
      if (!inA) return false;
      if (head(x, y0) && y > 7) return false;
      if (edge && (x + y) % 3 === 0) return false;
      return true;
    }
    const ry = l.style === "buzz" ? 5.0 : 5.8;
    let on = E(x, y, 11.5, 8.2, 7.0, ry) && y <= fringe(x);
    if (!on && (x === 5 || x === 6 || x === 17 || x === 18) && y >= 6 && y <= 9 && l.style !== "buzz") on = true;
    if (l.style === "long" && (x === 4 || x === 5 || x === 18 || x === 19) && y >= 8 && y <= 21) on = !(y === 21 && (x === 4 || x === 19));
    if (l.style === "long" && (x === 6 || x === 17) && y >= 18 && y <= 20) on = true;
    if (l.style === "bob" && (x === 4 || x === 5 || x === 18 || x === 19) && y >= 7 && y <= 14) on = true;
    if (l.style === "bun" && E(x, y, 11.5, 2.2, 2.4, 2.0)) on = true;
    if (l.style === "spiky" && ((y === 1 || y === 2) && [8, 11, 14].includes(x) || (y === 2 && [9, 12, 15].includes(x)))) on = true;
    return on;
  };
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++)
      if (hairAt(x, y)) {
        const yy = y - oy;
        set(x, y, x >= 16 || (yy >= fringe(x) && head(x, y)) ? hairS : l.style === "buzz" ? mixc(l.hair, l.skin, 0.25) : l.hair);
      }
  if (l.style !== "bald" && l.style !== "buzz") set(8, 4 + oy, hairL), set(9, 3 + oy, hairL), set(7, 5 + oy, hairL);
  // face
  if (l.beard) for (let y = 13; y <= 16; y++) for (let x = 6; x <= 17; x++) if (head(x, y + oy) && !(y === 13 && (x < 8 || x > 15))) set(x, y + oy, x >= 16 ? hairS : l.hair);
  for (const [x, y] of [[9, 10], [9, 11], [14, 10], [14, 11]]) set(x, y + oy, INK);
  if (!l.beard) set(7, 12 + oy, blush), set(16, 12 + oy, blush);
  set(11, 13 + oy, INK), set(12, 13 + oy, INK);
  if (l.beard) set(11, 13 + oy, "#7a2e22"), set(12, 13 + oy, "#7a2e22"), set(10, 13 + oy, INK), set(13, 13 + oy, INK);
  if (l.glasses) {
    for (const cx of [9, 14]) {
      for (let x = cx - 1; x <= cx + 1; x++) set(x, 9 + oy, INK), set(x, 12 + oy, INK);
      set(cx - 1, 10 + oy, INK), set(cx - 1, 11 + oy, INK), set(cx + 1, 10 + oy, INK), set(cx + 1, 11 + oy, INK);
      set(cx, 10 + oy, "#cfe3fb");
    }
    set(11, 10 + oy, INK), set(12, 10 + oy, INK);
  }
  if (l.earring) set(5, 12 + oy, "#ffdc6e"), set(18, 12 + oy, "#ffdc6e");
  if (l.headset) {
    for (let x = 7; x <= 16; x++) set(x, 2 + oy, "#3b4150");
    set(6, 3 + oy, "#3b4150"), set(17, 3 + oy, "#3b4150");
    for (let y = 9; y <= 12; y++) set(4, y + oy, "#3b4150"), set(5, y + oy, "#59606f"), set(18, y + oy, "#59606f"), set(19, y + oy, "#3b4150");
    for (const [x, y] of [[6, 13], [7, 14], [8, 14]]) set(x, y + oy, "#3b4150");
    set(9, 14 + oy, "#f08a78");
  }
  // ink edge
  const out = px.map((r) => [...r]);
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++)
      if (!px[y][x] && [px[y]?.[x - 1], px[y]?.[x + 1], px[y - 1]?.[x], px[y + 1]?.[x]].some((c) => c && c !== INK)) out[y][x] = INK;
  if (mode === "full") for (let x = 9; x <= 14; x++) if (!out[23][x]) out[23][x] = "rgba(10,20,40,0.35)";
  let d = "";
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (out[y][x]) d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${out[y][x]}"/>`;
  return `<svg class="px" width="${size}" height="${size}" viewBox="0 0 24 24" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}

// The CEO. A clean placeholder until the owner's photo: swap this one look and every picture of him follows.
const CEO_LOOK: Look = { skin: "#d9a27a", hair: "#2b2522", style: "part", shirt: "#1b3a73", collar: "#e6edf7", pin: true, beard: true };

// ---------------------------------------------------------------- the team (sample data)
type Person = { name: string; title: string; short: string; icon: string; look: Look; team?: { name: string; role: string; look: Look }[] };
const COO: Person = { name: "Maya Lin", title: "COO", short: "COO", icon: "flag", look: { skin: "#f2c9a5", hair: "#1f1b1a", style: "bob", shirt: "#f9a63a", jacket: "#2b4470", earring: true } };
const HEADS: Person[] = [
  { name: "Victor Hale", title: "CFO", short: "CFO", icon: "money", look: { skin: "#e9b48f", hair: "#b9bcc6", style: "part", shirt: "#e6edf7", jacket: "#36435a", glasses: true, beard: true },
    team: [{ name: "Ruth Kim", role: "Finance and Pricing Analyst", look: { skin: "#f2c9a5", hair: "#1f1b1a", style: "bangs", shirt: "#e6edf7" } }] },
  { name: "Owen Park", title: "Chief Product Officer", short: "Product", icon: "idea", look: { skin: "#f0c8a0", hair: "#1f1b1a", style: "spiky", shirt: "#8fb9ee" },
    team: [
      { name: "Nina Brooks", role: "Product Designer", look: { skin: "#6f4430", hair: "#1f1b1a", style: "afro", shirt: "#f9a63a" } },
      { name: "Ethan Ross", role: "UX Research Manager", look: { skin: "#f7d2b8", hair: "#e2b65c", style: "part", shirt: "#2b4470", glasses: true } },
    ] },
  { name: "Priya Shah", title: "CTO", short: "CTO", icon: "code", look: { skin: "#b97a55", hair: "#1f1b1a", style: "long", shirt: "#4f77b8", glasses: true },
    team: [
      { name: "Sam Ortiz", role: "Code Reviewer", look: { skin: "#c98b62", hair: "#2b2522", style: "short", shirt: "#59606f", beard: true } },
      { name: "Leo Chen", role: "Site Reliability Engineer", look: { skin: "#f0c8a0", hair: "#1f1b1a", style: "spiky", shirt: "#c4542a", headset: true } },
      { name: "Ava Kim", role: "Data Engineer", look: { skin: "#f2c9a5", hair: "#1f1b1a", style: "long", shirt: "#8fb9ee" } },
      { name: "Ben Carter", role: "Release Manager", look: { skin: "#e9b48f", hair: "#6a4428", style: "curtain", shirt: "#4f77b8" } },
    ] },
  { name: "Grace Moreno", title: "Quality and Security Manager", short: "Quality", icon: "shield", look: { skin: "#d49a72", hair: "#4a3326", style: "bun", shirt: "#c4542a", earring: true },
    team: [
      { name: "Tara Nguyen", role: "QA Tester", look: { skin: "#f0c8a0", hair: "#1f1b1a", style: "bun", shirt: "#f7c1b0" } },
      { name: "Daniel Ross", role: "Security and Privacy Manager", look: { skin: "#9a6142", hair: "#1f1b1a", style: "bald", shirt: "#e6edf7", jacket: "#1b2c4c", beard: true } },
      { name: "Hannah Wolfe", role: "Compliance Tracker", look: { skin: "#f7d2b8", hair: "#e2b65c", style: "long", shirt: "#36435a", glasses: true } },
    ] },
  { name: "Kenji Mori", title: "Chief AI Officer", short: "AI", icon: "chip", look: { skin: "#f0c8a0", hair: "#1f1b1a", style: "curtain", shirt: "#1b2c4c", collar: "#e6edf7", glasses: true },
    team: [
      { name: "Sofia Alvarez", role: "Situation Writer", look: { skin: "#d49a72", hair: "#4a3326", style: "long", shirt: "#f08a78" } },
      { name: "Ezra Lane", role: "Skyling Quality Manager", look: { skin: "#b97a55", hair: "#5a3a26", style: "afro", shirt: "#e6edf7" } },
      { name: "Mina Patel", role: "Answer Grader", look: { skin: "#a86a48", hair: "#1f1b1a", style: "bun", shirt: "#8fb9ee", glasses: true, earring: true } },
    ] },
  { name: "Chloe Dubois", title: "CMO", short: "CMO", icon: "megaphone", look: { skin: "#f7d2b8", hair: "#a5502e", style: "long", shirt: "#f08a78", earring: true },
    team: [
      { name: "Marcus Hill", role: "Video Producer", look: { skin: "#6f4430", hair: "#1f1b1a", style: "buzz", shirt: "#f9a63a", beard: true } },
      { name: "Zoe Adams", role: "Community Manager", look: { skin: "#f7d2b8", hair: "#a5502e", style: "bob", shirt: "#8fb9ee" } },
      { name: "Jade Morgan", role: "Campus Partnerships Manager", look: { skin: "#c98b62", hair: "#1f1b1a", style: "long", shirt: "#ffdc6e", earring: true } },
      { name: "Liam Foster", role: "Growth Analyst", look: { skin: "#e9b48f", hair: "#c0612e", style: "part", shirt: "#2b4470" } },
    ] },
  { name: "Rosa Delgado", title: "Customer Feedback Manager", short: "Feedback", icon: "feedback", look: { skin: "#c98b62", hair: "#3a2a22", style: "afro", shirt: "#ffdc6e", earring: true },
    team: [{ name: "Noah Price", role: "Support Agent", look: { skin: "#d49a72", hair: "#1f1b1a", style: "short", shirt: "#4f77b8", headset: true } }] },
  { name: "Aaron Blake", title: "Head of Research", short: "Research", icon: "find", look: { skin: "#8a5a3c", hair: "#1f1b1a", style: "buzz", shirt: "#dba86b", glasses: true, beard: true } },
];

const BY = (short: string) => [COO, ...HEADS].find((p) => p.short === short)!;

// ---------------------------------------------------------------- the sky, the horizon and the water (like Today's window)
function rng(seed: number) {
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
}
type Box = [number, number, number, number];
/** Stars above the horizon (kept out of the words), then the water: the app's ripples (day-clock/sky.ts), reflected stars and the moon's light. */
function skyDeco(w: number, h: number, hz: number, night: boolean, seed: number, keepOut: Box[] = [], moonX = -1) {
  const r = rng(seed);
  let s = "";
  const free = (x: number, y: number) => !keepOut.some(([a, b, c, d]) => x > a - 8 && x < c + 8 && y > b - 8 && y < d + 8);
  const starXs: number[] = [];
  if (night) {
    for (let i = 0; i < 110; i++) {
      const x = r() * w, y = 8 + r() * (hz - 30);
      const big = r() > 0.86, op = 0.35 + r() * 0.55;
      if (!free(x, y)) continue;
      if (big) starXs.push(x);
      s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${big ? 3 : 2}" height="${big ? 3 : 2}" fill="#fff" opacity="${op.toFixed(2)}"/>`;
    }
  }
  // the horizon
  s += `<rect x="0" y="${hz - 1}" width="${w}" height="2" fill="#fff" opacity="${night ? 0.62 : 0.9}"/>`;
  // ripples, the same pattern Today draws
  const k = Math.max(1, (h - hz) / 64);
  for (let i = 0; i < 5; i++)
    for (let x = 18 + ((i * 53) % 70); x < w - 40; x += 96 + i * 18)
      s += `<rect x="${x}" y="${(hz + (10 + i * i * 2.6) * k).toFixed(1)}" width="${22 + ((i * 47) % 26)}" height="1.5" rx=".7" fill="${night ? "#fff" : "#5d7aa3"}" opacity="${((night ? 0.1 : 0.12) + 0.025 * (5 - i)).toFixed(3)}"/>`;
  if (night) {
    for (const x of starXs.slice(0, 16)) {
      const y = hz + 6 + r() * (h - hz - 16);
      s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="2" height="2" fill="#fff" opacity=".32"/>`;
    }
    if (moonX >= 0)
      for (let i = 0; i < 4; i++)
        s += `<rect x="${(moonX - 18 + ((i * 17) % 22)).toFixed(0)}" y="${(hz + 7 + i * 9 * k).toFixed(0)}" width="${36 - i * 6}" height="2" fill="#fff6dc" opacity="${(0.4 - i * 0.07).toFixed(2)}"/>`;
  } else if (moonX >= 0)
    for (let i = 0; i < 4; i++)
      s += `<rect x="${(moonX - 18 + ((i * 17) % 22)).toFixed(0)}" y="${(hz + 7 + i * 9 * k).toFixed(0)}" width="${36 - i * 6}" height="2" fill="#fff" opacity="${(0.8 - i * 0.12).toFixed(2)}"/>`;
  return `<svg class="deco" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${s}</svg>`;
}
/** A yellow four-point pixel sparkle, like the ones on Today's sky (only ever in open sky). */
const sparkle = (x: number, y: number, size = 18) =>
  `<svg class="px" style="position:absolute;left:${x}px;top:${y}px" width="${size}" height="${size}" viewBox="0 0 9 9" shape-rendering="crispEdges"><g fill="#f7b955"><rect x="4" y="0" width="1" height="9"/><rect x="0" y="4" width="9" height="1"/><rect x="3" y="2" width="3" height="5"/><rect x="2" y="3" width="5" height="3"/></g><rect x="4" y="3" width="1" height="1" fill="#fff1d2"/></svg>`;

// ---------------------------------------------------------------- the pixel cloud (cloud-tile.ts)
// The app's drawing (its first shape, the same body, puffs, ink edge and pale underside) at the app's own CLOUD_SCALE (2),
// three rows taller so the part that stretches is straight edge only (a tall decision never bends a rounded corner).
const CW = 48, CH = 24, CTOP = 14, CBOT = 6, SCALE = 2;
const SHAPE = { puffs: [[11, 8, 6.3], [19.5, 9, 4.2], [38, 9.5, 3.6]] as [number, number, number][], left: 26, right: 14 };
function cloudTile(c: { ink: string; body: string; shade: string }) {
  const inBody = (x: number, y: number) => {
    const x0 = 1, x1 = CW - 2, y0 = 9, y1 = CH - 2, rr = 3.2;
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const cx = x < x0 + rr ? x0 + rr : x > x1 - rr ? x1 - rr : x;
    const cy = y < y0 + rr ? y0 + rr : y > y1 - rr ? y1 - rr : y;
    return (x - cx) ** 2 + (y - cy) ** 2 <= rr * rr + 0.6;
  };
  const filled = (x: number, y: number) => inBody(x, y) || SHAPE.puffs.some(([cx, cy, rr]) => (x - cx) ** 2 + (y - cy) ** 2 <= rr * rr);
  const g: string[][] = [];
  for (let y = 0; y < CH; y++) g.push(Array.from({ length: CW }, (_, x) => (filled(x, y) ? "w" : ".")));
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= CW || y >= CH ? "." : g[y][x]);
  for (let x = 0; x < CW; x++) for (let y = CH - 4; y < CH; y++) if (g[y][x] === "w" && (at(x, y + 1) === "." || at(x, y + 2) === ".")) g[y][x] = "s";
  const out = g.map((row) => [...row]);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (g[y][x] === "." && [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some((ch) => ch !== ".")) out[y][x] = "k";
  const fill: Record<string, string> = { k: c.ink, w: c.body, s: c.shade };
  let rects = "";
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (out[y][x] !== ".") rects += `<rect x='${x}' y='${y}' width='1' height='1' fill='${fill[out[y][x]]}'/>`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${CW}' height='${CH}' viewBox='0 0 ${CW} ${CH}' shape-rendering='crispEdges'>${rects}</svg>`;
  return `url("data:image/svg+xml,${svg.replace(/#/g, "%23")}")`;
}
// A decision that waits for the owner is the app's "heads-up" weather: the muted cloud on the night sky, pale grey by day.
const CLOUD_NIGHT = cloudTile(CLOUD_PALETTES["heads-up"].night);
const CLOUD_DAY = cloudTile(CLOUD_PALETTES["heads-up"].day);
const CT = CLOUD_TEXT["heads-up"];

// The current tab's little sun, the same drawing as .lf-horizon in globals.css.
const TAB_SUN = `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 8' width='16' height='8' shape-rendering='crispEdges'><rect x='7' y='0' width='2' height='1' fill='%23f9a63a'/><rect x='2' y='1' width='1' height='1' fill='%23f9a63a'/><rect x='7' y='1' width='2' height='1' fill='%23f9a63a'/><rect x='13' y='1' width='1' height='1' fill='%23f9a63a'/><rect x='3' y='2' width='1' height='1' fill='%23f9a63a'/><rect x='5' y='2' width='6' height='1' fill='%23262320'/><rect x='12' y='2' width='1' height='1' fill='%23f9a63a'/><rect x='4' y='3' width='1' height='1' fill='%23262320'/><rect x='5' y='3' width='6' height='1' fill='%23ffdc6e'/><rect x='11' y='3' width='1' height='1' fill='%23262320'/><rect x='3' y='4' width='1' height='1' fill='%23262320'/><rect x='4' y='4' width='1' height='1' fill='%23ffdc6e'/><rect x='5' y='4' width='1' height='1' fill='%23ffffff'/><rect x='6' y='4' width='6' height='1' fill='%23ffdc6e'/><rect x='12' y='4' width='1' height='1' fill='%23262320'/><rect x='0' y='5' width='2' height='1' fill='%23f9a63a'/><rect x='3' y='5' width='1' height='1' fill='%23262320'/><rect x='4' y='5' width='1' height='1' fill='%23ffdc6e'/><rect x='5' y='5' width='1' height='1' fill='%23ffffff'/><rect x='6' y='5' width='5' height='1' fill='%23ffdc6e'/><rect x='11' y='5' width='1' height='1' fill='%23dcae35'/><rect x='12' y='5' width='1' height='1' fill='%23262320'/><rect x='14' y='5' width='2' height='1' fill='%23f9a63a'/><rect x='3' y='6' width='1' height='1' fill='%23262320'/><rect x='4' y='6' width='7' height='1' fill='%23ffdc6e'/><rect x='11' y='6' width='1' height='1' fill='%23dcae35'/><rect x='12' y='6' width='1' height='1' fill='%23262320'/><rect x='3' y='7' width='1' height='1' fill='%23262320'/><rect x='4' y='7' width='6' height='1' fill='%23ffdc6e'/><rect x='10' y='7' width='2' height='1' fill='%23dcae35'/><rect x='12' y='7' width='1' height='1' fill='%23262320'/></svg>")`;

// ---------------------------------------------------------------- styles
const CSS = `
@font-face{font-family:Fraunces;src:url(${FONTS}/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}/geist-latin.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--ac:#7db3f2;--acs:#233f68;--sun:#f7b955;
 --glass:rgb(42 62 98 / .62);--edge:rgb(255 255 255 / .14);--ring:rgb(255 255 255 / .1);
 --page:#162745;--sky-a:#13224a;--sky-b:#1f3766;--sky-c:#3d5e94;--wa:#2a4677;--wb:#1b2f55;
 --cloud:${CLOUD_NIGHT}}
body.day{--tx:#0f1a2a;--tx2:#36435a;--mu:#5f6b7d;--ac:#2468c4;--acs:#e3eefb;
 --glass:rgb(240 247 255 / .88);--edge:rgb(255 255 255 / .9);--ring:rgb(255 255 255 / .7);
 --page:#f3f6fa;--sky-a:#2a76d0;--sky-b:#5d9de2;--sky-c:#cfe6fa;--wa:#d4e1ef;--wb:#e9eef5;--cloud:${CLOUD_DAY}}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);-webkit-font-smoothing:antialiased;letter-spacing:.012em;
 background:linear-gradient(180deg,#13224a 0%,var(--page) 55%);min-height:100vh;position:relative;overflow:hidden}
body.day{background:linear-gradient(180deg,#a9c6ec 0%,#cfe0f4 40%,#f3f6fa 80%)}
.px{display:block;flex:none;image-rendering:pixelated}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}

/* the rail (laptop): one pixel icon and one short word each, like the app's */
.rail{position:absolute;left:0;top:0;bottom:0;width:92px;display:flex;flex-direction:column;align-items:center;gap:14px;padding-top:30px}
.rail a{position:relative;display:flex;flex-direction:column;align-items:center;gap:7px;width:80px;padding:8px 0;font-size:14px;font-weight:500;color:var(--tx2);text-align:center}
.rail a.on{color:var(--tx);font-weight:650}
.rail a.on:before{content:"";position:absolute;left:-6px;top:0;bottom:0;width:3px;border-radius:3px;background:var(--ac)}
.gear{position:absolute;top:18px;right:120px;width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;
 background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring),0 10px 24px -12px #0009}
.sample{position:absolute;font-size:12px;color:var(--mu);opacity:.8;border:1px dashed currentColor;border-radius:7px;padding:1px 8px;white-space:nowrap}

/* the sky card: stops where Today's does, the horizon at Today's height, real water under it, then the page */
.scene{position:absolute;left:212px;width:1104px;top:84px;height:672px;border-radius:34px;overflow:hidden;
 background:linear-gradient(180deg,var(--sky-a) 0%,var(--sky-b) calc(var(--hz) * .58),var(--sky-c) var(--hz),var(--wa) var(--hz),var(--wb) calc(var(--hz) + 30px),var(--page) 100%)}
.scene .deco{position:absolute;left:0;top:0}
.hzglow{position:absolute;left:0;right:0;height:16px;margin-top:-8px;background:radial-gradient(60% 50% at 50% 50%,rgb(255 255 255 / .18),transparent)}

/* glass notes */
.note{display:flex;align-items:center;gap:16px;padding:14px 20px 14px 16px;border-radius:26px;background:var(--glass);
 box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring),0 18px 40px -18px #0008;backdrop-filter:blur(18px)}
.note .who{font-size:16px;color:var(--tx2);font-weight:650;line-height:1.2}
.note .say{font-size:19px;line-height:1.5;color:var(--tx);font-weight:450}
.note.me{align-self:flex-end;background:var(--acs);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(125 179 242 / .35)}
.meter{height:14px;border-radius:8px;background:rgb(255 255 255 / .14);overflow:hidden;margin-top:8px}
.meter i{display:block;height:100%;border-radius:8px;background:linear-gradient(90deg,#e0921c,#f7b955)}

/* pills */
.pill{display:inline-flex;align-items:center;gap:10px;height:52px;padding:0 22px 0 12px;border-radius:999px;font-size:18px;font-weight:600;color:var(--tx);
 background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring)}
.pill .t{color:var(--mu);font-weight:500}

/* the decision: the app's pixel cloud, one dark pill, and saying it is a button too */
.cloud{position:relative;filter:drop-shadow(0 4px 0 rgb(10 22 48 / .16))}
.cloud .body{display:block;border-style:solid;border-image-source:var(--cloud);border-image-slice:${CTOP} ${SHAPE.right} ${CBOT} ${SHAPE.left} fill;
 border-image-repeat:stretch;image-rendering:pixelated;border-width:${CTOP * SCALE}px ${SHAPE.right * SCALE}px ${CBOT * SCALE}px ${SHAPE.left * SCALE}px}
.cloud .in{margin:0 calc(20px - ${SHAPE.right * SCALE}px) 0 calc(22px - ${SHAPE.left * SCALE}px);color:${CT.text};padding:2px 0 8px}
.cloud .who{display:flex;align-items:center;gap:8px;font-size:17px;font-weight:700;color:${CT.text}}
.cloud .head{font-size:22px;font-weight:700;line-height:1.35;margin-top:6px}
.btns{display:flex;gap:10px;margin-top:16px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:50px;padding:0 20px;border-radius:999px;font:650 18px Geist;letter-spacing:.01em;white-space:nowrap;
 border:2px solid ${CT.buttonOutline};color:${CT.text};background:transparent}
.btn.go{background:${CT.buttonBg};color:${CT.buttonText};border-color:${CT.buttonBg}}
.btn.say{background:linear-gradient(180deg,#ffe49a,#f7b545);border-color:#13213d;color:#262320;padding:0 18px 0 12px}
.thumb{width:84px;height:108px;border-radius:14px;flex:none;position:relative;overflow:hidden;background:linear-gradient(180deg,#2f6fc4,#8fc0ee);box-shadow:0 0 0 2px ${CT.buttonOutline}}

/* the talk bar: the app's round bar, voice first. Talk is the biggest, brightest thing on the screen */
.bar{position:relative;display:flex;align-items:center;justify-content:space-between;height:80px;padding:0 12px 0 24px;border-radius:999px;background:var(--glass);
 box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring),0 18px 40px -18px #0009;backdrop-filter:blur(18px)}
.bar .type{display:flex;align-items:center;gap:8px;font-size:18px;color:var(--mu)}
.talk{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:112px;height:112px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
 color:#262320;font:750 19px Geist;background:radial-gradient(circle at 50% 30%,#fff0b8,#ffd56e 45%,#f5ac38);
 box-shadow:inset 0 2px 0 #fffc,inset 0 -3px 0 rgb(201 122 51 / .35),0 0 0 6px rgb(247 185 85 / .22),0 14px 34px -8px rgb(247 181 69 / .85)}
.to{display:inline-flex;align-items:center;gap:8px;height:48px;padding:0 18px 0 10px;border-radius:999px;font-size:17px;font-weight:650;color:var(--tx);
 background:var(--acs);box-shadow:0 0 0 1px rgb(125 179 242 / .4)}
body.day .to{background:#fff;box-shadow:0 0 0 1px #c9d6e8}

/* the app's horizon tabs: plain words on a line, a pixel sun rises under the current one */
.hz-tabs{display:flex;box-shadow:inset 0 -2px 0 rgb(255 255 255 / .18)}
.hz-tabs a{position:relative;display:flex;align-items:center;gap:6px;height:58px;padding:0 18px 18px;font-size:19px;font-weight:500;color:var(--tx2);white-space:nowrap}
.hz-tabs a:first-child{padding-left:4px}
.hz-tabs a.on{font-weight:700;color:var(--tx)}
.hz-tabs a.on:after{content:"";position:absolute;bottom:2px;left:50%;width:48px;height:24px;margin-left:-24px;background:${TAB_SUN} center/contain no-repeat;image-rendering:pixelated}
.hz-tabs a.on:first-child:after{margin-left:-26px}
`;

const page = (title: string, cls: string, body: string, extra = "") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${CSS}${extra}</style></head><body class="${cls}">${body}</body></html>`;

// One short word for every place, the same on the rail, the dock and the chip.
const PLACES: [string, string][] = [["home", "Home"], ["chat", "Room"], ["team", "Team"], ["shift", "Work"], ["more", "More"]];
const rail = (on: string) => `<nav class="rail">${PLACES.map(([ic, n]) => `<a class="${n === on ? "on" : ""}">${icon(ic, 32)}${n}</a>`).join("")}</nav>`;
const gear = () => `<a class="gear" aria-label="Settings">${icon("cog", 32)}</a>`;
const sampleLaptop = () => `<span class="sample" style="left:764px;top:818px;transform:translateX(-50%)">Sample data</span>`;

const note = (p: Person | "you", text: string, extra = "") =>
  p === "you"
    ? `<div class="note me"><div class="say">${text}</div>${portrait(CEO_LOOK, 48)}</div>`
    : `<div class="note">${icon(p.icon, 32)}<div class="col" style="gap:2px;flex:1;min-width:0"><div class="who">${p.short}</div><div class="say">${text}</div>${extra}</div></div>`;

const decision = (phone = false) => `<div class="cloud"><div class="body"><div class="in">
 <div class="row" style="align-items:flex-start;gap:14px">
  <div class="col" style="flex:1;min-width:0">
   <div class="who">${icon("megaphone", 32)}CMO</div>
   <div class="head">“Study with me” is ready. Post it?</div>
  </div>
  <div class="thumb"><div style="position:absolute;left:${phone ? 4 : 10}px;top:4px">${skyling("ray", "celebrate", 64)}</div><div style="position:absolute;right:4px;bottom:4px">${icon("playround", 32)}</div></div>
 </div>
 <div class="btns"><span class="btn go">Yes, post it</span><span class="btn">Changes</span><span class="btn say">${icon("voice", 32)}Say it</span></div>
</div></div></div>`;

const talkBar = (chip: string, chipIcon = "chat") =>
  `<div class="bar"><span class="type">${icon("pencil", 32)}Type</span><span class="talk">${icon("voice", 32)}Talk</span><span class="to">${icon(chipIcon, 32)}${chip}</span></div>`;

const files: Record<string, { html: string; w: number; h: number }> = {};
const SW = 1104, SH = 672, HZ = 606; // the sky card and its horizon, as Today has them on a 1440 x 900 laptop

// ---------------------------------------------------------------- Home, laptop (night and day)
function homeLaptop(night: boolean) {
  const COL = 556, CEOX = 250;
  const moonX = 130;
  const sky = night
    ? `<div style="position:absolute;left:${moonX - 32}px;top:70px;filter:drop-shadow(0 0 22px #fff7)">${icon("moon", 64)}</div>`
    : `<div style="position:absolute;left:${moonX - 70}px;top:28px;width:140px;height:140px;border-radius:50%;background:radial-gradient(circle,#fff8dc 0 22%,#ffeeb3aa 40%,transparent 70%)"></div><div style="position:absolute;left:${moonX - 32}px;top:66px">${icon("today", 64)}</div>`;
  return page(
    "HQ Home",
    night ? "night" : "day",
    `${rail("Home")}${gear()}
<main class="scene" style="--hz:${HZ}px">
 ${skyDeco(SW, SH, HZ, night, night ? 11 : 4, [[COL - 20, 20, SW, 600], [CEOX - 40, 330, CEOX + 240, HZ]], moonX)}
 ${sky}
 ${night ? sparkle(330, 150) + sparkle(96, 360, 14) + sparkle(430, 300, 14) : ""}
 <div style="position:absolute;left:${CEOX - 50}px;top:${HZ - 300}px;width:300px;height:300px;border-radius:50%;background:radial-gradient(circle at 50% 58%,${night ? "rgb(160 196 255 / .34)" : "rgb(255 255 255 / .6)"},transparent 66%)"></div>
 <div style="position:absolute;left:${CEOX}px;top:${HZ - 200}px">${portrait(CEO_LOOK, 192, "full")}</div>

 <section class="col" style="position:absolute;left:${COL}px;width:500px;top:44px">
  <div class="row" style="gap:16px">${icon("bell", 48)}<h1 class="serif" style="font-size:52px;line-height:1.05;${night ? "" : "color:#fff;text-shadow:0 2px 12px #0d3b7a55"}">1 thing needs you</h1></div>
  <div style="font-size:21px;margin:14px 0 20px 2px;color:${night ? "var(--tx2)" : "#eaf3ff"}">${night ? "The rest can wait till morning." : "Everything else is on track."}</div>
  <div><span class="pill">${icon("play", 32)}Hear the catch-up <span class="t">0:40</span></span></div>
  <div style="margin-top:30px">${decision()}</div>
  <div style="margin-top:44px">${talkBar("Room")}</div>
 </section>
</main>
${sampleLaptop()}`,
  );
}
files["home-night-laptop"] = { html: homeLaptop(true), w: 1440, h: 900 };
files["home-day-laptop"] = { html: homeLaptop(false), w: 1440, h: 900 };

// ---------------------------------------------------------------- Meeting room, laptop (night)
const tabs = (big = true) =>
  `<nav class="hz-tabs" ${big ? "" : 'style="font-size:17px"'}><a class="on">Everyone</a><a>COO</a><a>CMO</a><a>CFO</a><a>More ${icon("down", 16)}</a></nav>`;
const earlier = `<span class="row" style="align-self:flex-start;gap:6px;height:36px;padding:0 14px 0 8px;border-radius:999px;font-size:16px;font-weight:600;color:var(--tx2);background:rgb(255 255 255 / .07);box-shadow:0 0 0 1px var(--ring)">${icon("up", 16)}2 earlier</span>`;
const cfo = () => note(BY("CFO"), "Training budget is fine.", `<div class="meter"><i style="width:30%"></i></div>`);
{
  const L = 200, WC = 704;
  files["meeting-room-night-laptop"] = {
    w: 1440,
    h: 900,
    html: page(
      "HQ Meeting room",
      "night",
      `${rail("Room")}${gear()}
<main class="scene" style="--hz:${HZ}px">
 ${skyDeco(SW, SH, HZ, true, 23, [[L, 0, L + WC, HZ - 10]])}
 ${sparkle(80, 120) + sparkle(980, 260, 14) + sparkle(110, 440, 14)}
 <div style="position:absolute;left:70px;top:60px;filter:drop-shadow(0 0 18px #fff6)">${icon("moon", 48)}</div>
 <section class="col" style="position:absolute;left:${L}px;width:${WC}px;top:26px">
  <div class="row" style="gap:14px">${icon("chat", 48)}<h1 class="serif" style="font-size:44px;flex:1">Meeting room</h1><span class="pill" style="height:48px;font-size:17px">${icon("pause", 32)}Pause all</span></div>
  <div style="margin-top:12px">${tabs()}</div>
  <div class="col" style="gap:10px;margin-top:16px">
   ${earlier}
   ${cfo()}
   ${note("you", "Good. Let it run overnight.")}
  </div>
  <div style="margin-top:14px">${decision()}</div>
  <div style="margin-top:30px">${talkBar("Everyone")}</div>
 </section>
</main>
${sampleLaptop()}`,
      `.scene .note{padding:10px 18px 10px 14px}.scene .note .say{font-size:18px;line-height:1.4}`,
    ),
  };
}

// ---------------------------------------------------------------- Team, laptop (night): the family tree, one team open at a time
{
  const colW = (SW - 64) / HEADS.length;
  const cx = (i: number) => 32 + colW * i + colW / 2;
  const tile = (look: Look, size: number, sel = false, r = 20) =>
    `<span style="width:${size + 12}px;height:${size + 12}px;border-radius:${r}px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;flex:none;
      background:linear-gradient(180deg,#2c4a78,#1e3150);box-shadow:inset 0 1px 0 var(--edge),0 0 0 ${sel ? 3 : 1}px ${sel ? "#f7b955" : "rgb(255 255 255 / .16)"}${sel ? ",0 0 22px 2px rgb(247 185 85 / .35)" : ""}">${portrait(look, size)}</span>`;
  const node = (look: Look, size: number, name: string, title: string, sel = false) =>
    `<div class="col" style="align-items:center;gap:6px;text-align:center">${tile(look, size, sel)}
     <b style="font-size:16px;font-weight:650;line-height:1.2;margin-top:2px;white-space:nowrap">${name}</b><span style="font-size:15px;color:var(--tx2);line-height:1.2;white-space:nowrap">${title}</span></div>`;
  const ROLE: Record<string, string> = { "Marcus Hill": "Videos", "Zoe Adams": "Community", "Jade Morgan": "Campus", "Liam Foster": "Growth" };
  const cmo = HEADS.findIndex((h) => h.short === "CMO");
  const line = "rgb(200 220 255 / .38)";
  const busY = 300, headTop = 316, sheetTop = 470;
  const member = (m: { name: string; look: Look }) =>
    `<div class="col" style="align-items:center;gap:6px;width:140px;text-align:center">${tile(m.look, 56, false, 18)}<b style="font-size:16px;font-weight:650;white-space:nowrap">${m.name}</b><span style="font-size:15px;color:var(--tx2)">${ROLE[m.name]}</span></div>`;
  files["team-night-laptop"] = {
    w: 1440,
    h: 900,
    html: page(
      "HQ Team",
      "night",
      `${rail("Team")}${gear()}
<main class="scene" style="--hz:${HZ}px">
 ${skyDeco(SW, SH, HZ, true, 41, [[30, 20, 400, 140], [420, 0, 690, 300], [0, 290, SW, HZ - 4]])}
 <div class="row" style="position:absolute;left:40px;top:30px;gap:14px">${icon("team", 48)}<h1 class="serif" style="font-size:44px">Team</h1></div>
 <div style="position:absolute;left:42px;top:96px;font-size:19px;color:var(--tx2)">Tap anyone to talk.</div>
 <svg style="position:absolute;left:0;top:0" width="${SW}" height="${SH}" aria-hidden="true">
  <rect x="${SW / 2 - 1.5}" y="148" width="3" height="20" fill="${line}"/>
  <rect x="${SW / 2 - 1.5}" y="276" width="3" height="${busY - 276}" fill="${line}"/>
  <rect x="${cx(0)}" y="${busY}" width="${cx(HEADS.length - 1) - cx(0)}" height="3" fill="${line}"/>
  ${HEADS.map((_, i) => `<rect x="${cx(i) - 1.5}" y="${busY}" width="3" height="${headTop - busY}" fill="${line}"/>`).join("")}
  <rect x="${cx(cmo) - 1.5}" y="438" width="3" height="${sheetTop - 438}" fill="#f7b955" opacity=".8"/>
 </svg>
 <div style="position:absolute;left:${SW / 2 - 100}px;width:200px;top:12px">${node(CEO_LOOK, 72, "You", "CEO")}</div>
 <div style="position:absolute;left:${SW / 2 - 100}px;width:200px;top:172px">${node(COO.look, 48, COO.name, "COO")}</div>
 ${HEADS.map((h, i) => `<div style="position:absolute;left:${cx(i) - colW / 2}px;width:${colW}px;top:${headTop}px">${node(h.look, 48, h.name, h.short, i === cmo)}</div>`).join("")}
 <div class="row" style="position:absolute;left:32px;right:32px;top:${sheetTop}px;height:118px;gap:8px;padding:0 28px;border-radius:28px;background:var(--glass);
   box-shadow:inset 0 1px 0 var(--edge),0 0 0 2px rgb(247 185 85 / .55),0 18px 40px -18px #0009">
  <div class="row" style="gap:12px;flex:none">
   <span class="row" style="gap:8px;height:60px;padding:0 26px 0 16px;border-radius:999px;font:750 19px Geist;color:#262320;background:radial-gradient(circle at 50% 30%,#fff0b8,#ffd56e 45%,#f5ac38);box-shadow:inset 0 2px 0 #fffc,0 10px 26px -8px rgb(247 181 69 / .8)">${icon("voice", 32)}Talk</span>
   <span class="pill" style="height:60px">${icon("pause", 32)}Pause</span>
  </div>
  <div style="width:2px;align-self:stretch;margin:22px 22px;background:rgb(255 255 255 / .14)"></div>
  <div class="row" style="flex:1;justify-content:space-around">${HEADS[cmo].team!.map(member).join("")}</div>
 </div>
</main>
${sampleLaptop()}`,
    ),
  };
}

// ---------------------------------------------------------------- phones
const dock = (on: string) =>
  `<nav style="position:absolute;left:12px;right:12px;bottom:24px;height:78px;border-radius:30px;display:grid;grid-template-columns:repeat(5,1fr);align-items:center;padding:0 6px;
  background:rgb(15 26 46 / .94);box-shadow:inset 0 1px 0 rgb(255 255 255 / .08),0 0 0 1px rgb(255 255 255 / .08)">
  ${PLACES.map(([ic, n]) => `<a class="col" style="align-items:center;gap:4px;margin:0 3px;padding:8px 0;border-radius:22px;font-size:13px;font-weight:600;color:${n === on ? "var(--tx)" : "var(--mu)"};${n === on ? "background:#233f68" : ""}">${icon(ic, 32)}${n}</a>`).join("")}
 </nav>`;
const phoneBar = (chip: string) => `<div style="position:absolute;left:12px;right:12px;bottom:114px">${talkBar(chip)}</div>`;
const phoneSample = `<span class="sample" style="left:50%;bottom:4px;transform:translateX(-50%);font-size:11px;padding:0 7px;border:0;opacity:.7">Sample data</span>`;
const PHONE_CSS = `
.bar{height:92px;padding:0 10px 0 18px}.bar .type{font-size:16px;gap:6px}.to{height:46px;font-size:16px;padding:0 14px 0 8px}
.talk{width:80px;height:80px;font-size:15px;gap:0;box-shadow:inset 0 2px 0 #fffc,inset 0 -3px 0 rgb(201 122 51 / .35),0 0 0 5px rgb(247 185 85 / .2),0 10px 24px -8px rgb(247 181 69 / .85)}
.cloud .in{margin:0 calc(14px - ${SHAPE.right * SCALE}px) 0 calc(16px - ${SHAPE.left * SCALE}px)}
.cloud .head{font-size:19px}.cloud .who{font-size:16px}.thumb{width:72px;height:92px}
.btns{gap:7px;margin-top:12px}.btn{height:46px;padding:0 14px;font-size:16px}.btn.say{padding:0 14px 0 6px;gap:4px}
.note{padding:10px 16px 10px 12px;gap:12px;border-radius:22px}.note .say{font-size:17px;line-height:1.4}.note .who{font-size:15px}
`;
const phoneSky = (hz: number, seed: number, keep: Box[]) =>
  `<main style="position:absolute;inset:0;overflow:hidden;background:linear-gradient(180deg,#13224a 0%,#1f3766 ${Math.round(hz * 0.6)}px,#3d5e94 ${hz}px,#2a4677 ${hz}px,#1b2f55 ${hz + 30}px,#162745 ${hz + 80}px,#14233f 100%)">
 ${skyDeco(390, hz + 76, hz, true, seed, keep, 44).replace('class="deco"', 'class="deco" style="position:absolute;left:0;top:0;-webkit-mask-image:linear-gradient(180deg,#000 ' + (hz + 30) + "px,transparent " + (hz + 76) + 'px)"')}`;

{
  const hz = 300;
  files["home-night-phone"] = {
    w: 390,
    h: 844,
    html: page(
      "HQ Home",
      "night",
      `${phoneSky(hz, 5, [[14, 70, 380, 228], [250, 200, 360, hz]])}
 <a class="gear" style="top:12px;right:14px;width:48px;height:48px">${icon("cog", 32)}</a>
 <div style="position:absolute;left:24px;top:16px;filter:drop-shadow(0 0 12px #fff6)">${icon("moon", 32)}</div>
 ${sparkle(150, 26, 12)}${sparkle(60, 262, 12)}
 <div style="position:absolute;left:20px;right:16px;top:80px">
  <div class="row" style="gap:10px">${icon("bell", 32)}<h1 class="serif" style="font-size:34px;line-height:1.1">1 thing needs you</h1></div>
  <div style="font-size:18px;color:var(--tx2);margin:10px 0 16px 2px">The rest can wait till morning.</div>
  <span class="pill" style="height:48px;font-size:17px">${icon("play", 32)}Hear the catch-up <span class="t">0:40</span></span>
 </div>
 <div style="position:absolute;left:236px;top:${hz - 150}px;width:160px;height:160px;border-radius:50%;background:radial-gradient(circle at 50% 60%,rgb(160 196 255 / .32),transparent 66%)"></div>
 <div style="position:absolute;left:268px;top:${hz - 96}px">${portrait(CEO_LOOK, 96, "full")}</div>
 <div style="position:absolute;left:12px;right:12px;top:${hz + 64}px">${decision(true)}</div>
 ${phoneBar("Room")}
 ${dock("Home")}
 ${phoneSample}
</main>`,
      PHONE_CSS,
    ),
  };
}
{
  const hz = 196;
  files["meeting-room-night-phone"] = {
    w: 390,
    h: 844,
    html: page(
      "HQ Meeting room",
      "night",
      `${phoneSky(hz, 9, [[14, 60, 380, 196]])}
 <a class="gear" style="top:12px;right:14px;width:48px;height:48px">${icon("cog", 32)}</a>
 <span class="pill" style="position:absolute;right:72px;top:12px;height:48px;font-size:16px;padding:0 16px 0 8px">${icon("pause", 32)}Pause all</span>
 <div style="position:absolute;left:24px;top:20px;filter:drop-shadow(0 0 12px #fff6)">${icon("moon", 32)}</div>
 <div style="position:absolute;left:16px;right:16px;top:72px">
  <div class="row" style="gap:10px">${icon("chat", 32)}<h1 class="serif" style="font-size:32px;line-height:1.1">Meeting room</h1></div>
  <div style="margin-top:6px">${tabs(false)}</div>
 </div>
 <div class="col" style="position:absolute;left:12px;right:12px;top:${hz + 18}px;gap:10px">
  ${earlier}
  ${cfo()}
  ${note("you", "Good. Let it run overnight.")}
 </div>
 <div style="position:absolute;left:12px;right:12px;top:432px">${decision(true)}</div>
 ${phoneBar("Everyone")}
 ${dock("Room")}
 ${phoneSample}
</main>`,
      PHONE_CSS + `.hz-tabs a{font-size:17px;padding:0 12px 18px;height:52px}.hz-tabs a:first-child{padding-left:2px}.note.me .px{width:40px;height:40px}`,
    ),
  };
}

// ---------------------------------------------------------------- render
const words: Record<string, number> = {};
const browser = await chromium.launch({ args: ["--no-sandbox"] });
for (const [name, f] of Object.entries(files)) {
  const file = resolve(OUT, name + ".html");
  writeFileSync(file, f.html);
  const ctx = await browser.newContext({ viewport: { width: f.w, height: f.h }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.goto("file://" + file);
  await p.evaluate(() => document.fonts.ready);
  words[name] = await p.evaluate(() => document.body.innerText.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length);
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  await ctx.close();
}
await browser.close();
const GREENS = ["#86d3a0", "#3f9a68", "#4b9a72", "#34745a", "#7fd0c8", "#3a8f8a"];
for (const [name, f] of Object.entries(files)) for (const g of GREENS) if (f.html.toLowerCase().includes(g)) console.log("GREEN in", name, g);
console.log(JSON.stringify(words));
