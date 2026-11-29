// HQ v5, direction "Room first": Home IS the meeting room, in the app's own language.
// Run from the repo root: npx tsx docs/design/2026-11-29-headquarters-platform/v5/room-first/build.mts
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
function rowsSvg(layers: { rows: Rows; mono?: boolean }[], px: number, cls = "") {
  let d = "";
  for (const { rows, mono } of layers)
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === ".") continue;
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

// ---------------------------------------------------------------- the sky
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}
/** Stars, little pixel sparkles and the water's dashes, as one SVG behind the scene. */
function skyDeco(w: number, h: number, horizon: number, night: boolean, seed = 7, keepOut: [number, number, number, number][] = []) {
  const r = rng(seed);
  let s = "";
  const free = (x: number, y: number) => !keepOut.some(([a, b, c, d]) => x > a && x < c && y > b && y < d);
  if (night) {
    for (let i = 0; i < 90; i++) {
      const x = r() * w, y = r() * (horizon - 20);
      if (!free(x, y)) continue;
      const big = r() > 0.85;
      s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${big ? 3 : 2}" height="${big ? 3 : 2}" fill="#fff" opacity="${(0.35 + r() * 0.55).toFixed(2)}"/>`;
    }
    for (let i = 0; i < 9; i++) {
      const x = Math.round(r() * w), y = Math.round(r() * (horizon - 60));
      if (!free(x, y)) continue;
      s += `<g fill="#fff" opacity=".85"><rect x="${x - 4}" y="${y}" width="10" height="2"/><rect x="${x}" y="${y - 4}" width="2" height="10"/></g>`;
    }
  }
  // water
  for (let i = 0; i < 46; i++) {
    const x = r() * w, y = horizon + 10 + r() * (h - horizon - 20), len = 14 + r() * 46;
    s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${len.toFixed(0)}" height="2" fill="${night ? "#ffffff" : "#1d4f8f"}" opacity="${night ? 0.1 : 0.1}"/>`;
  }
  if (night)
    for (let i = 0; i < 14; i++) {
      const x = r() * w, y = horizon + 8 + r() * (h - horizon - 16);
      s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="2" height="2" fill="#fff" opacity=".35"/>`;
    }
  return `<svg class="deco" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${s}</svg>`;
}
/** A yellow four-point pixel sparkle, like the ones on Today's sky. */
const sparkle = (x: number, y: number, size = 20) =>
  `<svg class="px" style="position:absolute;left:${x}px;top:${y}px" width="${size}" height="${size}" viewBox="0 0 9 9" shape-rendering="crispEdges"><g fill="#f7b955"><rect x="4" y="0" width="1" height="9"/><rect x="0" y="4" width="9" height="1"/><rect x="3" y="2" width="3" height="5"/><rect x="2" y="3" width="5" height="3"/></g><rect x="4" y="3" width="1" height="1" fill="#fff1d2"/></svg>`;

// ---------------------------------------------------------------- the pixel cloud (the app's cloud tile, drawn bigger)
// The same drawing as components/skylings/cloud-tile.ts, at 3 screen pixels a drawn pixel so the decision reads big.
const CW = 48, CH = 21, CTOP = 9, CBOT = 5, SCALE = 3;
const SHAPE = { puffs: [[11, 8, 6.3], [19.5, 9, 4.2], [38, 9.5, 3.6]] as [number, number, number][], left: 26, right: 14 };
function cloudTile(c: { ink: string; body: string; shade: string }) {
  const inBody = (x: number, y: number) => {
    const x0 = 1, x1 = CW - 2, y0 = CTOP, y1 = CH - 2, rr = 3.2;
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
const CLOUD_NIGHT = cloudTile(CLOUD_PALETTES.tip.night);
const CLOUD_DAY = cloudTile(CLOUD_PALETTES.tip.day);
const CT = CLOUD_TEXT.tip;

// ---------------------------------------------------------------- styles
const CSS = `
@font-face{font-family:Fraunces;src:url(${FONTS}/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}/geist-latin.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--ac:#7db3f2;--acs:#233f68;--sun:#f7b955;
 --glass:rgb(42 62 98 / .62);--edge:rgb(255 255 255 / .14);--ring:rgb(255 255 255 / .08);
 --page:#152643;--sky-a:#142451;--sky-b:#233c6e;--sky-c:#3a5a8f;--water:#22365e;--hz:rgb(255 255 255 / .55)}
body.day{--tx:#0f1a2a;--tx2:#36435a;--mu:#5f6b7d;--ac:#2468c4;--acs:#e3eefb;
 --glass:rgb(240 247 255 / .86);--edge:rgb(255 255 255 / .9);--ring:rgb(255 255 255 / .6);
 --page:#f3f6fa;--sky-a:#2a76d0;--sky-b:#6aaae6;--sky-c:#c8e3f8;--water:#c9d8ea;--hz:rgb(255 255 255 / .95)}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);-webkit-font-smoothing:antialiased;letter-spacing:.01em;
 background:linear-gradient(180deg,#14234a 0%,#152643 60%);min-height:100vh;position:relative;overflow:hidden}
body.day{background:linear-gradient(180deg,#a9c6ec 0%,#d7e5f6 30%,#f3f6fa 60%)}
.px{display:block;flex:none;image-rendering:pixelated}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}

/* the rail (laptop), like the app's */
.rail{position:absolute;left:0;top:0;bottom:0;width:104px;display:flex;flex-direction:column;align-items:center;gap:18px;padding-top:34px}
.rail a{position:relative;display:flex;flex-direction:column;align-items:center;gap:7px;width:96px;padding:8px 0;font-size:14px;font-weight:500;color:var(--tx2);text-align:center;line-height:1.2}
.rail a.on{color:var(--tx);font-weight:600}
.rail a.on:before{content:"";position:absolute;left:-4px;top:2px;bottom:2px;width:3px;border-radius:3px;background:var(--ac)}
.gear{position:absolute;top:18px;right:110px;width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;
 background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring),0 10px 24px -12px #0009}

/* the scene: the sky card with its horizon and water */
.scene{position:absolute;left:212px;right:124px;top:84px;bottom:0;border-radius:34px 34px 0 0;overflow:hidden;
 background:linear-gradient(180deg,var(--sky-a) 0%,var(--sky-b) 55%,var(--sky-c) var(--hzp)),var(--page)}
.scene .deco{position:absolute;left:0;top:0}
.water{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(180deg,var(--water),var(--page) 92%)}
.water:before{content:"";position:absolute;left:0;right:0;top:0;height:2px;background:var(--hz);box-shadow:0 0 14px rgb(255 255 255 / .35)}

/* glass notes: the app's note from the skyling, here from a title */
.note{display:flex;align-items:center;gap:16px;padding:16px 22px 16px 18px;border-radius:26px;background:var(--glass);
 box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring),0 18px 40px -18px #0008;backdrop-filter:blur(18px)}
.note .who{font-size:15px;color:var(--mu);font-weight:500;line-height:1.2}
.note .say{font-size:19px;line-height:1.5;color:var(--tx);font-weight:450}
.note.me{align-self:flex-end;background:var(--acs);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(125 179 242 / .35)}
body.day .note.me{background:#dcebfd}
.play{width:44px;height:44px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;color:var(--tx);
 background:rgb(255 255 255 / .1);box-shadow:inset 0 0 0 1.5px rgb(255 255 255 / .25)}
body.day .play{background:#fff;box-shadow:inset 0 0 0 1.5px #c9d3e0}

/* pills */
.pill{display:inline-flex;align-items:center;gap:10px;height:48px;padding:0 20px 0 14px;border-radius:999px;font-size:17px;font-weight:600;color:var(--tx);
 background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring)}
.pill .t{color:var(--mu);font-weight:500}
.sample{position:absolute;font-size:13px;color:var(--mu);opacity:.85;border:1px dashed currentColor;border-radius:8px;padding:2px 9px}

/* the decision: a big pixel cloud with one dark pill */
.cloud{position:relative;filter:drop-shadow(0 6px 0 rgb(10 22 48 / .25))}
.cloud .body{display:block;border-style:solid;border-image-source:${CLOUD_NIGHT};border-image-slice:${CTOP} ${SHAPE.right} ${CBOT} ${SHAPE.left} fill;
 border-image-repeat:stretch;image-rendering:pixelated;border-width:${CTOP * SCALE}px ${SHAPE.right * SCALE}px ${CBOT * SCALE}px ${SHAPE.left * SCALE}px}
body.day .cloud .body{border-image-source:${CLOUD_DAY}}
.cloud .in{margin:0 calc(22px - ${SHAPE.right * SCALE}px) 0 calc(22px - ${SHAPE.left * SCALE}px);display:flex;gap:18px;align-items:center;color:${CT.text};padding:4px 0 6px}
.cloud .who{font-size:15px;font-weight:600;color:${CT.muted}}
.cloud .head{font-size:22px;font-weight:700;line-height:1.35;margin:4px 0 14px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;height:50px;padding:0 24px;border-radius:999px;font:600 18px Geist;letter-spacing:.01em;
 border:2px solid ${CT.buttonOutline};color:${CT.text};background:transparent}
.btn.go{background:${CT.buttonBg};color:${CT.buttonText}}
.say-it{display:flex;align-items:center;gap:8px;font-size:15px;color:${CT.muted};font-weight:500;margin-top:12px}
.thumb{width:84px;height:108px;border-radius:14px;flex:none;position:relative;overflow:hidden;background:linear-gradient(180deg,#2f6fc4,#8fc0ee);
 box-shadow:0 0 0 2px ${CT.buttonOutline}}
.thumb .pb{position:absolute;inset:auto auto 6px 6px;display:flex}
.thumb .pb span{width:32px;height:32px;border-radius:50%;background:#13213dcc;color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #fff8}

/* the chat bar: the app's round bar with the yellow button, voice first */
.bar{display:flex;align-items:center;gap:14px;height:72px;padding:0 8px 0 26px;border-radius:999px;background:var(--glass);
 box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring),0 18px 40px -18px #0009;backdrop-filter:blur(18px)}
.bar .ph{flex:1;font-size:19px;color:var(--mu)}
.talk{display:flex;align-items:center;justify-content:center;gap:10px;height:58px;padding:0 26px 0 20px;border-radius:20px;color:#262320;font:700 19px Geist;
 background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:inset 0 1px 0 #fffb,0 8px 22px -6px rgb(247 181 69 / .7)}
.to{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 14px 0 8px;border-radius:999px;font-size:15px;font-weight:600;color:var(--tx);
 background:var(--acs);box-shadow:0 0 0 1px rgb(125 179 242 / .35)}
body.day .to{background:#1b3a73;color:#fff}
`;

const page = (title: string, cls: string, body: string, extra = "") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${CSS}${extra}</style></head><body class="${cls}">${body}</body></html>`;

const PLACES: [string, string][] = [["home", "Home"], ["chat", "Meeting room"], ["team", "Team"], ["shift", "Work"], ["more", "More"]];
const rail = (on: string) => `<nav class="rail">${PLACES.map(([ic, n]) => `<a class="${n === on ? "on" : ""}">${icon(ic, 32)}${n}</a>`).join("")}</nav>`;
const gear = () => `<a class="gear" aria-label="Settings">${icon("cog", 32)}</a>`;

const note = (p: Person | "you", text: string, opts: { play?: boolean; extra?: string } = {}) =>
  p === "you"
    ? `<div class="note me"><div class="say">${text}</div>${portrait(CEO_LOOK, 48)}</div>`
    : `<div class="note">${icon(p.icon, 40)}<div class="col" style="gap:3px;flex:1;min-width:0"><div class="who">${p.short}</div><div class="say">${text}</div>${opts.extra ?? ""}</div>${opts.play ? `<span class="play" aria-label="Listen">${icon("play", 16)}</span>` : ""}</div>`;

const decision = (compact = false) => `<div class="cloud"><div class="body"><div class="in">
 <div class="col" style="flex:1;min-width:0">
  <div class="row" style="gap:8px">${icon("megaphone", 24)}<span class="who">CMO</span></div>
  <div class="head" style="${compact ? "font-size:20px;margin-bottom:12px" : ""}">“Study with me” is ready. Post it?</div>
  <div class="row" style="gap:10px;flex-wrap:wrap"><span class="btn go">Yes, post it</span><span class="btn">Changes</span></div>
  <div class="say-it">${icon("voice", 16)}Or just say it</div>
 </div>
 <div class="thumb">${`<div style="position:absolute;left:6px;top:4px">${skyling("ray", "celebrate", 72)}</div>`}<div class="pb"><span>${icon("play", 16)}</span></div></div>
</div></div></div>`;

const chatBar = (ph: string, to: string, toIcon: string) => `<div class="bar" style="padding-left:12px"><span class="to" style="height:44px;padding:0 16px 0 10px">${icon(toIcon, 24)}${to}</span><span class="ph">${ph}</span><span class="talk">${icon("voice", 24)}Talk</span></div>`;

const files: Record<string, { html: string; w: number; h: number }> = {};

// ---------------------------------------------------------------- Home, laptop (night and day)
function homeLaptop(night: boolean) {
  const W = 1104, H = 816, HZ = 652; // scene size and horizon, in the scene
  const moonOrSun = night
    ? `<div style="position:absolute;left:92px;top:80px;filter:drop-shadow(0 0 18px #fff6)">${icon("moon", 64)}</div>`
    : `<div style="position:absolute;left:84px;top:70px;width:96px;height:96px;border-radius:50%;background:radial-gradient(circle,#fff6d6 0 30%,#ffe9a8 45%,transparent 70%)"></div><div style="position:absolute;left:100px;top:86px">${icon("today", 64)}</div>`;
  return page(
    "HQ Home",
    night ? "night" : "day",
    `${rail("Home")}${gear()}
<main class="scene" style="--hzp:${((HZ / H) * 100).toFixed(1)}%">
 ${skyDeco(W, H, HZ, night, night ? 11 : 4, [[470, 40, 1080, 640]])}
 ${moonOrSun}
 ${night ? sparkle(330, 300) + sparkle(250, 470, 16) + sparkle(400, 540, 14) : ""}
 <div class="water" style="top:${HZ}px"></div>
 <div style="position:absolute;left:200px;top:${HZ - 144 + 4}px;width:144px;height:144px;border-radius:50%;background:radial-gradient(circle,${night ? "#7db3f233" : "#ffffff66"},transparent 70%)"></div>
 <div style="position:absolute;left:224px;top:${HZ - 96 + 4}px">${portrait(CEO_LOOK, 96, "full")}</div>

 <section class="col" style="position:absolute;left:478px;right:44px;top:40px;gap:0">
  <div class="row" style="gap:16px">${icon("bell", 48)}<h1 class="serif" style="font-size:54px;line-height:1.05;${night ? "" : "color:#fff;text-shadow:0 2px 12px #0d3b7a55"}">1 thing needs you</h1></div>
  <div style="font-size:20px;margin:12px 0 18px 2px;color:${night ? "var(--tx2)" : "#eaf3ff"}">${night ? "The rest can wait till morning." : "Everything else is on track."}</div>
  <div class="row" style="gap:12px"><span class="pill">${icon("play", 16)}Hear the catch-up <span class="t">0:40</span></span></div>
  <div class="col" style="gap:16px;margin-top:28px">
   ${note(COO, "Nothing ships today. One video waits for you.")}
   ${decision()}
  </div>
  <div style="margin-top:22px">${chatBar("or type…", "Meeting room", "chat")}</div>
 </section>
 <span class="sample" style="left:28px;bottom:${H - HZ - 44}px">Sample data</span>
</main>`,
  );
}
files["home-night-laptop"] = { html: homeLaptop(true), w: 1440, h: 900 };
files["home-day-laptop"] = { html: homeLaptop(false), w: 1440, h: 900 };

// ---------------------------------------------------------------- Meeting room, laptop (night)
{
  const W = 1104, H = 816, HZ = 790;
  const strip: [string, string][] = [["chat", "Everyone"], ...[COO, ...HEADS].map((p) => [p.icon, p.short] as [string, string])];
  const credits = `<div class="row" style="gap:12px;margin-top:8px"><div style="flex:1;max-width:260px;height:12px;border-radius:8px;background:rgb(255 255 255 / .12);overflow:hidden"><i style="display:block;width:30%;height:100%;background:linear-gradient(90deg,#d98a14,#f7b955);border-radius:8px"></i></div></div>`;
  files["meeting-room-night-laptop"] = {
    w: 1440,
    h: 900,
    html: page(
      "HQ Meeting room",
      "night",
      `${rail("Meeting room")}${gear()}
<main class="scene" style="--hzp:${((HZ / H) * 100).toFixed(1)}%">
 ${skyDeco(W, H, HZ, true, 23, [[150, 150, 960, 760]])}
 <div class="water" style="top:${HZ}px"></div>
 <div class="row" style="position:absolute;left:44px;right:44px;top:34px;gap:16px">
  ${icon("chat", 44)}<h1 class="serif" style="font-size:44px">Meeting room</h1><div style="flex:1"></div>
  <span class="pill">${icon("pause", 16)}Pause all</span>
 </div>
 <div class="lf-strip" style="position:absolute;left:44px;right:44px;top:100px">
  <div class="row" style="justify-content:space-between">
   ${strip.map(([ic, n], i) => `<div class="col" style="align-items:center;gap:8px;width:92px;position:relative"><span style="width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${i === 0 ? "#eef3ff" : "var(--glass)"};box-shadow:inset 0 1px 0 var(--edge),0 0 0 ${i === 0 ? 2 : 1}px ${i === 0 ? "#7db3f2" : "var(--ring)"}">${icon(ic, 32)}</span><span style="font-size:15px;font-weight:${i === 0 ? 700 : 500};color:${i === 0 ? "var(--tx)" : "var(--tx2)"}">${n}</span></div>`).join("")}
  </div>
  <div style="position:relative;height:2px;margin-top:10px;background:rgb(255 255 255 / .22)"><div style="position:absolute;left:38px;top:-8px">${icon("today", 16)}</div></div>
 </div>
 <section class="col mr-old" style="position:absolute;left:180px;right:180px;top:212px;height:${448 - 212}px;justify-content:flex-end;gap:12px;overflow:hidden;padding:0 2px 4px">
  ${note(COO, "Nothing ships today. One video waits for you.", { play: true })}
  ${note(BY("CTO"), "Sync fix is in review.")}
  ${note(BY("CFO"), "Training spend: 18 of 60 credits.", { extra: credits })}
  ${note("you", "Good. Let it run overnight.")}
 </section>
 <section class="col" style="position:absolute;left:180px;right:180px;top:462px;gap:16px">
  ${decision()}
  ${chatBar("or type…", "Everyone", "chat")}
 </section>
 <span class="sample" style="left:28px;top:${HZ - 40}px">Sample data</span>
</main>`,
      `.mr-old{-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 90px);mask-image:linear-gradient(180deg,transparent 0,#000 90px)}
.mr-old .note{padding:11px 20px 11px 16px;flex:none}.mr-old .note .say{font-size:18px;line-height:1.4}.mr-old .note .who{font-size:14px}`,
    ),
  };
}

// ---------------------------------------------------------------- Team, laptop (night): the family tree
{
  const W = 1104, H = 816, HZ = 778;
  const colW = (W - 48) / HEADS.length;
  const cx = (i: number) => 24 + colW * i + colW / 2;
  const node = (look: Look, size: number, name: string, title: string, sel = false) =>
    `<div class="col" style="align-items:center;gap:6px;text-align:center">
     <span style="width:${size + 12}px;height:${size + 12}px;border-radius:${size / 3}px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;
      background:linear-gradient(180deg,#2c4a78,#1e3150);box-shadow:inset 0 1px 0 var(--edge),0 0 0 ${sel ? 3 : 1}px ${sel ? "#f7b955" : "rgb(255 255 255 / .14)"}">${portrait(look, size)}</span>
     <b style="font-size:16px;font-weight:650;line-height:1.2;margin-top:2px">${name}</b>${title ? `<span style="font-size:14px;color:var(--mu);line-height:1.25;max-width:${colW - 10}px">${title}</span>` : ""}</div>`;
  const member = (m: { name: string; look: Look }) =>
    `<div class="row" style="gap:9px;width:${colW - 14}px;padding:4px 8px 4px 4px;border-radius:16px;background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring)">
     <span style="width:38px;height:38px;border-radius:12px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;background:#2c4a78;flex:none">${portrait(m.look, 48)}</span>
     <span style="font-size:14px;font-weight:550;line-height:1.15">${m.name.split(" ")[0]}<br><span style="color:var(--mu);font-weight:450">${m.name.split(" ")[1]}</span></span></div>`;
  const line = "rgb(200 220 255 / .35)";
  const busY = 314, headTop = 332, memTop = 512;
  files["team-night-laptop"] = {
    w: 1440,
    h: 900,
    html: page(
      "HQ Team",
      "night",
      `${rail("Team")}${gear()}
<main class="scene" style="--hzp:${((HZ / H) * 100).toFixed(1)}%">
 ${skyDeco(W, H, HZ, true, 41, [[30, 20, 440, 140], [0, 300, 1104, 780]])}
 <div class="water" style="top:${HZ}px"></div>
 <div class="row" style="position:absolute;left:44px;top:34px;gap:16px">${icon("team", 44)}<h1 class="serif" style="font-size:44px">Team</h1></div>
 <div style="position:absolute;left:46px;top:96px;font-size:19px;color:var(--tx2)">Tap anyone to talk or pause.</div>
 <svg style="position:absolute;left:0;top:0" width="${W}" height="${H}" aria-hidden="true">
  <rect x="${W / 2 - 1}" y="160" width="3" height="26" fill="${line}"/>
  <rect x="${W / 2 - 1}" y="292" width="3" height="${busY - 292}" fill="${line}"/>
  <rect x="${cx(0)}" y="${busY}" width="${cx(HEADS.length - 1) - cx(0)}" height="3" fill="${line}"/>
  ${HEADS.map((_, i) => `<rect x="${cx(i) - 1}" y="${busY}" width="3" height="${headTop - busY}" fill="${line}"/>`).join("")}
  ${HEADS.map((h, i) => (h.team ? `<rect x="${cx(i) - 1}" y="${memTop - 22}" width="3" height="20" fill="${line}"/>` : "")).join("")}
 </svg>
 <div style="position:absolute;left:${W / 2 - 100}px;width:200px;top:20px">${node(CEO_LOOK, 72, "You", "CEO")}</div>
 <div style="position:absolute;left:${W / 2 - 100}px;width:200px;top:188px">${node(COO.look, 48, COO.name, "COO")}</div>
 ${HEADS.map((h, i) => `<div style="position:absolute;left:${cx(i) - colW / 2}px;width:${colW}px;top:${headTop}px">${node(h.look, 48, h.name, h.title, h.short === "CMO")}</div>`).join("")}
 ${HEADS.map((h, i) => (h.team ? `<div class="col" style="position:absolute;left:${cx(i) - (colW - 14) / 2}px;top:${memTop}px;gap:6px">${h.team.map(member).join("")}</div>` : "")).join("")}
 <span style="position:absolute;left:${cx(5) - 72}px;top:${headTop + 14}px;width:34px;height:34px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#262320;background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:0 6px 16px -6px #f7b545">${icon("voice", 16)}</span>
  <span style="position:absolute;left:${cx(5) + 38}px;top:${headTop + 14}px;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--tx);background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(255 255 255 / .25)">${icon("pause", 16)}</span>
 <span class="sample" style="right:28px;top:40px">Sample data</span>
</main>`,
    ),
  };
}

// ---------------------------------------------------------------- Home, phone (night)
{
  const HZ = 300;
  files["home-night-phone"] = {
    w: 390,
    h: 844,
    html: page(
      "HQ Home",
      "night",
      `<main style="position:absolute;inset:0;overflow:hidden;background:linear-gradient(180deg,#142451 0%,#233c6e ${HZ - 60}px,#3a5a8f ${HZ}px,#22365e ${HZ}px,#152643 ${HZ + 90}px,#13213f 100%)">
 ${skyDeco(390, 844, HZ, true, 5, [[14, 60, 380, 200], [56, 14, 180, 58]])}
 <div class="water" style="top:${HZ}px;height:90px;bottom:auto;background:linear-gradient(180deg,#22365e,#152643)"></div>
 <div style="position:absolute;right:16px;top:14px;display:flex;gap:10px">
  <a class="gear" style="position:static;width:48px;height:48px">${icon("cog", 32)}</a></div>
 <div style="position:absolute;left:20px;top:22px;filter:drop-shadow(0 0 12px #fff6)">${icon("moon", 32)}</div>
 <div style="position:absolute;left:20px;right:16px;top:76px">
  <div class="row" style="gap:10px">${icon("bell", 32)}<h1 class="serif" style="font-size:34px;line-height:1.1">1 thing needs you</h1></div>
  <div style="font-size:17px;color:var(--tx2);margin:8px 0 14px 2px">The rest can wait till morning.</div>
  <span class="pill" style="height:44px;font-size:16px">${icon("play", 16)}Hear the catch-up <span class="t">0:40</span></span>
 </div>
 <div style="position:absolute;left:272px;top:${HZ - 72 + 3}px">${portrait(CEO_LOOK, 72, "full")}</div>
 ${sparkle(206, 250, 14)}
 <div class="col" style="position:absolute;left:12px;right:12px;top:${HZ + 22}px;gap:12px">
  ${note(COO, "Nothing ships today. One video waits for you.").replace('class="note"', 'class="note" style="padding:12px 16px 12px 14px;gap:12px"').replace(/font-size:19px/g, "")}
  ${decision(true)}
 </div>
 <span class="sample" style="left:64px;top:28px;font-size:12px">Sample data</span>
 <div style="position:absolute;left:12px;right:12px;bottom:104px">
  <div class="bar" style="height:68px;padding:0 10px 0 22px;justify-content:space-between">
   <span class="row" style="gap:8px;font-size:17px;color:var(--mu)">${icon("edit", 24)}Type</span>
   <span class="to" style="height:40px">${icon("chat", 24)}Room</span>
  </div>
  <span class="talk" style="position:absolute;left:50%;top:-18px;transform:translateX(-50%);width:104px;height:104px;border-radius:50%;padding:0;flex-direction:column;gap:2px;font-size:16px;box-shadow:inset 0 2px 0 #fffb,0 0 0 6px #152643,0 12px 30px -6px rgb(247 181 69 / .8)">${icon("voice", 32)}Talk</span>
 </div>
 <nav style="position:absolute;left:12px;right:12px;bottom:12px;height:80px;border-radius:30px;display:grid;grid-template-columns:1fr 1.45fr 1fr 1fr 1fr;align-items:center;padding:0 6px;
  background:rgb(15 26 46 / .94);box-shadow:inset 0 1px 0 rgb(255 255 255 / .08),0 0 0 1px rgb(255 255 255 / .08)">
  ${PLACES.map(([ic, n], i) => `<a class="col" style="align-items:center;gap:4px;padding:8px 0;border-radius:22px;font-size:12.5px;font-weight:600;white-space:nowrap;color:${i === 0 ? "var(--tx)" : "var(--mu)"};${i === 0 ? "background:#233f68" : ""}">${icon(ic, 32)}${n}</a>`).join("")}
 </nav>
</main>`,
      `.cloud .body{border-width:${CTOP * 2.5}px ${SHAPE.right * 2.5}px ${CBOT * 2.5}px ${SHAPE.left * 2.5}px}
.cloud .in{margin:0 calc(16px - ${SHAPE.right * 2.5}px) 0 calc(16px - ${SHAPE.left * 2.5}px);gap:12px}
.cloud .thumb{width:64px;height:96px}.cloud .btn{height:46px;padding:0 18px;font-size:17px}
.note .say{font-size:17px}`,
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
console.log(JSON.stringify(words));
