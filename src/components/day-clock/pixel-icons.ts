/**
 * Our own little pixel icons for the day clock (owner, 2026-11-10: "make our own creative pixel emojis that just float
 * over where they're at, no boxes around them, nice simple and cute"). The data keeps its emoji (a pin, a title, a kind);
 * this draws it as a 12×12 pixel picture in the skylings' style: one dark outline, a few bright colours. An emoji we
 * haven't drawn (one someone typed themselves) shows as itself, also without a box.
 */

const PAL: Record<string, string> = {
  k: "#1f2a44", // outline
  w: "#ffffff",
  c: "#fff1c2", // cream
  y: "#ffd23f", // yellow
  o: "#ff9f40", // orange
  r: "#ff5a5a", // red
  p: "#ff8fb1", // pink
  b: "#5aa0ff", // blue
  B: "#2f6fd1", // deep blue
  l: "#a8d4ff", // light blue
  g: "#4cd07d", // green
  G: "#2a9d5c", // deep green
  t: "#f2c49b", // skin
  n: "#b0723f", // brown
  N: "#6b3f1f", // dark brown
  s: "#d5dde8", // silver
  S: "#8a97ab", // grey
  x: "#3a4660", // charcoal
};

const ART: Record<string, string[]> = {
  moon: [
    ".....kkkk...",
    "...kkyyyk...",
    "..kyyyk.....",
    ".kyyyk......",
    ".kyyk.......",
    "kyyyk.......",
    "kyyyk.......",
    "kyyyyk......",
    ".kyyyyk.....",
    ".kyyyyykkk..",
    "..kkyyyyyyk.",
    "....kkkkkk..",
  ],
  sun: [
    ".....oo.....",
    ".o..kkkk..o.",
    "..okyyyyko..",
    "..kyyyyyyk..",
    ".kyykyykyyk.",
    "okyyyyyyyyko",
    "okykyyyykyko",
    ".kyykkkkyyk.",
    "..kyyyyyyk..",
    "..okyyyyko..",
    ".o..kkkk..o.",
    ".....oo.....",
  ],
  // a to-do: a sky-blue checkmark floating on its own (owner, 2026-11-10: no box); done is the green one
  todo: [
    "............",
    "..........kk",
    ".........kbk",
    "........kbbk",
    ".......kbbk.",
    ".kk...kbbk..",
    "klbk.kbbk...",
    "kbbbkbbk....",
    ".kbbbbbk....",
    "..kbbbk.....",
    "...kbk......",
    "....k.......",
  ],
  done: [
    "............",
    "..........kk",
    ".........kgk",
    "........kggk",
    ".......kggk.",
    ".kk...kggk..",
    "kggk.kggk...",
    "kgggkggk....",
    ".kgggggk....",
    "..kgggk.....",
    "...kgk......",
    "....k.......",
  ],
  paper: [
    ".kkkkkkk....",
    ".kwwwwwkk...",
    ".kwwwwwkwk..",
    ".kwwwwwkkkk.",
    ".kwsssssswk.",
    ".kwwwwwwwwk.",
    ".kwsssssswk.",
    ".kwwwwwwwwk.",
    ".kwssssswwk.",
    ".kwwwwwwwwk.",
    ".kkkkkkkkkk.",
    "............",
  ],
  pencil: [
    "..........kk",
    ".........kpk",
    "........kppk",
    ".......kykk.",
    "......kyyk..",
    ".....kyyk...",
    "....kyyk....",
    "...kyyk.....",
    "..kcyk......",
    "..kcck......",
    ".kxkk.......",
    ".kk.........",
  ],
  books: [
    "............",
    "..kkkkkkkkk.",
    "..krrrrrrrck",
    "..kkkkkkkkk.",
    ".kkkkkkkkkk.",
    ".kbbbbbbbbck",
    ".kkkkkkkkkk.",
    "kkkkkkkkkk..",
    "kggggggggck.",
    "kkkkkkkkkk..",
    "............",
    "............",
  ],
  briefcase: [
    "............",
    "....kkkk....",
    "...kk..kk...",
    ".kkkkkkkkkk.",
    "knnnnnnnnnnk",
    "knnnnnnnnnnk",
    "kNNNNyyNNNNk",
    "knnnnyynnnnk",
    "knnnnnnnnnnk",
    "knnnnnnnnnnk",
    ".kkkkkkkkkk.",
    "............",
  ],
  cap: [
    "............",
    ".....kk.....",
    "...kkxxkk...",
    ".kkxxxxxxkk.",
    "kxxxxxxxxxxk",
    ".kkxxxxxxkyk",
    "..kkkxxkkkyk",
    "..kxxxxxxkyk",
    "..kxxxxxxk.y",
    "...kkkkkk...",
    "............",
    "............",
  ],
  ask: [
    "............",
    ".kkkkkkkkkk.",
    "kwwwwwwwwwwk",
    "kwwwkkkwwwwk",
    "kwwkwwwkwwwk",
    "kwwwwwkwwwwk",
    "kwwwwkwwwwwk",
    "kwwwwwwwwwwk",
    "kwwwwkwwwwwk",
    ".kkwkkkkkkk.",
    "..kk........",
    "............",
  ],
  flask: [
    "....kkkk....",
    "....kwwk....",
    "....kwwk....",
    "...kwwwwk...",
    "..kwwwwwwk..",
    ".kggggggggk.",
    ".kgwggggggk.",
    "kggggggwgggk",
    "kggggggggggk",
    ".kkkkkkkkkk.",
    "............",
    "............",
  ],
  dumbbell: [
    "............",
    "............",
    ".kk......kk.",
    "kSSk....kSSk",
    "kSSkkkkkkSSk",
    "kSSssssssSSk",
    "kSSkkkkkkSSk",
    "kSSk....kSSk",
    ".kk......kk.",
    "............",
    "............",
    "............",
  ],
  shoe: [
    "............",
    "............",
    "....kkk.....",
    "...kbbbk....",
    "...kbwbk....",
    "...kbbbkk...",
    "..kbbbbbbkk.",
    ".kbbbbbbbbbk",
    "kwwwwwwwwwwk",
    ".kkkkkkkkkk.",
    "............",
    "............",
  ],
  bowl: [
    "...S..S.....",
    "..S..S..S...",
    "...S..S..S..",
    "............",
    "kkkkkkkkkkkk",
    "kooooooooook",
    "kwwwwwwwwwwk",
    ".kwwwwwwwwk.",
    "..kwwwwwwk..",
    "...kkkkkk...",
    "............",
    "............",
  ],
  coffee: [
    "...S..S.....",
    "..S..S......",
    "...S..S.....",
    ".kkkkkkkk...",
    ".kNNNNNNkkk.",
    ".kwwwwwwk.k.",
    ".kwwwwwwk.k.",
    ".kwwwwwwkkk.",
    "..kwwwwk....",
    "...kkkk.....",
    "............",
    "............",
  ],
  tooth: [
    "............",
    "..kkk..kkk..",
    ".kwwwkkwwwk.",
    ".kwwwwwwwwk.",
    ".kwwwwwwwwk.",
    ".kwwwwwwwwk.",
    "..kwwwwwwk..",
    "..kwwkkwwk..",
    "..kwk..kwk..",
    "..kk....kk..",
    "............",
    "............",
  ],
  medical: [
    "............",
    "..kkkkkkkk..",
    ".kwwwwwwwwk.",
    ".kwwwrrwwwk.",
    ".kwwwrrwwwk.",
    ".kwrrrrrrwk.",
    ".kwrrrrrrwk.",
    ".kwwwrrwwwk.",
    ".kwwwrrwwwk.",
    ".kwwwwwwwwk.",
    "..kkkkkkkk..",
    "............",
  ],
  people: [
    "............",
    ".......kkk..",
    "..kkk.ktttk.",
    ".ktttkktttk.",
    ".ktttk.kkk..",
    "..kkk.kgggk.",
    ".kbbbkkggggk",
    "kbbbbbkggggk",
    "kbbbbbkkkkk.",
    "kkkkkkk.....",
    "............",
    "............",
  ],
  phone: [
    "............",
    ".kkk........",
    "kgggk.......",
    "kgggk.......",
    ".kggk.......",
    ".kgggk......",
    "..kgggk.....",
    "...kgggkkk..",
    "....kgggggk.",
    ".....kkgggk.",
    ".......kkk..",
    "............",
  ],
  plane: [
    "............",
    ".....kk.....",
    ".....kbk....",
    "kk...kbbk...",
    "kbk..kbbbk..",
    "kbbkkklbbbkk",
    "kbbbbbbbbbbk",
    "kbbkkklbbbkk",
    "kbk..kbbbk..",
    "kk...kbbk...",
    ".....kbk....",
    ".....kk.....",
  ],
  cake: [
    "......r.....",
    "......y.....",
    "......k.....",
    "..kkkkkkkk..",
    ".kwwwwwwwwk.",
    ".kpwpppwppk.",
    ".kppppppppk.",
    ".kcccccccck.",
    ".kppppppppk.",
    ".kkkkkkkkkk.",
    "............",
    "............",
  ],
  medal: [
    "..kk....kk..",
    "..kbk..kbk..",
    "...kbkkbk...",
    "....kbbk....",
    "...kkkkkk...",
    "..kyyyyyyk..",
    ".kyyyyyyyyk.",
    ".kyyywwyyyk.",
    ".kyyyyyyyyk.",
    "..kyyyyyyk..",
    "...kkkkkk...",
    "............",
  ],
  barber: [
    "....kkkk....",
    "...kkkkkk...",
    "....kwrk....",
    "....krbk....",
    "....kbwk....",
    "....kwrk....",
    "....krbk....",
    "....kbwk....",
    "....kwrk....",
    "...kkkkkk...",
    "....kkkk....",
    "............",
  ],
  clapper: [
    "............",
    ".kkkkkkkkkk.",
    ".kwxwxwxwxk.",
    ".kkkkkkkkkk.",
    ".kxxxxxxxxk.",
    ".kxxxxxxxxk.",
    ".kxxxxxxxxk.",
    ".kxxxxxxxxk.",
    ".kkkkkkkkkk.",
    "............",
    "............",
    "............",
  ],
  party: [
    "............",
    "...y...p....",
    ".......p..b.",
    ".r...kk.....",
    "....kook..y.",
    "...koook....",
    "..kooook.r..",
    ".koooook....",
    "kooooook..b.",
    "kkkkkkkk....",
    "............",
    "............",
  ],
  card: [
    "............",
    "............",
    "............",
    ".kkkkkkkkkk.",
    "kbbbbbbbbbbk",
    "kxxxxxxxxxxk",
    "kbbbbbbbbbbk",
    "kbyybbbbbbbk",
    "kbbbbbbwwwbk",
    ".kkkkkkkkkk.",
    "............",
    "............",
  ],
  mappin: [
    "............",
    "....kkkkk...",
    "...krrrrrk..",
    "..krrwwrrrk.",
    "..krrwwrrrk.",
    "..krrrrrrrk.",
    "...krrrrrk..",
    "....krrrk...",
    ".....krk....",
    "......k.....",
    "............",
    "............",
  ],
  calendar: [
    "............",
    "..k....k....",
    ".kkkkkkkkkk.",
    ".krrrrrrrrk.",
    ".kkkkkkkkkk.",
    ".kwwwwwwwwk.",
    ".kwkwkwkwwk.",
    ".kwwwwwwwwk.",
    ".kwkwkwkwwk.",
    ".kwwwwwwwwk.",
    ".kkkkkkkkkk.",
    "............",
  ],
  bell: [
    "............",
    ".....kk.....",
    "....kyyk....",
    "...kyyyyk...",
    "...kyyyyk...",
    "..kyyyyyyk..",
    "..kyyyyyyk..",
    ".kyyyyyyyyk.",
    "kkkkkkkkkkkk",
    ".....kk.....",
    "............",
    "............",
  ],
  pushpin: [
    "............",
    "....kkkkk...",
    "...krrrrrk..",
    "...krwrrrk..",
    "...krrrrrk..",
    "....kkkkk...",
    ".....kSk....",
    ".....kSk....",
    "......k.....",
    "............",
    "............",
    "............",
  ],
  cart: [
    "............",
    "kk..........",
    ".kkkkkkkkkk.",
    "..kbbbbbbbk.",
    "..kbbbbbbk..",
    "...kbbbbbk..",
    "...kkkkkkk..",
    "...k........",
    "...kkkkkkk..",
    "...kk...kk..",
    "............",
    "............",
  ],
  house: [
    ".....kk.....",
    "....krrk....",
    "...krrrrk...",
    "..krrrrrrk..",
    ".krrrrrrrrk.",
    "kkkkkkkkkkkk",
    ".kcccccccck.",
    ".kcbbccnnck.",
    ".kcbbccnnck.",
    ".kcccccnnck.",
    ".kkkkkkkkkk.",
    "............",
  ],
  car: [
    "............",
    "............",
    "...kkkkkk...",
    "..krllrllk..",
    ".krrrrrrrrk.",
    "krrrrrrrrrrk",
    "krwrrrrrrwrk",
    ".kkxkkkkxkk.",
    "..kxk..kxk..",
    "...k....k...",
    "............",
    "............",
  ],
  flag: [
    "kkkkkkkkkk..",
    "kwxwxwxwxk..",
    "kxwxwxwxwk..",
    "kwxwxwxwxk..",
    "kkkkkkkkkk..",
    "k...........",
    "k...........",
    "k...........",
    "k...........",
    "k...........",
    "k...........",
    "............",
  ],
  target: [
    "...kkkkkk...",
    "..krrrrrrk..",
    ".krwwwwwwrk.",
    ".krwrrrrwrk.",
    ".krwrkkrwrk.",
    ".krwrkkrwrk.",
    ".krwrrrrwrk.",
    ".krwwwwwwrk.",
    "..krrrrrrk..",
    "...kkkkkk...",
    "............",
    "............",
  ],
  hourglass: [
    ".kkkkkkkkkk.",
    "..kwwwwwwk..",
    "..kyyyyyyk..",
    "...kyyyyk...",
    "....kyyk....",
    ".....kk.....",
    "....kwwk....",
    "...kwyywk...",
    "..kwyyyywk..",
    "..kyyyyyyk..",
    ".kkkkkkkkkk.",
    "............",
  ],
  cash: [
    "............",
    "............",
    "kkkkkkkkkkkk",
    "kggggggggggk",
    "kgggkkkkgggk",
    "kgggkGGkgggk",
    "kgggkkkkgggk",
    "kggggggggggk",
    "kkkkkkkkkkkk",
    "............",
    "............",
    "............",
  ],
  moneybag: [
    "....kkkk....",
    ".....kk.....",
    "....kyyk....",
    "...kyyyyk...",
    "..kyyyyyyk..",
    ".kyyykkyyyk.",
    ".kyykyyyyyk.",
    ".kyyykkyyyk.",
    ".kyyyyykyyk.",
    ".kyyykkyyyk.",
    "..kkkkkkkk..",
    "............",
  ],
  heart: [
    "...........y",
    ".kkk...kkk..",
    "kpppk.kpppk.",
    "kpwpppppppk.",
    "kpppppppppk.",
    ".kpppppppk..",
    "..kpppppk...",
    "...kpppk....",
    "....kpk.....",
    ".....k......",
    "............",
    "............",
  ],
  sleep: [
    "........BBBB",
    "..........B.",
    ".........B..",
    "........BBBB",
    "............",
    "BBBBBBB.....",
    ".....BB.....",
    "....BB......",
    "...BB.......",
    "..BB........",
    ".BB.........",
    "BBBBBBB.....",
  ],
  coinwings: [
    "............",
    "............",
    "....kkkk....",
    "l..kyyyyk..l",
    "llkyyoyyykll",
    "llkyoyyyykll",
    ".lkyyooyykl.",
    "..kyyyyoyk..",
    "...kyooyk...",
    "....kkkk....",
    "............",
    "............",
  ],
  star: [
    ".....kk.....",
    "....kyyk....",
    "....kyyk....",
    "kkkkkyykkkkk",
    "kyyyyyyyyyyk",
    ".kyyyyyyyyk.",
    "..kyyyyyyk..",
    "..kyyyyyyk..",
    ".kyyykkyyyk.",
    ".kyyk..kyyk.",
    ".kkk....kkk.",
    "............",
  ],
};

/** Which picture each emoji gets (variation selectors ignored). */
const OF: Record<string, keyof typeof ART> = {
  "🌙": "moon",
  "☀": "sun",
  "☑": "todo",
  "✅": "done",
  "📄": "paper",
  "📝": "pencil",
  "📚": "books",
  "💼": "briefcase",
  "🎓": "cap",
  "🙋": "ask",
  "🧪": "flask",
  "🏋": "dumbbell",
  "🏃": "shoe",
  "👟": "shoe",
  "🍽": "bowl",
  "☕": "coffee",
  "🦷": "tooth",
  "🩺": "medical",
  "👥": "people",
  "📞": "phone",
  "✈": "plane",
  "🎂": "cake",
  "🏅": "medal",
  "💈": "barber",
  "🎬": "clapper",
  "🎉": "party",
  "💳": "card",
  "📍": "mappin",
  "🗓": "calendar",
  "🔔": "bell",
  "📌": "pushpin",
  "🛒": "cart",
  "🏠": "house",
  "🚗": "car",
  "🏁": "flag",
  "🎯": "target",
  "⏳": "hourglass",
  "💵": "cash",
  "💰": "moneybag",
  "🤞": "heart",
  "😴": "sleep",
  "💸": "coinwings",
  "⭐": "star",
};

type Paths = { fill: string; d: string }[];
const cache = new Map<string, Paths>();
const norm = (e: string) => e.replace(/️/g, "").trim();

/** The picture's coloured paths (one per colour, merged runs), or null for an emoji we haven't drawn. */
export function pixelPaths(emoji: string): Paths | null {
  const key = OF[norm(emoji)];
  return key ? pixelPathsOfKey(key) : null;
}

/** The same by the picture's own name. */
export function pixelPathsOfKey(key: string): Paths | null {
  if (!ART[key]) return null;
  const hit = cache.get(key);
  if (hit) return hit;
  const by = new Map<string, string>();
  ART[key].forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let n = 1;
      while (row[x + n] === ch) n++;
      if (ch !== "." && PAL[ch]) by.set(PAL[ch], `${by.get(PAL[ch]) ?? ""}M${x} ${y}h${n}v1h-${n}z`);
      x += n;
    }
  });
  const paths = [...by].map(([fill, d]) => ({ fill, d }));
  cache.set(key, paths);
  return paths;
}

const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** The icon as inline HTML: our pixel picture, or the emoji itself (never a box). */
export function iconHtml(emoji: string, cls = "dc-px"): string {
  const p = pixelPaths(emoji);
  if (!p) return `<span class="${cls} dc-px-emoji">${escHtml(emoji)}</span>`;
  return `<svg class="${cls}" data-icon="${OF[norm(emoji)]}" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">${p.map((x) => `<path fill="${x.fill}" d="${x.d}"/>`).join("")}</svg>`;
}

const DRAWN = new RegExp(`(${Object.keys(OF).join("|")})️?`, "gu");
/** Every drawn emoji in a piece of (already escaped) HTML text becomes its pixel picture. */
export const pixelize = (html: string) => html.replace(DRAWN, (m) => iconHtml(m));

/** The icon inside an SVG (the wheel): our picture as a nested svg at x, y (its centre) and size, or the emoji as text. */
export function iconSvgInto(parent: Element, emoji: string, cx: number, cy: number, size: number, attrs: Record<string, string> = {}) {
  const NS = "http://www.w3.org/2000/svg";
  const p = pixelPaths(emoji);
  if (!p) {
    const t = document.createElementNS(NS, "text");
    for (const [k, v] of Object.entries({
      x: cx.toFixed(1),
      y: (cy + size * 0.36).toFixed(1),
      "text-anchor": "middle",
      "font-size": (size * 0.9).toFixed(1),
      ...attrs,
    }))
      t.setAttribute(k, v);
    t.textContent = emoji;
    parent.appendChild(t);
    return t;
  }
  const s = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({
    x: (cx - size / 2).toFixed(1),
    y: (cy - size / 2).toFixed(1),
    width: size.toFixed(1),
    height: size.toFixed(1),
    viewBox: "0 0 12 12",
    "shape-rendering": "crispEdges",
    class: "dc-px-svg",
    ...attrs,
  }))
    s.setAttribute(k, v);
  for (const x of p) {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("fill", x.fill);
    path.setAttribute("d", x.d);
    s.appendChild(path);
  }
  parent.appendChild(s);
  return s;
}

/** The drawn picture's name for an emoji ("calendar", "work"), or null for one we haven't drawn. The iPhone widget names its icons by this. */
export const pixelKey = (emoji: string): string | null => OF[norm(emoji)] ?? null;

/** The emoji a drawn picture stands for (the engine's items carry emoji), by its name. */
export const emojiOfKey = (key: string): string | null => Object.keys(OF).find((e) => OF[e] === key) ?? null;

/** Every drawn picture's name (the widget's icon pictures are made from these). */
export const PIXEL_KEYS = Object.keys(ART);
