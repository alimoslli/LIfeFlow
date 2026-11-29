// HQ v5, direction "Company sky": Home is Today for the company.
// Run from the repo root: `npx tsx docs/design/2026-11-29-headquarters-platform/v5/company-sky/build.mts`
// Pixel icons, skylings, cloud tiles and sky colours come from the app's own code, so it is one family. All data is made up.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COLOR, MONO, PIXEL_PALETTE, SOFT } from "../../../../../src/components/pixel/art";
import { COMPANIONS } from "../../../../../src/lib/companions";
import { pixels } from "../../../../../src/components/day-clock/companion";
import { weatherCloudStyle } from "../../../../../src/components/skylings/cloud-tile";
import { skyAt, css } from "../../../../../src/lib/sky";

const OUT = dirname(fileURLToPath(import.meta.url));
const MARK = resolve(OUT, "../../../../../public/brand/lifeflow-mark-transparent-512.png");

// ---------------------------------------------------------------- new pixel icons (same grid, palette and ink outline)
const pad = (rows: string[]) => {
  const r = rows.map((s) => s.padEnd(16, "."));
  while (r.length < 16) r.push("................");
  return r;
};
const NEW_COLOR: Record<string, string[]> = {
  // the Chief AI Officer: a chip with a spark
  chip: pad([
    "................",
    ".....k..k..k....",
    ".....k..k..k....",
    "...kkkkkkkkkkk..",
    "...kvvvvvvvvVk..",
    ".kkkvwvvvvvvVkkk",
    "...kvvvvyvvvVk..",
    "...kvvvyyyvvVk..",
    ".kkkvvvvyvvvVkkk",
    "...kvvvvvvvvVk..",
    "...kVVVVVVVVVk..",
    "...kkkkkkkkkkk..",
    ".....k..k..k....",
    ".....k..k..k....",
  ]),
  // the CMO and the videos: a clapperboard
  clapper: pad([
    "................",
    "................",
    "..kkkkkkkkkkkk..",
    "..kwwkkwwkkwwk..",
    "..kkwwkkwwkkwk..",
    "..kkkkkkkkkkkk..",
    "..kbbbbbbbbbbk..",
    "..kbwwwwwwbbBk..",
    "..kbbbbbbbbbBk..",
    "..kbwwwwbbbbBk..",
    "..kbbbbbbbbbBk..",
    "..kBBBBBBBBBBk..",
    "..kkkkkkkkkkkk..",
  ]),
  // Team: two people
  team: pad([
    "................",
    "................",
    "..kkkk....kkkk..",
    ".kppppk..kddddk.",
    ".kpwppk..kdcddk.",
    ".kppPPk..kddDDk.",
    "..kPPk....kDDk..",
    ".kkkkkk..kkkkkk.",
    "kbbbbbbkkrrrrrrk",
    "kbwbbbBkkrcrrrRk",
    "kbbbbbBkkrrrrrRk",
    "kBBBBBBkkRRRRRRk",
    "kkkkkkkkkkkkkkkk",
  ]),
  // a stop that is done: the arc's blue tick
  tick: pad([
    "................",
    "................",
    "............kk..",
    "...........kbbk.",
    "..........kbbBk.",
    ".kk......kbbBk..",
    "kbbk....kbbBk...",
    "kBbbk..kbbBk....",
    ".kBbbkkbbBk.....",
    "..kBbbbbBk......",
    "...kBbbBk.......",
    "....kBBk........",
    ".....kk.........",
  ]),
};
const NEW_MONO: Record<string, string[]> = {
  listen: pad([
    "................",
    "................",
    "......x.........",
    ".....xx....x....",
    "....xxx.....x...",
    ".xxxxxx..x...x..",
    ".xxxxxx...x..x..",
    ".xxxxxx...x..x..",
    ".xxxxxx...x..x..",
    ".xxxxxx..x...x..",
    "....xxx.....x...",
    ".....xx....x....",
    "......x.........",
  ]),
  keys: pad([
    "................",
    "................",
    "................",
    ".xxxxxxxxxxxxxx.",
    ".x............x.",
    ".x.x.x.x.x.x..x.",
    ".x............x.",
    ".x..x.x.x.x.x.x.",
    ".x............x.",
    ".x...xxxxxx...x.",
    ".x............x.",
    ".xxxxxxxxxxxxxx.",
  ]),
  stop: pad([
    "................",
    "................",
    "................",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
  ]),
};

function icon(name: string, px = 16, cls = "") {
  const mono = name in MONO || name in NEW_MONO;
  const rows: string[] = (NEW_MONO[name] ?? NEW_COLOR[name] ?? (mono ? (MONO as any)[name] : (COLOR as any)[name]) ?? []) as string[];
  let d = "";
  const paint = (rs: string[], m: boolean) =>
    rs.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        if (ch === ".") {
          x++;
          continue;
        }
        let e = x;
        while (e < row.length && row[e] === ch) e++;
        d += `<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${m ? "currentColor" : (PIXEL_PALETTE as any)[ch] ?? "currentColor"}"/>`;
        x = e;
      }
    });
  paint(rows, mono);
  paint(((SOFT as any)[name] ?? []) as string[], false);
  return `<svg class="pi ${cls}" width="${px}" height="${px}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}

// ---------------------------------------------------------------- skylings (the app's own engine)
function sk(key: string, pose: any = "idle", night = false, size = 72) {
  const info = COMPANIONS.find((c) => c.key === key)!;
  const body = pixels(info, pose, 1, night)
    .map(([x, y, c]: any) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`)
    .join("");
  return `<svg class="sk" width="${size}" height="${size}" viewBox="0 0 24 24" shape-rendering="crispEdges">${body}</svg>`;
}

// ---------------------------------------------------------------- people: front-facing pixel portraits on the skylings' 24 x 24 grid
type Person = {
  skin: string;
  hair: string;
  style: "short" | "sidepart" | "bob" | "long" | "bun" | "ponytail" | "afro" | "buzz" | "spiky" | "curtain" | "wavy";
  shirt: string;
  glasses?: boolean;
  beard?: boolean;
  earring?: boolean;
  hoodie?: boolean;
};
const INK = "#262320";
function mix(a: string, b: string, t: number) {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * t);
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")}`;
}
const shade = (c: string) => mix(c, "#1b1530", 0.3);
const light = (c: string) => mix(c, "#ffffff", 0.4);

/** A person's pixels. `full` draws the whole body (for standing on the arc), waving. */
function personPixels(p: Person, full = false): [number, number, string][] {
  const G: (string | null)[][] = Array.from({ length: 24 }, () => Array(24).fill(null));
  const kind: (string | null)[][] = Array.from({ length: 24 }, () => Array(24).fill(null));
  const set = (x: number, y: number, c: string, k = "x") => {
    if (x >= 0 && x < 24 && y >= 0 && y < 24) {
      G[y][x] = c;
      kind[y][x] = k;
    }
  };
  const cx = 12;
  const cy = full ? 8 : 10;
  const rx = full ? 6.1 : 6.4;
  const ry = full ? 6.1 : 6.6;
  const inHead = (x: number, y: number, ex = 0, ey = 0) => ((x + 0.5 - cx) / (rx + ex)) ** 2 + ((y + 0.5 - cy) / (ry + ey)) ** 2 <= 1;
  const U = (x: number) => x + 0.5 - cx;
  const V = (y: number) => y + 0.5 - cy;
  const S = p.style;
  const hs = shade(p.hair);

  // 1. hair behind the head
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const u = U(x);
      const v = V(y);
      let back = false;
      if (S === "long" || S === "wavy") back = Math.abs(u) <= rx + 1.4 && v > -3 && v < (full ? 6.5 : 8.6) - (S === "wavy" ? (x % 2) * 0.6 : 0);
      if (S === "afro") back = ((u / (rx + 2.4)) ** 2 + ((v + 1.2) / (ry + 1.9)) ** 2 <= 1 + 0.05 * Math.sin(Math.atan2(v, u) * 9)) && v < 3.5;
      if (S === "ponytail") back = u > 4.2 && u < 8.2 && v > -2 && v < 6 - Math.max(0, u - 6) * 1.5;
      if (S === "bun") back = (u ** 2 + (v + ry + 1.2) ** 2) <= 2.6 ** 2;
      if (back) set(x, y, v > 4 ? hs : p.hair, "hair");
    }

  // 2. body
  if (!full) {
    const half: Record<number, number> = { 17: 5, 18: 7, 19: 8, 20: 9, 21: 9, 22: 9, 23: 9 };
    for (let y = 17; y < 24; y++)
      for (let x = 0; x < 24; x++) if (Math.abs(U(x)) <= half[y]) set(x, y, Math.abs(U(x)) > half[y] - 1.5 && U(x) > 0 ? shade(p.shirt) : p.shirt, "shirt");
    set(7, 18, light(p.shirt), "shirt");
    set(5, 19, light(p.shirt), "shirt");
    // neck and collar
    for (let y = 15; y < 18; y++) for (let x = 10; x < 14; x++) set(x, y, y === 15 ? shade(p.skin) : p.skin, "skin");
    set(11, 18, p.skin, "skin");
    set(12, 18, p.skin, "skin");
    if (p.hoodie) {
      for (const [x, y] of [[8, 17], [9, 17], [14, 17], [15, 17], [9, 18], [10, 18], [13, 18], [14, 18], [10, 19], [13, 19]] as const) set(x, y, light(p.shirt), "shirt");
      for (const y of [20, 21]) {
        set(10, y, "#fbf6ea", "shirt");
        set(13, y, "#fbf6ea", "shirt");
      }
      // a little gold sun on the chest (the company's mark)
      set(16, 20, "#ffdc6e", "shirt");
      set(17, 20, "#ffdc6e", "shirt");
      set(16, 21, "#f9a63a", "shirt");
      set(17, 21, "#f9a63a", "shirt");
    } else {
      set(10, 17, light(p.shirt), "shirt");
      set(13, 17, light(p.shirt), "shirt");
    }
  } else {
    // standing body: hoodie, arm up waving, legs, ink feet like the skylings
    for (let y = 14; y < 20; y++) for (let x = 7; x < 17; x++) if (!(y === 14 && (x < 9 || x > 14))) set(x, y, x >= 15 ? shade(p.shirt) : p.shirt, "shirt");
    set(8, 15, light(p.shirt), "shirt");
    set(10, 14, p.skin, "skin");
    set(11, 14, p.skin, "skin");
    set(12, 14, p.skin, "skin");
    set(13, 14, p.skin, "skin");
    set(11, 15, p.skin, "skin");
    set(12, 15, p.skin, "skin");
    if (p.hoodie) {
      for (const y of [16, 17]) {
        set(10, y, "#fbf6ea", "shirt");
        set(13, y, "#fbf6ea", "shirt");
      }
      set(14, 17, "#ffdc6e", "shirt");
      set(15, 17, "#f9a63a", "shirt");
    }
    // left arm down
    for (let y = 15; y < 19; y++) set(5, y, p.shirt, "shirt"), set(6, y, p.shirt, "shirt");
    set(5, 19, p.skin, "skin");
    set(6, 19, p.skin, "skin");
    // right arm up, waving (clear of the ear)
    for (const [x, y] of [[17, 14], [17, 15], [18, 14], [18, 13], [19, 13], [19, 12]] as const) set(x, y, p.shirt, "shirt");
    for (let y = 8; y < 13; y++) set(20, y, p.shirt, "shirt"), set(21, y, shade(p.shirt), "shirt");
    for (const [x, y] of [[20, 6], [21, 6], [20, 7], [21, 7], [22, 7]] as const) set(x, y, x === 21 && y === 7 ? shade(p.skin) : p.skin, "skin");
    // legs
    for (let y = 20; y < 22; y++) for (const x of [8, 9, 10, 13, 14, 15]) set(x, y, "#2b4470", "leg");
    for (const x of [7, 8, 9, 10, 13, 14, 15, 16]) set(x, 22, INK, "feet");
  }

  // 3. ears and head
  const ey = full ? 8 : 10;
  for (const x of [Math.floor(cx - rx - 0.5), Math.ceil(cx + rx - 0.5)])
    for (const y of [ey, ey + 1]) set(x, y, x > cx ? shade(p.skin) : p.skin, "skin");
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++)
      if (inHead(x, y)) {
        const right = !inHead(x + 1, y);
        set(x, y, right ? shade(p.skin) : p.skin, "skin");
      }

  // 4. hair in front
  const hairline = (u: number): number => {
    const a = Math.abs(u);
    switch (S) {
      case "short":
        return a < 4.4 ? -2.4 : 0.8;
      case "sidepart":
        return a >= 4.6 ? 1 : u < -0.5 ? -1.2 : -2.8;
      case "bob":
        return a >= 4.4 ? 5.2 : -2.2;
      case "long":
        return a >= 4.6 ? 4.6 : -2.6;
      case "wavy":
        return a >= 4.6 ? 4.6 : -1.2 - (u + 4) * 0.32;
      case "bun":
        return a < 4.4 ? -3 : 0;
      case "ponytail":
        return a < 4.4 ? -2.9 : 0.6;
      case "afro":
        return a < 4.6 ? -2.6 : 1.6;
      case "buzz":
        return -4.2;
      case "spiky":
        return a < 4.4 ? -2.2 : 0.4;
      case "curtain":
        return a >= 4.6 ? 2.4 : -4.6 + a * 0.62;
    }
  };
  const ex = S === "buzz" ? 0 : S === "bob" || S === "long" || S === "wavy" ? 1.1 : 0.7;
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const u = U(x);
      const v = V(y);
      if (!inHead(x, y, ex, ex)) continue;
      if (v < hairline(u)) {
        const edge = v > hairline(u) - 1;
        set(x, y, S === "buzz" ? shade(p.hair) : edge ? hs : p.hair, "hair");
      }
    }
  if (S === "spiky")
    for (const sx of [-4, -1.5, 1.5, 4])
      for (let k = 0; k < 2; k++) set(Math.floor(cx + sx - 0.5), Math.floor(cy - ry - 0.5 - k + 0.6), p.hair, "hair");
  // a shine on the hair
  if (S !== "buzz") {
    const hy = Math.floor(cy - ry + 1.4);
    set(8, hy, light(p.hair), "hair");
    set(9, hy, light(p.hair), "hair");
  }

  // 5. face
  const eyeY = full ? 8 : 10;
  for (const x of [9, 14]) {
    set(x, eyeY, INK, "eye");
    set(x, eyeY + 1, INK, "eye");
  }
  const cheek = mix(p.skin, "#f08a78", 0.55);
  set(7, eyeY + 2, cheek, "cheek");
  set(16, eyeY + 2, cheek, "cheek");
  if (!p.glasses) {
    set(8, eyeY + 2, cheek, "cheek");
    set(15, eyeY + 2, cheek, "cheek");
  }
  const mouthY = eyeY + 3;
  if (full) {
    set(11, mouthY, "#6b2f2a", "mouth");
    set(12, mouthY, "#6b2f2a", "mouth");
    set(11, mouthY + 1, "#d9605a", "mouth");
    set(12, mouthY + 1, "#d9605a", "mouth");
  } else {
    set(10, mouthY, mix(p.skin, "#6b2f2a", 0.55), "mouth");
    set(11, mouthY + 0, "#6b2f2a", "mouth");
    set(12, mouthY + 0, "#6b2f2a", "mouth");
    set(13, mouthY, mix(p.skin, "#6b2f2a", 0.55), "mouth");
  }
  if (p.beard) {
    for (let y = 0; y < 24; y++)
      for (let x = 0; x < 24; x++) {
        const v = V(y);
        if (inHead(x, y, 0.4, 0.4) && v > (full ? 2.2 : 2.4) && !(y === mouthY && x >= 10 && x <= 13)) set(x, y, y > mouthY ? hs : p.hair, "hair");
      }
    set(10, mouthY - 1, p.hair, "hair");
    set(13, mouthY - 1, p.hair, "hair");
  }
  if (p.glasses) {
    for (const x0 of [8, 13]) {
      for (let x = x0; x < x0 + 3; x++) {
        set(x, eyeY - 1, INK, "glass");
        set(x, eyeY + 2, INK, "glass");
      }
      set(x0, eyeY, INK, "glass");
      set(x0, eyeY + 1, INK, "glass");
      set(x0 + 2, eyeY, INK, "glass");
      set(x0 + 2, eyeY + 1, INK, "glass");
      set(x0 + 1, eyeY, INK, "eye");
      set(x0 + 1, eyeY + 1, "#8fb9ee", "lens");
    }
    set(11, eyeY, INK, "glass");
    set(12, eyeY, INK, "glass");
  }
  if (p.earring) {
    set(Math.floor(cx - rx - 0.5), ey + 2, "#ffdc6e", "ring");
    set(Math.ceil(cx + rx - 0.5), ey + 2, "#ffdc6e", "ring");
  }

  // 6. the ink outline around the whole shape, like every skyling
  const out: [number, number, string][] = [];
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      if (G[y][x]) {
        out.push([x, y, G[y][x]!]);
        continue;
      }
      const n = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ].some(([a, b]) => a >= 0 && b >= 0 && a < 24 && b < 24 && G[b][a]);
      if (n) out.push([x, y, INK]);
    }
  return out;
}
function portrait(p: Person, size = 72, full = false) {
  const body = personPixels(p, full)
    .map(([x, y, c]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`)
    .join("");
  return `<svg class="sk" width="${size}" height="${size}" viewBox="0 0 24 24" shape-rendering="crispEdges">${body}</svg>`;
}

// ---------------------------------------------------------------- the company (sample data)
const SKIN = ["#f6d2b8", "#ecbf9b", "#d9a07a", "#b17850", "#7e5033"];
// The owner: a placeholder until his photo is drawn. Swap these few values (or this one object) and every screen follows.
const CEO: Person = { skin: SKIN[2], hair: "#2a2224", style: "sidepart", shirt: "#2b4470", hoodie: true };
type Dept = { key: string; title: string; short: string; icon: string; shirt: string };
const DEPTS: Dept[] = [
  { key: "coo", title: "COO", short: "COO", icon: "flag", shirt: "#f08a78" },
  { key: "cfo", title: "CFO", short: "CFO", icon: "money", shirt: "#ffdc6e" },
  { key: "cpo", title: "Chief Product Officer", short: "CPO", icon: "idea", shirt: "#f9a63a" },
  { key: "cto", title: "CTO", short: "CTO", icon: "cog", shirt: "#8fb9ee" },
  { key: "qa", title: "Quality and Security Manager", short: "Quality", icon: "shield", shirt: "#59606f" },
  { key: "ai", title: "Chief AI Officer", short: "AI", icon: "chip", shirt: "#b3a6ee" },
  { key: "cmo", title: "CMO", short: "CMO", icon: "clapper", shirt: "#c4542a" },
  { key: "cx", title: "Customer Feedback Manager", short: "Feedback", icon: "chat", shirt: "#f7c1b0" },
  { key: "res", title: "Head of Research", short: "Research", icon: "find", shirt: "#dba86b" },
];
const D = Object.fromEntries(DEPTS.map((d) => [d.key, d]));
const sh = (k: string) => D[k].shirt;
const HEADS: { d: string; name: string; p: Person; on?: boolean }[] = [
  { d: "cfo", name: "Victor", p: { skin: SKIN[0], hair: "#b9b9c4", style: "short", shirt: sh("cfo"), glasses: true } },
  { d: "cpo", name: "Owen", p: { skin: SKIN[1], hair: "#5b3a26", style: "spiky", shirt: sh("cpo") } },
  { d: "cto", name: "Priya", p: { skin: SKIN[3], hair: "#1f1a1c", style: "long", shirt: sh("cto"), earring: true }, on: true },
  { d: "qa", name: "Grace", p: { skin: SKIN[2], hair: "#3d2a20", style: "bun", shirt: sh("qa"), glasses: true } },
  { d: "ai", name: "Kenji", p: { skin: SKIN[1], hair: "#1f1a1c", style: "curtain", shirt: sh("ai") }, on: true },
  { d: "cmo", name: "Chloe", p: { skin: SKIN[0], hair: "#9a4a2a", style: "wavy", shirt: sh("cmo") }, on: true },
  { d: "cx", name: "Rosa", p: { skin: SKIN[2], hair: "#3d2a20", style: "ponytail", shirt: sh("cx"), earring: true } },
  { d: "res", name: "Aaron", p: { skin: SKIN[4], hair: "#1f1a1c", style: "buzz", shirt: sh("res"), beard: true } },
];
const COO_P: Person = { skin: SKIN[1], hair: "#1f1a1c", style: "bob", shirt: sh("coo"), earring: true };
const TEAMS: Record<string, { name: string; role: string; p: Person; on?: boolean }[]> = {
  cfo: [{ name: "Ruth", role: "Pricing", p: { skin: SKIN[0], hair: "#e2b65a", style: "bob", shirt: sh("cfo") } }],
  cpo: [
    { name: "Nina", role: "Design", p: { skin: SKIN[3], hair: "#1f1a1c", style: "afro", shirt: sh("cpo"), earring: true } },
    { name: "Ethan", role: "UX", p: { skin: SKIN[0], hair: "#6b4630", style: "short", shirt: sh("cpo"), glasses: true } },
  ],
  cto: [
    { name: "Sam", role: "Review", p: { skin: SKIN[2], hair: "#1f1a1c", style: "buzz", shirt: sh("cto"), beard: true }, on: true },
    { name: "Leo", role: "Uptime", p: { skin: SKIN[1], hair: "#9a4a2a", style: "curtain", shirt: sh("cto") } },
    { name: "Ava", role: "Data", p: { skin: SKIN[1], hair: "#2a2224", style: "long", shirt: sh("cto") } },
    { name: "Ben", role: "Release", p: { skin: SKIN[0], hair: "#e2b65a", style: "spiky", shirt: sh("cto") } },
  ],
  qa: [
    { name: "Tara", role: "Testing", p: { skin: SKIN[2], hair: "#1f1a1c", style: "ponytail", shirt: sh("qa") } },
    { name: "Daniel", role: "Security", p: { skin: SKIN[4], hair: "#1f1a1c", style: "short", shirt: sh("qa"), glasses: true } },
    { name: "Hannah", role: "Compliance", p: { skin: SKIN[0], hair: "#c4542a", style: "wavy", shirt: sh("qa") } },
  ],
  ai: [
    { name: "Sofia", role: "Situations", p: { skin: SKIN[2], hair: "#5b3a26", style: "long", shirt: sh("ai"), earring: true } },
    { name: "Ezra", role: "Skylings", p: { skin: SKIN[3], hair: "#2a2224", style: "afro", shirt: sh("ai") }, on: true },
    { name: "Mina", role: "Grading", p: { skin: SKIN[1], hair: "#1f1a1c", style: "bun", shirt: sh("ai"), glasses: true } },
  ],
  cmo: [
    { name: "Marcus", role: "Video", p: { skin: SKIN[4], hair: "#1f1a1c", style: "buzz", shirt: sh("cmo"), earring: true }, on: true },
    { name: "Zoe", role: "Community", p: { skin: SKIN[1], hair: "#e58fb0", style: "bob", shirt: sh("cmo") } },
    { name: "Jade", role: "Campus", p: { skin: SKIN[3], hair: "#1f1a1c", style: "ponytail", shirt: sh("cmo") } },
    { name: "Liam", role: "Growth", p: { skin: SKIN[0], hair: "#6b4630", style: "sidepart", shirt: sh("cmo"), beard: true } },
  ],
  cx: [{ name: "Noah", role: "Support", p: { skin: SKIN[2], hair: "#5b3a26", style: "curtain", shirt: sh("cx"), glasses: true } }],
  res: [],
};

// ---------------------------------------------------------------- the look (tokens from globals.css, sky from lib/sky.ts)
const RISE = 7 * 60 + 5;
const SET = 16 * 60 + 45;
const NIGHT_SKY = skyAt(23 * 60, RISE, SET).map((c) => css(c));
const DAY_SKY = skyAt(10 * 60 + 20, RISE, SET).map((c) => css(c));

const CSS = `
@font-face{font-family:Fraunces;src:url(../../fonts/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(../../fonts/geist-latin.woff2);font-weight:100 900}
:root{--sun:#f7b955}
body.night{--bg:#152643;--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--ac:#7db3f2;--acs:#233f68;
 --glass:rgb(42 62 98 / .62);--glass-edge:rgb(255 255 255 / .14);--ring:rgb(255 255 255 / .08);--pill:rgb(255 255 255 / .07);--pillb:rgb(255 255 255 / .12);
 --page:linear-gradient(180deg,#1a2c56 0%,#16264a 40%,#152643 100%);
 --sky:linear-gradient(180deg,${NIGHT_SKY[0]} 0%,${NIGHT_SKY[1]} 62%,${NIGHT_SKY[2]} 100%);
 --water:linear-gradient(180deg,#2c467c 0%,#203862 40%,#152643 100%);--hz:rgb(220 232 255 / .75);--onsky:#eef3fb;--onsky2:#c8d3e4;--bar:rgb(15 26 46 / .78)}
body.day{--bg:#f6f8fb;--tx:#0f1a2a;--tx2:#36435a;--mu:#5f6b7d;--ac:#2468c4;--acs:#e3eefb;
 --glass:rgb(255 255 255 / .74);--glass-edge:rgb(255 255 255 / .9);--ring:rgb(255 255 255 / .6);--pill:rgb(255 255 255 / .78);--pillb:rgb(255 255 255 / .9);--pilltx:#13213d;
 --page:linear-gradient(180deg,#a9c6ea 0%,#d4e3f4 34%,#f6f8fb 70%);
 --sky:linear-gradient(180deg,${DAY_SKY[0]} 0%,${DAY_SKY[1]} 60%,${DAY_SKY[2]} 100%);
 --water:linear-gradient(180deg,#b9c9db 0%,#dde6f0 45%,#f6f8fb 100%);--hz:rgb(255 255 255 / .95);--onsky:#ffffff;--onsky2:#eef5ff;--bar:rgb(255 255 255 / .93)}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);background:var(--page);background-color:var(--bg);-webkit-font-smoothing:antialiased;overflow:hidden;position:relative;letter-spacing:.012em}
.pi,.sk{display:block;flex:none;image-rendering:pixelated}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.012em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}
/* rail, gear */
.rail{position:absolute;left:0;top:0;bottom:0;width:132px;display:flex;flex-direction:column;align-items:center;padding-top:30px;gap:14px}
.rail a{position:relative;display:flex;flex-direction:column;align-items:center;gap:7px;width:112px;padding:8px 0;color:var(--mu);font-size:13px;font-weight:500;text-align:center;line-height:1.15}
.rail a.on{color:var(--tx)}
.rail a.on:before{content:"";position:absolute;left:-10px;top:4px;bottom:4px;width:3px;border-radius:3px;background:var(--ac)}
.rail .mark{width:36px;height:36px;border-radius:9px}
.gear{position:absolute;top:20px;right:124px;width:46px;height:46px;border-radius:50%;background:var(--glass);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--ring),0 10px 24px -12px #0008;display:flex;align-items:center;justify-content:center}
/* the sky panel */
.panel{position:absolute;left:212px;right:124px;top:84px;border-radius:34px 34px 0 0;background:var(--sky);overflow:hidden}
.water{position:absolute;left:0;right:0;background:var(--water);-webkit-mask-image:linear-gradient(180deg,#000 55%,transparent);mask-image:linear-gradient(180deg,#000 55%,transparent)}
.water:before{content:"";position:absolute;left:0;right:0;top:0;height:2px;background:var(--hz);box-shadow:0 0 14px 2px rgb(190 215 255 / .35)}
.water i{position:absolute;height:1.5px;border-radius:2px;background:rgb(255 255 255 / .12)}
body.day .water i{background:rgb(255 255 255 / .55)}
.title{position:absolute;color:var(--onsky);font-size:36px;display:flex;align-items:center;gap:10px}
.chev{width:14px;height:14px;border-right:2.5px solid currentColor;border-bottom:2.5px solid currentColor;transform:rotate(45deg) translate(-3px,-3px);opacity:.9;margin-left:2px}
.glass{background:var(--glass);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--ring),0 18px 40px -16px rgb(0 0 0 / .55);backdrop-filter:blur(20px)}
body.day .glass{box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--ring),0 16px 36px -14px rgb(15 26 42 / .25)}
.pill{display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 15px;border-radius:999px;background:var(--pill);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--pillb);color:var(--onsky);font-size:16px;font-weight:600}
.mini{width:58px;height:8px;border-radius:5px;background:rgb(255 255 255 / .16);overflow:hidden}
body.day .mini{background:rgb(15 26 42 / .14)}
.mini>i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#f5a524,#ffd27a)}
.sunbtn{color:#13213d;background:linear-gradient(180deg,#fff4cf 0%,#ffdc84 40%,#fbb24a 100%);box-shadow:inset 0 1px 0 rgb(255 255 255 / .85),0 0 0 1px rgb(150 85 15 / .22),0 10px 22px -10px rgb(255 176 70 / .9)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;height:54px;padding:0 24px;border-radius:999px;font:600 18px Geist;letter-spacing:.01em;white-space:nowrap}
.btn.ghost{background:var(--pill);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--pillb);color:var(--pilltx,var(--onsky))}
.round{width:54px;padding:0}
.note{border-radius:28px;padding:16px 18px 16px 16px;display:flex;align-items:center;gap:14px}
.tile{width:44px;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;background:rgb(255 255 255 / .08);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--ring);flex:none}
body.day .tile{background:rgb(255 255 255 / .7)}
.who{font-size:14px;font-weight:600;color:var(--mu);letter-spacing:.04em}
.say{font-size:20px;line-height:1.5;color:var(--tx)}
.chatbar{display:flex;align-items:center;gap:12px;border-radius:30px;padding:8px 8px 8px 24px;background:var(--bar);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--ring),0 18px 40px -16px rgb(0 0 0 / .5);backdrop-filter:blur(30px)}
.chatbar .ph{flex:1;font-size:18px;color:var(--mu)}
.talk{width:56px;height:56px;border-radius:18px;display:flex;align-items:center;justify-content:center}
.chip{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 14px 0 10px;border-radius:999px;background:#13213dd9;color:#ffd27a;font-weight:600;font-size:15px;box-shadow:0 0 0 1px rgb(255 255 255 / .12)}
.bang{position:absolute;width:17px;height:17px;border-radius:50%;background:#e5484d;color:#fff;font:800 11px/17px Geist;text-align:center;box-shadow:0 0 0 2px rgb(0 0 0 / .15)}
.lbl{position:absolute;color:var(--onsky);font-weight:700;font-size:16px;white-space:nowrap;text-shadow:0 1px 2px rgb(0 0 0 / .45),0 0 8px rgb(0 0 0 / .25)}
body.day .lbl{color:#13213d;text-shadow:0 0 6px rgb(255 255 255 / .9),0 0 2px #fff}
.sample{position:absolute;font-size:12px;color:var(--mu);opacity:.75}
.cloud{position:absolute;border-style:solid;border-image-source:var(--cloud-day);border-image-slice:var(--cloud-slice);image-rendering:pixelated}
body.night .cloud{border-image-source:var(--cloud-night)}
`;
const page = (title: string, cls: string, body: string, extra = "") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${CSS}${extra}</style></head><body class="${cls}">${body}</body></html>`;

// ---------------------------------------------------------------- shared pieces
const PLACES: [string, string][] = [
  ["home", "Home"],
  ["chat", "Meeting room"],
  ["team", "Team"],
  ["shift", "Work"],
  ["more", "More"],
];
const rail = (on: string) =>
  `<nav class="rail">${PLACES.map(
    ([ic, n]) => `<a class="${n === on ? "on" : ""}">${ic === "home" ? `<img class="mark" src="file://${MARK}" alt="">` : icon(ic, 32)}${n}</a>`,
  ).join("")}</nav>
<div class="gear">${icon("cog", 32)}</div>`;

// seeded stars
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
function stars(w: number, h: number, n: number, seed: number, skip: [number, number, number, number][] = []) {
  const r = rng(seed);
  let out = "";
  for (let i = 0; i < n; i++) {
    const x = Math.round(r() * w);
    const y = Math.round(r() * h);
    const o = (0.35 + r() * 0.6).toFixed(2);
    if (skip.some(([a, b, c, d]) => x > a && x < a + c && y > b && y < b + d)) continue;
    if (r() < 0.32) out += `<path d="M${x} ${y - 3}v6M${x - 3} ${y}h6" stroke="#fff" stroke-opacity="${o}" stroke-width="1.6"/>`;
    else out += `<rect x="${x}" y="${y}" width="2" height="2" fill="#fff" fill-opacity="${o}"/>`;
  }
  return out;
}
const sparkle = (x: number, y: number, s = 1) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0-8L2-2L8 0L2 2L0 8L-2 2L-8 0L-2-2Z" fill="#f7b955"/>`;
function waterLines(w: number, h: number, seed: number) {
  const r = rng(seed);
  let out = "";
  for (let i = 0; i < 26; i++) out += `<i style="left:${Math.round(r() * w)}px;top:${Math.round(10 + r() * (h - 20))}px;width:${Math.round(18 + r() * 46)}px"></i>`;
  return out;
}

// the company's arc
type Arc = { cx: number; base: number; rx: number; ry: number };
const at = (a: Arc, t: number): [number, number] => [a.cx - a.rx * Math.cos(t * Math.PI), a.base - a.ry * Math.sin(t * Math.PI)];
function arcPath(a: Arc, t0: number, t1: number) {
  const n = 48;
  let d = "";
  for (let i = 0; i <= n; i++) {
    const [x, y] = at(a, t0 + ((t1 - t0) * i) / n);
    d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}
function arcSvg(a: Arc, w: number, h: number, night: boolean, now: number, cur: [number, number], seed = 7, skip: [number, number, number, number][] = []) {
  const past = night
    ? `<linearGradient id="pg" x1="${a.cx - a.rx}" x2="${a.cx}" y1="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f5c36b"/><stop offset=".35" stop-color="#ffffff"/><stop offset="1" stop-color="#7db3f2"/></linearGradient>`
    : `<linearGradient id="pg" x1="${a.cx - a.rx}" x2="${a.cx}" y1="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffc25a"/><stop offset="1" stop-color="#f5a524"/></linearGradient>`;
  return `<svg width="${w}" height="${h}" style="position:absolute;left:0;top:0" aria-hidden="true"><defs>${past}
  <radialGradient id="halo"><stop offset="0" stop-color="${night ? "#9cc6f6" : "#fff3c4"}" stop-opacity="${night ? 0.32 : 0.75}"/><stop offset="1" stop-color="${night ? "#9cc6f6" : "#fff3c4"}" stop-opacity="0"/></radialGradient></defs>
  ${night ? stars(w, a.base - 10, 70, seed, skip) : ""}
  <circle cx="${at(a, now)[0]}" cy="${at(a, now)[1] - 50}" r="${a.ry * 0.62}" fill="url(#halo)"/>
  <path d="${arcPath(a, 0, now)}" fill="none" stroke="url(#pg)" stroke-width="7" stroke-linecap="round" ${night ? "" : 'style="filter:drop-shadow(0 0 6px #ffc25a88)"'}/>
  <path d="${arcPath(a, now, 1)}" fill="none" stroke="#fff" stroke-opacity="${night ? 0.8 : 0.95}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="0 10"/>
  <path d="${arcPath(a, cur[0], cur[1])}" fill="none" stroke="${night ? "#45c4ea" : "#2f8be8"}" stroke-width="10" stroke-linecap="round" style="filter:drop-shadow(0 0 8px ${night ? "#45c4ea99" : "#2f8be888"})"/>
  </svg>`;
}
// a stop on the arc: an icon in place, optionally with "!" (waiting for him)
const stop = (x: number, y: number, ic: string, size = 32, bang = false, extra = "") =>
  `<div style="position:absolute;left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;filter:drop-shadow(0 2px 3px rgb(0 0 0 / .35))">${icon(ic, size)}${
    bang ? `<span class="bang" style="right:-9px;top:-9px">!</span>` : ""
  }${extra}</div>`;

// the one decision, the way Today shows "now"
const thumb = (s: number) =>
  `<div style="width:${s}px;height:${s}px;border-radius:${s * 0.28}px;background:linear-gradient(180deg,#3f7fc8,#9dc3e8);position:relative;overflow:hidden;flex:none;display:flex;align-items:flex-end;justify-content:center;box-shadow:inset 0 1px 0 rgb(255 255 255 / .3),0 0 0 1px rgb(255 255 255 / .14)">${sk("ray", "celebrate", false, s - 8)}<span style="position:absolute;left:4px;bottom:4px;width:22px;height:22px;border-radius:50%;background:#0c1830d9;color:#fff;display:flex;align-items:center;justify-content:center">${icon("play", 16)}</span></div>`;
const decision = (phone = false) => `
<div class="row" style="gap:14px;align-items:center">${phone ? thumb(56) : icon("clapper", 48)}<h1 class="serif" style="font-size:${phone ? 27 : 38}px;line-height:1.12;color:var(--onsky);white-space:nowrap">Post “Study with me”?</h1></div>`;
const decisionButtons = (phone = false) => `
<div class="row" style="gap:${phone ? 8 : 12}px">
 <button class="btn sunbtn" style="${phone ? "height:58px;padding:0;flex:1;font-size:18px" : ""}">${icon("check", 16)}Yes, post it</button>
 <button class="btn ghost" style="${phone ? "height:58px;padding:0;flex:1;font-size:18px" : ""}">Send changes</button>
 ${phone ? "" : `<button class="btn ghost round" aria-label="Watch it">${icon("play", 16)}</button>`}
</div>`;
const cooNote = (phone = false) => `
<div class="glass note"${phone ? ' style="border-radius:24px;padding:12px 12px 12px 12px"' : ""}>
 <div class="tile">${icon("flag", 32)}</div>
 <div class="col" style="flex:1;gap:2px"><span class="who">COO</span><span class="say" style="font-size:${phone ? 18 : 20}px">Nothing ships today.</span></div>
 <button class="btn ghost round" aria-label="Listen" style="height:48px;width:48px">${icon("listen", 16)}</button>
</div>`;
const chatbar = (ph: string, big = false) => `
<div class="chatbar"><span class="ph">${ph}</span><button class="talk sunbtn" aria-label="Talk" style="${big ? "width:64px;height:64px;border-radius:20px" : ""}">${icon("voice", big ? 32 : 16)}</button></div>`;

// ---------------------------------------------------------------- 1. Home (laptop), night and day
function homeLaptop(night: boolean) {
  const W = 1104;
  const H = 700;
  const arc: Arc = { cx: 318, base: 612, rx: 262, ry: 212 };
  const now = 0.5;
  const [nx, ny] = at(arc, now);
  const [tx, ty] = at(arc, 0.36);
  const [vx, vy] = at(arc, 0.22);
  const [fx, fy] = at(arc, 0.1);
  const [bx, by] = at(arc, 0.86);
  const cloudA = weatherCloudStyle(0, "tip");
  const cloudB = weatherCloudStyle(2, "tip");
  const cloud = (s: any, x: number, y: number, w: number, o = 1) =>
    `<div class="cloud" style="left:${x}px;top:${y}px;width:${w}px;height:${(9 + 5) * 2 + 6}px;--cloud-day:${s["--cloud-day"].replace(/"/g, "&quot;")};--cloud-night:${s["--cloud-night"].replace(/"/g, "&quot;")};--cloud-slice:${s["--cloud-slice"]};border-width:${s.borderWidth};opacity:${o}"></div>`;
  return page(
    "HQ Home",
    night ? "night" : "day",
    `<div style="width:1440px;height:900px;position:relative">
${rail("Home")}
<div class="panel" style="height:${H}px;background:var(--sky) top/100% ${arc.base}px no-repeat">
 ${night ? "" : cloud(cloudA, 330, 196, 150, 0.95) + cloud(cloudB, 170, 84, 110, 0.85)}
 ${arcSvg(arc, W, H, night, now, [0.36, 0.6], night ? 11 : 3, [[570, 130, 530, 480], [0, 0, 240, 80]])}
 <div class="title serif" style="left:28px;top:22px">Today<span class="chev"></span></div>
 <!-- what the company did and is doing, as stops on its day -->
 ${stop(fx, fy, "tick", 32)}
 <div class="lbl" style="left:${fx + 26}px;top:${fy - 6}px">Sync fix</div>
 ${stop(vx, vy, "clapper", 32, true)}
 ${stop(tx, ty, "chip", 32)}
 <div style="position:absolute;left:${tx - 29}px;top:${ty + 24}px" class="mini"><i style="width:42%"></i></div>
 ${stop(bx, by, "note", 32)}
 <div class="lbl" style="left:${bx - 128}px;top:${by - 12}px;opacity:.92">Brief · 8 AM</div>
 <svg width="${W}" height="${H}" style="position:absolute;left:0;top:0">${sparkle(232, 566, 1)}${sparkle(330, 520, 0.8)}${sparkle(150, 600, 0.75)}</svg>
 <!-- you, at now -->
 <div style="position:absolute;left:${nx - 48}px;top:${ny - 92}px">${portrait(CEO, 96, true)}</div>
 <div class="water" style="top:${arc.base}px;height:${H - arc.base}px">${waterLines(W, H - arc.base, 5)}</div>
 <!-- the one thing that needs you -->
 <div class="col" style="position:absolute;left:600px;top:150px;width:480px;gap:20px">
  ${decision()}
  ${decisionButtons()}
  <div class="row" style="gap:10px;font-size:19px;color:var(--onsky2)">Then ${icon("chip", 16)} Training ends · 2 AM</div>
  <div style="height:4px"></div>
  ${cooNote()}
 </div>
 <div class="col" style="position:absolute;left:600px;top:484px;width:480px;gap:12px">
  <div class="row" style="gap:10px"><span class="chip">${icon("chat", 16)}Meeting room</span></div>
  ${chatbar("Message the meeting room…")}
 </div>
 <div class="sample" style="left:28px;bottom:20px">Sample data</div>
</div>
</div>`,
  );
}

// ---------------------------------------------------------------- 2. Meeting room (laptop, night)
function meetingRoom() {
  const W = 1104;
  const H = 816;
  const colL = 170;
  const colW = 760;
  const msg = (dept: string, text: string, extra = "", listen = false) => `
<div class="row" style="gap:16px;align-items:flex-start">
 <div class="tile" style="width:48px;height:48px;border-radius:15px">${icon(D[dept].icon, 32)}</div>
 <div class="col" style="gap:2px;flex:1"><span class="who">${D[dept].title}</span>
  <div class="row" style="gap:14px"><span class="say">${text}</span>${listen ? `<button class="btn ghost round" aria-label="Listen" style="height:40px;width:40px">${icon("listen", 16)}</button>` : ""}</div>${extra}</div>
</div>`;
  const ask = `
<div class="glass" style="border-radius:24px;padding:12px 20px 12px 12px;margin-top:10px;display:flex;gap:16px;align-items:center;align-self:flex-start">
 ${thumb(80).replace("width:80px;height:80px", "width:112px;height:80px")}
 <div class="col" style="gap:10px">
  <div class="row" style="gap:10px"><button class="btn sunbtn" style="height:50px">${icon("check", 16)}Yes, post it</button><button class="btn ghost" style="height:50px">Send changes</button></div>
  <div class="row" style="gap:8px;color:var(--mu);font-size:16px">${icon("voice", 16)}Or say “yes, post it”</div>
 </div>
</div>`;
  const spend = `
<div class="row" style="gap:12px;margin-top:8px">
 <div class="mini" style="width:200px;height:12px;border-radius:7px"><i style="width:30%"></i></div>
 <button class="btn ghost" style="height:44px;padding:0 16px;font-size:16px">${icon("pause", 16)}Pause</button>
 <button class="btn ghost" style="height:44px;padding:0 16px;font-size:16px">${icon("stop", 16)}Stop</button>
</div>`;
  return page(
    "HQ Meeting room",
    "night",
    `<div style="width:1440px;height:900px;position:relative">
${rail("Meeting room")}
<div class="panel" style="height:${H}px">
 <svg width="${W}" height="${H}" style="position:absolute;left:0;top:0">${stars(W, H - 40, 110, 21, [[colL - 10, 136, colW + 80, 600], [0, 0, 420, 76], [0, 76, W, 52]])}</svg>
 <div class="title serif" style="left:28px;top:20px">${icon("chat", 32)}Meeting room</div>
 <button class="btn sunbtn" style="position:absolute;right:28px;top:22px;height:48px;font-size:17px">${icon("listen", 16)}Catch me up</button>
 <!-- who's here: tap one to talk alone -->
 <div class="row" style="position:absolute;left:28px;right:28px;top:84px;gap:8px;flex-wrap:nowrap">
  ${DEPTS.map((d) => `<span class="pill" style="height:40px;padding:0 13px 0 9px;font-size:15px">${icon(d.icon, 16)}${d.short}${["coo", "cto", "ai", "cmo"].includes(d.key) ? '<i style="width:7px;height:7px;border-radius:50%;background:#f7b955;box-shadow:0 0 6px #f7b955"></i>' : ""}</span>`).join("")}
 </div>
 <div class="col" style="position:absolute;left:${colL}px;top:150px;width:${colW}px;gap:18px">
  ${msg("coo", "Nothing ships today. One video waits for your yes.", "", true)}
  ${msg("cmo", "“Study with me” is ready. Post it?", ask)}
  ${msg("cto", "Sync fix is in review.")}
  ${msg("cfo", "Training spend: 18 of 60 credits.", spend)}
  <div class="row" style="gap:14px;justify-content:flex-end;align-items:flex-end">
   <div style="background:#233f68;border-radius:22px 22px 6px 22px;padding:10px 20px;box-shadow:inset 0 1px 0 rgb(255 255 255 / .14),0 0 0 1px rgb(125 179 242 / .35)"><span class="say">Good. Let it run overnight.</span></div>
   <div class="tile" style="width:48px;height:48px;border-radius:15px;overflow:hidden;align-items:flex-end">${portrait(CEO, 48)}</div>
  </div>
 </div>
 <div class="water" style="top:${H - 40}px;height:40px">${waterLines(W, 40, 9)}</div>
 <div style="position:absolute;left:${colL}px;width:${colW + 64}px;top:${H - 126}px">${chatbar("Message the meeting room…", true)}</div>
 <div class="sample" style="right:28px;bottom:12px">Sample data</div>
</div>
</div>`,
  );
}

// ---------------------------------------------------------------- 3. Team (laptop, night): the family tree
function team() {
  const W = 1104;
  const H = 816;
  const colW = 132;
  const gap = 4;
  const left = (W - (8 * colW + 7 * gap)) / 2;
  const colX = (i: number) => left + i * (colW + gap);
  const centerX = W / 2;
  const face = (p: Person, s: number) =>
    `<div style="width:${s}px;height:${s}px;border-radius:${s * 0.26}px;background:linear-gradient(180deg,#30507f,#1e3150);box-shadow:inset 0 1px 0 rgb(255 255 255 / .16),0 0 0 1px rgb(255 255 255 / .1),0 10px 24px -12px #000a;overflow:hidden;display:flex;align-items:flex-end;justify-content:center;flex:none">${portrait(p, s)}</div>`;
  const dot = '<i style="width:8px;height:8px;border-radius:50%;background:#f7b955;box-shadow:0 0 6px #f7b955;display:inline-block"></i>';
  const yYou = 16;
  const yCoo = 152;
  const yHead = 300;
  const yTeam = 462;
  let lines = "";
  const L = (d: string) => (lines += `<path d="${d}" fill="none" stroke="#7db3f2" stroke-opacity=".55" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`);
  L(`M${centerX} ${yYou + 110}V${yCoo - 6}`);
  L(`M${centerX} ${yCoo + 110}V${yHead - 22}`);
  L(`M${colX(0) + colW / 2} ${yHead - 6}V${yHead - 22}H${colX(7) + colW / 2}V${yHead - 6}`);
  for (let i = 1; i < 7; i++) L(`M${colX(i) + colW / 2} ${yHead - 22}V${yHead - 6}`);
  HEADS.forEach((h, i) => {
    const n = TEAMS[h.d].length;
    if (!n) return;
    const x = colX(i) + 14;
    const yLast = yTeam + (n - 1) * 66 + 26;
    L(`M${colX(i) + colW / 2} ${yHead + 130}V${yTeam - 14}H${x}V${yLast}`);
    for (let k = 0; k < n; k++) L(`M${x} ${yTeam + k * 66 + 26}h8`);
  });
  const big = (p: Person, name: string, title: string, y: number, ic: string, on = false) => `
<div class="col" style="position:absolute;left:${centerX - 100}px;top:${y}px;width:200px;align-items:center;gap:8px">${face(p, 72)}
 <div class="row" style="gap:8px;font-size:18px;font-weight:700">${name}${on ? dot : ""}<span class="row" style="gap:6px;color:var(--mu);font-size:15px;font-weight:600;margin-left:4px">${icon(ic, 16)}${title}</span></div></div>`;
  return page(
    "HQ Team",
    "night",
    `<div style="width:1440px;height:900px;position:relative">
${rail("Team")}
<div class="panel" style="height:${H}px">
 <svg width="${W}" height="${H}" style="position:absolute;left:0;top:0">${stars(W, 760, 110, 33, [[0, 286, W, 460], [W / 2 - 130, 0, 260, 290], [0, 0, 260, 80]])}${lines}</svg>
 <div class="title serif" style="left:28px;top:22px">${icon("team", 32)}Team</div>
 ${big(CEO, "You", "CEO", yYou, "today")}
 ${big(COO_P, "Maya", "COO", yCoo, "flag", true)}
 ${HEADS.map(
   (h, i) => `<div class="col" style="position:absolute;left:${colX(i)}px;top:${yHead}px;width:${colW}px;align-items:center;gap:6px">${face(h.p, 72)}
   <div class="row" style="gap:6px;font-size:17px;font-weight:700">${h.name}${h.on ? dot : ""}</div><div class="row" style="gap:6px;color:var(--mu);font-size:14px;font-weight:600">${icon(D[h.d].icon, 16)}${D[h.d].short}</div></div>`,
 ).join("")}
 ${HEADS.map((h, i) =>
   TEAMS[h.d]
     .map(
       (m, k) => `<div class="row" style="position:absolute;left:${colX(i) + 24}px;top:${yTeam + k * 66}px;width:${colW - 22}px;gap:9px">${face(m.p, 48)}
   <div class="col" style="gap:1px;min-width:0"><div class="row" style="gap:5px;font-size:15px;font-weight:700">${m.name}${m.on ? dot : ""}</div><span style="color:var(--mu);font-size:13px;font-weight:500">${m.role}</span></div></div>`,
     )
     .join(""),
 ).join("")}
 <div class="water" style="top:${H - 46}px;height:46px">${waterLines(W, 46, 4)}</div>
 <div class="sample" style="right:28px;bottom:16px">Sample data</div>
</div>
</div>`,
  );
}

// ---------------------------------------------------------------- 4. Home (phone, night)
function homePhone() {
  const W = 390;
  const base = 300;
  const arc: Arc = { cx: 195, base, rx: 146, ry: 140 };
  const now = 0.5;
  const [nx, ny] = at(arc, now);
  const [tx, ty] = at(arc, 0.36);
  const [vx, vy] = at(arc, 0.22);
  const [fx, fy] = at(arc, 0.09);
  const [bx, by] = at(arc, 0.86);
  const dock = `<nav class="glass" style="position:absolute;left:12px;right:12px;bottom:14px;height:68px;border-radius:30px;display:flex;align-items:center;justify-content:space-around;padding:0 6px;background:rgb(15 26 46 / .82)">
${PLACES.map(
  ([ic, n]) =>
    `<a style="display:flex;flex-direction:column;align-items:center;gap:4px;width:${n === "Meeting room" ? 82 : 62}px;padding:6px 0;border-radius:20px;font-size:11.5px;font-weight:600;color:${n === "Home" ? "var(--tx)" : "var(--mu)"};${n === "Home" ? "background:#233f68" : ""};white-space:nowrap">${ic === "home" ? `<img src="file://${MARK}" style="width:28px;height:28px;border-radius:7px">` : icon(ic, 32).replace('width="32" height="32"', 'width="28" height="28"')}${n}</a>`,
).join("")}</nav>`;
  return page(
    "HQ Home",
    "night",
    `<div style="width:390px;height:844px;position:relative;overflow:hidden;background:var(--bg)">
 <div style="position:absolute;inset:0 0 auto 0;height:${base}px;background:var(--sky)"></div>
 ${arcSvg(arc, W, base + 4, true, now, [0.36, 0.6], 17, [[0, 20, 200, 80], [320, 10, 70, 60]])}
 <div class="title serif" style="left:20px;top:34px;font-size:34px">Today<span class="chev"></span></div>
 <div style="position:absolute;right:16px;top:30px">${icon("cog", 32)}</div>
 ${stop(fx, fy, "tick", 32)}
 ${stop(vx, vy, "clapper", 32, true)}
 ${stop(tx, ty, "chip", 32)}
 <div class="mini" style="position:absolute;left:${tx - 12}px;top:${ty + 22}px;width:48px;height:6px"><i style="width:42%"></i></div>
 ${stop(bx, by, "note", 32)}
 <div style="position:absolute;left:${nx - 36}px;top:${ny - 69}px">${portrait(CEO, 72, true)}</div>
 <div class="water" style="top:${base}px;height:110px">${waterLines(W, 100, 12)}</div>
 <div class="col" style="position:absolute;left:20px;right:20px;top:${base + 60}px;gap:18px">
  ${decision(true)}
  ${decisionButtons(true)}
  ${cooNote(true)}
 </div>
 <!-- talk first: the big sun button, typing beside it -->
 <div style="position:absolute;left:12px;right:12px;bottom:98px;height:68px">
  <div class="glass" style="position:absolute;inset:0;border-radius:30px;background:rgb(15 26 46 / .82)"></div>
  <button class="btn ghost round" aria-label="Type" style="position:absolute;left:12px;top:10px;height:48px;width:48px;color:var(--tx2)">${icon("keys", 16)}</button>
  <button class="sunbtn" aria-label="Talk to the meeting room" style="position:absolute;left:50%;top:-34px;transform:translateX(-50%);width:96px;height:96px;border-radius:34px;border:0;display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;font:700 15px Geist;color:#13213d">${icon("voice", 32)}Talk</button>
  <button class="btn ghost round" aria-label="Catch me up" style="position:absolute;right:12px;top:10px;height:48px;width:48px">${icon("listen", 16)}</button>
 </div>
 ${dock}
 <div class="sample" style="right:20px;top:${base + 22}px;font-size:11px">Sample data</div>
</div>`,
  );
}

// ---------------------------------------------------------------- render
const screens: Record<string, { html: string; w: number; h: number }> = {
  "home-night-laptop": { html: homeLaptop(true), w: 1440, h: 900 },
  "home-day-laptop": { html: homeLaptop(false), w: 1440, h: 900 },
  "meeting-room-night-laptop": { html: meetingRoom(), w: 1440, h: 900 },
  "team-night-laptop": { html: team(), w: 1440, h: 900 },
  "home-night-phone": { html: homePhone(), w: 390, h: 844 },
};
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const counts: Record<string, number> = {};
for (const [name, s] of Object.entries(screens)) {
  const file = resolve(OUT, name + ".html");
  writeFileSync(file, s.html);
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.goto("file://" + file);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(150);
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  counts[name] = await p.evaluate(() => document.body.innerText.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length);
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(counts));
