// Extracted verbatim from pages/perch.html (FlockAgents preview, same drawing code as the app).
"use strict";
var PerchBirds = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var birds_exports = {};
  __export(birds_exports, {
    KINDS: () => KINDS,
    SPECIES: () => SPECIES,
    SVG_H: () => SVG_H,
    SVG_W: () => SVG_W,
    birdSvg: () => birdSvg
  });
  const K = "#2a2433";
  const SPECIES = {
    chicken: {
      name: "Chicken",
      call: "BAWK!",
      eyes: [[5, 5], [9, 5]],
      beak: { x: 7, y: 7, w: 2, h: 2 },
      lid: "w",
      wing: "s",
      wingY: 11,
      legY: 18,
      pal: { k: K, w: "#fbf6ea", s: "#ddd3bf", r: "#e0473a", o: "#f29a2e" },
      grid: ["................", "....rr.rr.rr....", ".....rrrrrr.....", "....kkkkkkkk....", "...kwwwwwwwwk...", "...kwwwwwwwwk...", "...kwwwwwwwwk...", "...kwwwoowwwk...", "...kwwwoowwwk...", "..kkwwwrrwwwkk..", ".kwwwwwwwwwwwwk.", "kswwwwwwwwwwwwsk", "kswwwwwwwwwwwwsk", "kswwwwwwwwwwwwsk", "kswwwwwwwwwwwwsk", ".kswwwwwwwwwwsk.", "..kkwwwwwwwwkk..", "....kkkkkkkk....", "....oo....oo....", "...ooo....ooo..."]
    },
    duck: {
      name: "Duck",
      call: "QUACK!",
      eyes: [[5, 6], [9, 6]],
      beak: { x: 5, y: 8, w: 6, h: 2 },
      lid: "w",
      wing: "s",
      wingY: 12,
      legY: 18,
      pal: { k: K, w: "#fdfbf5", s: "#dcd6c8", o: "#f7a43a", d: "#dd8419" },
      grid: ["................", ".......kk.......", "......kwwk......", ".....kkwwkk.....", "....kwwwwwwk....", "...kwwwwwwwwk...", "...kwwwwwwwwk...", "...kwwwwwwwwk...", "...kwoooooowk...", "...kkddddddkk...", "..kkwwwwwwwwkk..", ".kswwwwwwwwwwsk.", "kswwwwwwwwwwwwsk", "kswwwwwwwwwwwwsk", "kswwwwwwwwwwwwsk", ".kswwwwwwwwwwsk.", "..kkwwwwwwwwkk..", "....kkkkkkkk....", "...ooo....ooo...", "..oooo....oooo.."]
    },
    owl: {
      name: "Owl",
      call: "HOO!",
      eyes: [[4, 6], [10, 6]],
      eyeArea: [-1, 0, 4, 3],
      beak: { x: 7, y: 7, w: 2, h: 2 },
      lid: "c",
      wing: "d",
      wingY: 12,
      legY: 18,
      pal: { k: K, b: "#8f6d4b", d: "#6b4f35", c: "#ecdcbc", y: "#f7c843", o: "#e2a23a" },
      grid: ["................", "................", ".kk..........kk.", ".kdk........kdk.", "kkddkkkkkkkkddkk", "kbcccccbbcccccbk", "kbcyyyybbyyyycbk", "kbcyyyyooyyyycbk", "kbcyyyyooyyyycbk", "kbcccccbbcccccbk", "kbbbccccccccbbbk", "kdbccdccccdccbdk", "kdbccccccccccbdk", "kdbcdccccccdcbdk", "kdbccccddccccbdk", ".kbbccccccccbbk.", "..kkbbbbbbbbkk..", "....kkkkkkkk....", "....oo....oo....", "...ooo....ooo..."]
    },
    pigeon: {
      name: "Pigeon",
      call: "COO!",
      eyes: [[5, 6], [9, 6]],
      eyeCol: "#f08a3c",
      pupil: true,
      beak: { x: 7, y: 8, w: 2, h: 2 },
      lid: "g",
      wing: "d",
      wingY: 13,
      legY: 18,
      pal: { k: K, g: "#9aa4b2", l: "#c9d0da", n: "#55b094", p: "#8d6bb5", d: "#6f7884", e: "#3b3f45", c: "#f6f3ec", f: "#e98a9c" },
      grid: ["................", "................", "................", ".....kkkkkk.....", "....kggggggk....", "...kggggggggk...", "...kggggggggk...", "...kggggggggk...", "...kgggccgggk...", "...kgggeegggk...", "...knnpnnpnnk...", "..kkpnnpnnpnkk..", ".kdlllllllllldk.", "kddllllllllllddk", "kddllllllllllddk", "kddllllllllllddk", ".kdlllllllllldk.", "..kkkkkkkkkkkk..", "....ff....ff....", "...fff....fff..."]
    },
    flamingo: {
      name: "Flamingo",
      call: "HONK!",
      eyes: [[5, 3], [9, 3]],
      beak: { x: 7, y: 5, w: 2, h: 3 },
      lid: "p",
      wing: "d",
      wingY: 13,
      legY: 17,
      pal: { k: K, p: "#f6a3c0", d: "#e57fa3", w: "#fde9ef", b: "#2b2622", q: "#e0759a" },
      grid: ["................", "......kkkk......", ".....kppppk.....", "....kppppppk....", "....kppppppk....", "....kppwwppk....", ".....kpwwpk.....", "......kbbk......", "......kppk......", "......kppk......", "....kkkppkkk....", "..kkppppppppkk..", ".kppppppppppppk.", "kdppppppppppppdk", "kdppppppppppppdk", ".kdppppppppppdk.", "..kkkkkkkkkkkk..", ".....q....q.....", ".....q....q.....", "....qq....qq...."]
    },
    penguin: {
      name: "Penguin",
      call: "SQUAWK!",
      eyes: [[5, 7], [9, 7]],
      beak: { x: 7, y: 9, w: 2, h: 2 },
      lid: "w",
      wing: "n",
      wingY: 12,
      legY: 18,
      pal: { n: "#2c3346", w: "#fbfaf6", o: "#f29a2e" },
      grid: ["................", "................", "................", "................", ".....nnnnnn.....", "....nnnnnnnn....", "...nnwwwwwwnn...", "...nwwwwwwwwn...", "...nwwwwwwwwn...", "...nwwwoowwwn...", "..nnwwwoowwwnn..", ".nnwwwwwwwwwwnn.", "nnnwwwwwwwwwwnnn", "nnnwwwwwwwwwwnnn", "nnnwwwwwwwwwwnnn", "nnnwwwwwwwwwwnnn", ".nnwwwwwwwwwwnn.", "..nnnwwwwwwnnn..", "....oo....oo....", "...ooo....ooo..."]
    },
    parrot: {
      name: "Parrot",
      call: "HELLO!",
      eyes: [[5, 6], [9, 6]],
      beak: { x: 7, y: 8, w: 2, h: 2 },
      lid: "y",
      wing: "b",
      wingY: 12,
      legY: 18,
      pal: { k: K, g: "#4fb85f", y: "#f9de5b", r: "#e0473a", b: "#3d7fd9", e: "#4a4f58" },
      grid: ["................", "................", "................", ".....kkkkkk.....", "....krrrrrrk....", "...kyyyggyyyk...", "...kyyyggyyyk...", "...kyyyggyyyk...", "...kgggeegggk...", "...kgggeegggk...", "..kkggggggggkk..", ".kggggggggggggk.", "kbbggggggggggbbk", "kbbggggggggggbbk", "kbbggggggggggbbk", ".kbggggggggggbk.", "..kkggggggggkk..", "....kkkkkkkk....", "....ee....ee....", "...eee....eee..."]
    },
    robin: {
      name: "Robin",
      call: "TWEET!",
      eyes: [[5, 7], [9, 7]],
      beak: { x: 7, y: 9, w: 2, h: 2 },
      lid: "o",
      wing: "b",
      wingY: 12,
      legY: 18,
      pal: { k: K, b: "#7d6247", o: "#ef7a3c", w: "#f6efe2", e: "#3b3f45" },
      grid: ["................", "................", "................", "................", ".....kkkkkk.....", "....kbbbbbbk....", "...kbbbbbbbbk...", "...kboooooobk...", "...kboooooobk...", "...kbooeeoobk...", "..kkbooeeoobkk..", ".kbboooooooobbk.", "kbbboooooooobbbk", "kbbbwoooooowbbbk", "kbbbwwwwwwwwbbbk", ".kbbwwwwwwwwbbk.", "..kkwwwwwwwwkk..", "....kkkkkkkk....", "....ee....ee....", "...eee....eee..."]
    },
    canary: {
      name: "Canary",
      call: "CHEEP!",
      eyes: [[5, 7], [9, 7]],
      beak: { x: 7, y: 9, w: 2, h: 2 },
      lid: "y",
      wing: "d",
      wingY: 12,
      legY: 18,
      pal: { k: K, y: "#ffd93b", d: "#e9b21e", l: "#fff0a8", o: "#f28a2e", e: "#c97b4a" },
      grid: ["................", "................", "................", ".......yy.......", ".....kkyykk.....", "....kyyyyyyk....", "...kyyyyyyyyk...", "...kyyyyyyyyk...", "...kyyyyyyyyk...", "...kyyyooyyyk...", "..kkyyyooyyykk..", ".kdyyyyyyyyyydk.", "kddyyyyyyyyyyddk", "kddyylllllllyddk", "kddyylllllllyddk", ".kdyylllllllydk.", "..kkyyyyyyyykk..", "....kkkkkkkk....", "....ee....ee....", "...eee....eee..."]
    },
    crow: {
      name: "Crow",
      call: "CAW!",
      eyes: [[5, 6], [9, 6]],
      eyeCol: "#f2f2f2",
      pupil: true,
      beak: { x: 7, y: 8, w: 2, h: 3 },
      lid: "n",
      wing: "d",
      wingY: 12,
      legY: 18,
      pal: { k: K, n: "#3b4160", d: "#2a2f47", p: "#5b5f8a", g: "#8a8f9c", e: "#55596a" },
      grid: ["................", "................", "................", ".....kkkkkk.....", "....knnnnnnk....", "...knnnnnnnnk...", "...knnnnnnnnk...", "...knnnnnnnnk...", "...knnnggnnnk...", "...knnnggnnnk...", "..kknnnggnnnkk..", ".kdnnnnnnnnnndk.", "kddnnpnnnnpnnddk", "kddnnnnnnnnnnddk", "kddnnnpnnpnnnddk", ".kdnnnnnnnnnndk.", "..kknnnnnnnnkk..", "....kkkkkkkk....", "....ee....ee....", "...eee....eee..."]
    },
    bluejay: {
      name: "Blue jay",
      call: "JAY!",
      eyes: [[5, 6], [9, 6]],
      beak: { x: 7, y: 8, w: 2, h: 2 },
      lid: "w",
      wing: "d",
      wingY: 12,
      legY: 18,
      pal: { k: K, b: "#4a86d8", d: "#2f5fae", w: "#f4f6fa", n: "#1f2638", g: "#5a6070", e: "#55596a" },
      grid: ["................", ".......kk.......", "......kbbk......", ".....kkbbkk.....", "....kbbbbbbk....", "...kbbbbbbbbk...", "...kbwwbbwwbk...", "...kwwwwwwwwk...", "...kwwwggwwwk...", "...knwwggwwnk...", "..kknnnnnnnnkk..", ".kdbwwwwwwwwbdk.", "kddbwwwwwwwwbddk", "kdwbwwwwwwwwbwdk", "kddbwwwwwwwwbddk", ".kdbwwwwwwwwbdk.", "..kkwwwwwwwwkk..", "....kkkkkkkk....", "....ee....ee....", "...eee....eee..."]
    },
    cardinal: {
      name: "Cardinal",
      call: "CHIP!",
      eyes: [[5, 6], [9, 6]],
      beak: { x: 7, y: 8, w: 2, h: 2 },
      lid: "r",
      wing: "d",
      wingY: 12,
      legY: 18,
      pal: { k: K, r: "#d8322f", d: "#a82421", m: "#2a1a1e", o: "#f08a2a", e: "#8a5a4a" },
      grid: ["................", ".......kk.......", "......krrk......", ".....kkrrkk.....", "....krrrrrrk....", "...krrrrrrrrk...", "...krrrrrrrrk...", "...krrmmmmrrk...", "...krmmoommrk...", "...krrmoomrrk...", "..kkrrrrrrrrkk..", ".kdrrrrrrrrrrdk.", "kddrrrrrrrrrrddk", "kddrrrrrrrrrrddk", "kddrrrrrrrrrrddk", ".kdrrrrrrrrrrdk.", "..kkrrrrrrrrkk..", "....kkkkkkkk....", "....ee....ee....", "...eee....eee..."]
    },
    toucan: {
      name: "Toucan",
      call: "CROAK!",
      eyes: [[5, 6], [9, 6]],
      beak: { x: 5, y: 8, w: 6, h: 3 },
      lid: "w",
      wing: "n",
      wingY: 12,
      legY: 18,
      pal: { n: "#23252e", w: "#fbf7ea", o: "#f59a23", y: "#ffd23f", r: "#e0473a", b: "#4aa3df" },
      grid: ["................", "................", "................", ".....nnnnnn.....", "....nnnnnnnn....", "...nnnnnnnnnn...", "...nwwwwwwwwn...", "...nwwwwwwwwn...", "...nwyyyyyywn...", "...nwoooooown...", "..nnwwoooorwnn..", ".nnnwwwoowwwnnn.", "nnnnnwwwwwwnnnnn", "nnnnnnnnnnnnnnnn", "nnnnnnnnnnnnnnnn", ".nnnnnnnnnnnnnn.", "..nnnnnnnnnnnn..", "....nnnnnnnn....", "....bb....bb....", "...bbb....bbb..."]
    },
    peacock: {
      name: "Peacock",
      call: "AAH-OW!",
      eyes: [[5, 5], [9, 5]],
      beak: { x: 7, y: 7, w: 2, h: 2 },
      lid: "t",
      wing: "g",
      wingY: 11,
      legY: 18,
      pal: { k: K, t: "#1e9aae", d: "#147486", g: "#3fbf6f", y: "#f6d743", b: "#2f55c9", o: "#e9b23a", e: "#6b7280" },
      grid: [".....y.yy.y.....", ".....t.tt.t.....", ".....kkkkkk.....", "....kttttttk....", "...kttttttttk...", "...kttttttttk...", "...kttttttttk...", "...ktttootttk...", "...ktttootttk...", "..kkttttttttkk..", ".kgttttttttttgk.", "kggttttttttttggk", "kgbttttttttttbgk", "kggttttttttttggk", "kgyttttttttttygk", ".kgttttttttttgk.", "..kkttttttttkk..", "....kkkkkkkk....", "....ee....ee....", "...eee....eee..."]
    },
    kiwi: {
      name: "Kiwi",
      call: "KEE-WEE!",
      eyes: [[5, 7], [9, 7]],
      beak: { x: 7, y: 9, w: 2, h: 6 },
      lid: "b",
      wing: "d",
      wingY: 12,
      legY: 18,
      pal: { k: K, b: "#8a6a4a", d: "#6e5238", l: "#a8875f", o: "#e8d2a6", e: "#9a7b5a" },
      grid: ["................", "................", "................", "................", ".....kkkkkk.....", "...kkbbbbbbkk...", "..kbbbbbbbbbbk..", ".kbbbbbbbbbbbbk.", ".kbblbbbbbblbbk.", "kbbbbbboobbbbbbk", "kbblbbboobbblbbk", "kbbbbbboobbbbbbk", "kdbbbbboobbbbbdk", "kdblbbboobbblbdk", ".kbbbbboobbbbbk.", ".kbbbbbbbbbbbbk.", "..kkbbbbbbbbkk..", "....kkkkkkkk....", "....ee....ee....", "...eee....eee..."]
    },
    turkey: {
      name: "Turkey",
      call: "GOBBLE!",
      eyes: [[5, 6], [9, 6]],
      beak: { x: 7, y: 8, w: 2, h: 2 },
      lid: "h",
      wing: "d",
      wingY: 12,
      legY: 18,
      pal: { k: K, b: "#7a5236", d: "#5c3c26", f: "#c9773a", y: "#f1c14e", r: "#d8362f", o: "#f2b233", h: "#c9a79c", e: "#b98a4e" },
      grid: ["..yy.yy..yy.yy..", ".yffyffyyffyffy.", "yffffffffffffffy", "yffffkkkkkkffffy", "yfffkhhhhhhkfffy", "yffkhhhhhhhhkffy", "yffkhhhhhhhhkffy", "yffkhhhhhhhhkffy", ".yfkhhhoohhhkfy.", ".yfkhhhoorhhkfy.", "..kkbbbbbrbbkk..", ".kdbbbbbbbbbbdk.", "kddbbbbbbbbbbddk", "kddbbbbbbbbbbddk", "kddbbbbbbbbbbddk", ".kdbbbbbbbbbbdk.", "..kkbbbbbbbbkk..", "....kkkkkkkk....", "....ee....ee....", "...eee....eee..."]
    },
    hen: {
      name: "Hen",
      call: "CLUCK!",
      eyes: [[5, 5], [9, 5]],
      beak: { x: 7, y: 7, w: 2, h: 2 },
      lid: "b",
      wing: "s",
      wingY: 11,
      legY: 18,
      pal: { k: K, b: "#c58a52", s: "#a36d3c", l: "#e0b07a", r: "#e0473a", o: "#f29a2e" },
      grid: ["................", ".....rr..rr.....", "......rrrr......", "....kkkkkkkk....", "...kbbbbbbbbk...", "...kbbbbbbbbk...", "...kbbbbbbbbk...", "...kbbboobbbk...", "...kbbboobbbk...", "..kkbbbrrbbbkk..", ".kbblbbbbbblbbk.", "ksbbbblbblbbbbsk", "ksblbbbbbbbblbsk", "ksbbbblbblbbbbsk", "ksbbbbbbbbbbbbsk", ".ksbbbbbbbbbbsk.", "..kkbbbbbbbbkk..", "....kkkkkkkk....", "....oo....oo....", "...ooo....ooo..."]
    },
    rooster: {
      name: "Rooster",
      call: "COCK-A-DOODLE-DOO!",
      eyes: [[5, 5], [9, 5]],
      beak: { x: 7, y: 7, w: 2, h: 2 },
      lid: "g",
      wing: "d",
      wingY: 11,
      legY: 18,
      pal: { k: K, r: "#e0473a", g: "#e8b04a", b: "#b5522c", d: "#8a3a20", t: "#1f6b5a", o: "#f29a2e" },
      grid: ["....rr.rr.rr....", "....rrrrrrrr....", ".....rrrrrr.....", "....kkkkkkkk....", "...kggggggggk...", "...kggggggggk...", "...kggggggggk...", "...kgggoogggk...", "...kggroorggk...", ".tkkggrrrrggkkt.", "ttkbbbbbbbbbbktt", "tkdbbbbbbbbbbdkt", "tkdbbbbbbbbbbdkt", ".kdbbbbbbbbbbdk.", ".kdbbbbbbbbbbdk.", "..kdbbbbbbbbdk..", "...kkbbbbbbkk...", "....kkkkkkkk....", "....oo....oo....", "...ooo....ooo..."]
    },
    goose: {
      name: "Goose",
      call: "HONK HONK!",
      eyes: [[5, 3], [9, 3]],
      beak: { x: 7, y: 5, w: 2, h: 2 },
      lid: "w",
      wing: "s",
      wingY: 13,
      legY: 17,
      pal: { k: K, w: "#f7f5ee", s: "#cfc9bb", o: "#f08a2a", e: "#f08a2a" },
      grid: ["................", "......kkkk......", ".....kwwwwk.....", "....kwwwwwwk....", "....kwwwwwwk....", "....kwwoowwk....", ".....kwoowk.....", "......kwwk......", "......kwwk......", "......kwwk......", "....kkkwwkkk....", "..kkwwwwwwwwkk..", ".kwwwwwwwwwwwwk.", "kswwwwwwwwwwwwsk", "kswwwwwwwwwwwwsk", ".kswwwwwwwwwwsk.", "..kkkkkkkkkkkk..", ".....e....e.....", ".....e....e.....", "....ee....ee...."]
    }
  };
  const FARM = ["chicken", "duck", "hen", "rooster", "goose", "turkey"];
  // The Phoenix: the rarest bird. It hatches from your 100th finished task.
  SPECIES.phoenix = {
    name: "Phoenix",
    call: "KRAAAW!",
    rare: true,
    eyes: [[5, 5], [9, 5]],
    beak: { x: 7, y: 7, w: 2, h: 2 },
    lid: "f",
    wing: "r",
    wingY: 11,
    legY: 18,
    eyeCol: "#2a1424",
    pal: { k: "#2a1424", f: "#ffc93c", h: "#fff3b0", o: "#ff9a2e", r: "#ff5236", m: "#c2337a", c: "#b8761a" },
    grid: [".r...o.oo.o...r.", "..r.oo.rr.oo.r..", ".....kkkkkk.....", "....kffffffk....", "...kfhffffffk...", "...kffffffffk...", "...kffffffffk...", "...kfffccfffk...", "...kfffccfffk...", "..kkoffffffokk..", ".krooffffffoork.", "krrooffffffoorrk", "krmooffhhffoomrk", "krrooffffffoorrk", "kmrooffffffoormk", ".kmrooffffoormk.", "..kkmrrffrrmkk..", "....kkkkkkkk....", "....cc....cc....", "...ccc....ccc..."]
  };
  const KINDS = [...FARM, ...Object.keys(SPECIES).filter((k) => !FARM.includes(k))];
  const SVG_W = 68;
  const SVG_H = 30;
  const OX = 5;
  const OY = 8;
  const EYE = "#1d1b22";
  const GREY = "#7d8797";
  const r = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  const fade = (values, dur) => `<animate attributeName="opacity" values="${values}" dur="${dur}" repeatCount="indefinite" calcMode="discrete"/>`;
  const move = (values, dur) => `<animateTransform attributeName="transform" type="translate" values="${values}" dur="${dur}" repeatCount="indefinite" calcMode="discrete"/>`;
  const glyph = (rows, x, y, c) => rows.map((row, j) => [...row].map((ch, i) => ch === "#" ? r(x + i, y + j, 1, 1, c) : "").join("")).join("");
  // Each sprite is drawn at twice its grid: Scale2x rounds the stair-step edges, then a light rim on top edges and a
  // soft shade on bottom edges give the feathers more detail. Faces and moods still use the 16 x 20 grid.
  const tone = (hex, amt) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt)));
    return "#" + ch.map(v => v.toString(16).padStart(2, "0")).join("");
  };
  const fine = new Map();
  function fineGrid(S) {
    if (fine.has(S)) return fine.get(S);
    const at = (x, y) => (S.grid[y] ?? "")[x] ?? ".";
    const out = [];
    for (let y = 0; y < 20; y++) {
      const top = [], bottom = [];
      for (let x = 0; x < 16; x++) {
        const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
        top.push(C === A && C !== D && A !== B ? A : P, A === B && A !== C && B !== D ? B : P);
        bottom.push(D === C && D !== B && C !== A ? C : P, B === D && B !== A && D !== C ? D : P);
      }
      out.push(top, bottom);
    }
    // Colors: outline stays; a fill pixel just under the outline is lit, one just above it is shaded.
    const colors = out.map((row, y) => row.map((ch, x) => {
      if (ch === ".") return null;
      const base = S.pal[ch] ?? EYE;
      if (ch === "k") return base;
      const up = (out[y - 1] ?? [])[x], down = (out[y + 1] ?? [])[x];
      if (up === "k" || up === "." || up === undefined) return tone(base, 0.28);
      if (down === "k" || down === "." || down === undefined) return tone(base, -0.14);
      return base;
    }));
    fine.set(S, colors);
    return colors;
  }
  function cells(S, from, to, keep) {
    const g = fineGrid(S);
    let out = "";
    for (let y = from * 2; y < to * 2; y++) {
      const row = g[y];
      let x = 0;
      while (x < 32) {
        const c = row[x];
        if (!c || !keep(x >> 1, y >> 1)) { x++; continue; }
        let w = 1;
        while (x + w < 32 && row[x + w] === c && keep((x + w) >> 1, y >> 1)) w++;
        out += r(x / 2, y / 2, w / 2, 0.5, c);
        x += w;
      }
    }
    return out;
  }
  function eyes(S, look, hi) {
    return S.eyes.map(([ex = 0, ey = 0], i) => {
      const [ax = 0, ay = 0, aw = 2, ah = 2] = S.eyeArea ?? [0, 0, 2, 2];
      if (look === "open") {
        const dot = S.pupil ? r(ex + (i === 0 ? 1 : 0), ey + 1, 1, 1, EYE) : r(ex + (hi === 1 ? 1 : 0), ey + (hi === 2 ? 1 : 0), 1, 1, "#ffffff");
        return r(ex, ey, 2, 2, S.eyeCol ?? EYE) + dot;
      }
      return r(ex + ax, ey + ay, aw, ah, S.pal[S.lid] ?? "#ffffff") + r(ex + ax, look === "happy" ? ey : ey + 1, aw, 1, EYE);
    }).join("");
  }
  const EGG = [".kkk.", "kwwwk", "kwwwk", "kwwsk", "kwssk", ".kkk."];
  const EGG_PAL = { k: K, w: "#fbf1dc", s: "#e2d3b1" };
  const sprite = (rows, pal, x, y) => rows.map((row, j) => [...row].map((ch, i) => ch === "." ? "" : r(x + i, y + j, 1, 1, pal[ch] ?? EYE)).join("")).join("");
  // Eggs at twice the grid too: a lit cap, a shaded side.
  const EGG2 = ["...kkkk...", "..kwhwwk..", ".kwhhwwwk.", ".kwhwwwwk.", "kwwwwwwwwk", "kwwwwwwwsk", "kwwwwwwwsk", "kwwwwwwssk", "kwwwwwsssk", ".kwwwssssk", "..kkkkkkk."];
  const EGG2_PAL = { k: K, w: "#fbf1dc", h: "#ffffff", s: "#e2d3b1" };
  const fineEgg = (x, y) => EGG2.map((row, j) => [...row].map((ch, i) => ch === "." ? "" : r(x + i / 2, y + j / 2, 0.5, 0.5, EGG2_PAL[ch])).join("")).join("");
  function birdSvg(kind, mood, eggs, helpers = 0, bare = false) {
    const S = SPECIES[kind] ?? SPECIES.chicken;
    const happy = mood === "egg" || mood === "done" || mood === "onit" || mood === "hum" || mood === "stretch";
    const sleepy = mood === "asleep" || mood === "wait";
    const hi = mood === "working" || mood === "peck" ? 2 : mood === "thinking" ? 1 : 0;
    const tuck = mood === "wait";
    const tap = mood === "waiting" || mood === "pace";
    let legs = cells(S, S.legY, 20, (x) => !(tuck || tap) || x < 8);
    if (tuck) legs += r(9, S.legY - 1, 2, 1, S.pal[(S.grid[19] ?? "").replace(/\./g, "")[0] ?? "k"] ?? EYE);
    if (tap) legs += `<g>${cells(S, S.legY, 20, (x) => x >= 8)}${move("0 0;0 -1;0 0;0 0", mood === "pace" ? "0.4s" : "0.8s")}</g>`;
    let body = cells(S, 0, S.legY, () => true);
    if (happy) body += eyes(S, "happy", hi);
    else if (sleepy) body += eyes(S, "closed", hi) + (mood === "wait" ? `<g opacity="0">${eyes(S, "open", 0)}${fade("0;0;0;0;0;0;1;0", "4s")}</g>` : "");
    else body += eyes(S, "open", hi) + `<g opacity="0">${eyes(S, "closed", hi)}${fade("0;0;0;0;0;0;0;0;0;0;0;1", "3.6s")}</g>`;
    if (mood === "egg" || mood === "done" || mood === "failed") body += S.eyes.map(([ex = 0, ey = 0], i) => r(ex + (i === 0 ? 0 : 1), ey + 2 + (S.eyeArea ? 1 : 0), 1, 1, "#ff8f8f")).join("");
    if (mood === "needs" || mood === "done") {
      const b = S.beak;
      const last = b.y + b.h - 1;
      const lower = S.pal[(S.grid[last] ?? "")[b.x] ?? "k"] ?? EYE;
      body += `<g>${r(b.x, last, b.w, 1, "#6b1f2a")}${r(b.x, last + 1, b.w, 1, lower)}${fade("1;1;0;0", "0.6s")}</g>`;
    }
    if (mood === "needs" || mood === "onit") {
      const c = S.pal[S.wing] ?? GREY;
      const wy = S.wingY;
      const wing = (pts, tips) => pts.map(([x = 0, y = 0]) => r(x, wy + y, 1, 1, c) + r(15 - x, wy + y, 1, 1, c)).join("") + tips.map(([x = 0, y = 0]) => r(x, wy + y, 1, 1, K) + r(15 - x, wy + y, 1, 1, K)).join("");
      body += `<g>${wing([[-1, 0], [-2, -1], [-2, 0], [-3, -2], [-3, -1]], [[-4, -2], [-3, -3]])}${fade("1;0", "0.3s")}</g>`;
      body += `<g opacity="0">${wing([[-1, 0], [-2, 0], [-3, 1], [-2, 1]], [[-4, 1]])}${fade("0;1", "0.3s")}</g>`;
    }
    if (mood === "stretch") {
      const c = S.pal[S.wing] ?? GREY;
      const wy = S.wingY;
      const out = [[-1, 0], [-2, -1], [-2, 0], [-3, -1], [-3, -2]].map(([x = 0, y = 0]) => r(x, wy + y, 1, 1, c) + r(15 - x, wy + y, 1, 1, c)).join("") + r(-4, wy - 2, 1, 1, K) + r(19, wy - 2, 1, 1, K);
      body += `<g opacity="0">${out}${fade("0;1;1;0", "2s")}</g>`;
    }
    const bob = mood === "peck" ? move("0 0;0 2;0 0;0 2;0 0;0 0;0 0;0 0", "1.6s") : mood === "pace" ? move("0 0;0 1", "0.4s") : mood === "catch" ? move("0 0;0 0;0 0;0 0;0 0;0 0;0 1;0 0", "1.4s") : mood === "working" ? move("0 0;0 1;0 0;0 0", "0.6s") : mood === "thinking" ? move("0 0;0 0;0 1;0 1", "1.6s") : mood === "asleep" ? move("0 0;0 1", "2.4s") : mood === "egg" ? move("0 1;0 0;0 0;0 0;0 0;0 0", "1.8s") : "";
    const walk = eggs > 0 ? "0 0;1 0;2 0;3 0;4 0;3 0;2 0;1 0" : "0 0;3 0;6 0;9 0;12 0;15 0;18 0;21 0;24 0;27 0;24 0;21 0;18 0;15 0;12 0;9 0;6 0;3 0";
    const hop = mood === "pace" ? move(walk, eggs > 0 ? "2.4s" : "5.4s") : mood === "stretch" ? move("0 0;0 -1;0 -1;0 0", "2s") : mood === "hum" ? move("0 0;1 0;0 0;-1 0", "1.2s") : mood === "needs" ? move("0 0;0 -1", "0.3s") : mood === "onit" ? move("0 0;0 -2;0 0;0 0", "0.5s") : mood === "done" ? move("0 0;0 -1;0 0;0 0", "0.6s") : mood === "failed" ? move("0 0;-1 0;0 0;1 0", "0.4s") : mood === "wait" ? move("0 0;0 0;1 0;1 0", "2.4s") : "";
    let fx = "";
    if (mood === "working") {
      fx += r(OX + 2, 21, 12, 6, "#8b93a1") + r(OX + 3, 22, 10, 4, "#d5dae2") + r(OX + 7, 23, 2, 2, "#f2b630") + `<g>${r(OX + 7, 23, 2, 2, "#ffffff")}${fade("0;1", "0.9s")}</g>` + r(OX + 1, 27, 14, 1, "#6d7584");
      fx += `<g>${r(OX, 20, 1, 1, "#f2b630")}${fade("1;0", "0.5s")}</g><g opacity="0">${r(OX + 15, 20, 1, 1, "#f2b630")}${fade("0;1", "0.5s")}</g>`;
    }
    if (mood === "thinking") fx += [0, 1, 2].map((i) => `<g opacity="0">${r(18 + i * 3, 5 - i, 2, 2, GREY)}${fade(["0;1;1;1", "0;0;1;1", "0;0;0;1"][i] ?? "0;1", "1.6s")}</g>`).join("");
    if (mood === "needs") fx += `<g>${r(22, 0, 2, 5, "#e8922a")}${r(22, 6, 2, 2, "#e8922a")}${fade("1;1;1;0", "0.8s")}</g>`;
    if (mood === "wait") fx += `<g>${r(OX + 13, OY + 3, 1, 2, "#4f9fe0")}${move("0 0;0 1;0 2;0 3;0 4;0 5", "1.5s")}</g>`;
    if (mood === "asleep") fx += `<g>${glyph(["###", ".#.", "###"], 19, 4, GREY)}${move("0 0;1 -1;2 -2;2 -2", "2.4s")}${fade("1;1;1;0", "2.4s")}</g>`;
    if (mood === "done") fx += `<g>${glyph(["..#", "..#", "###", "###"], 21, 4, "#e8922a")}${move("0 0;0 -1;0 -2;0 -3", "1.2s")}${fade("1;1;1;0", "1.2s")}</g>`;
    if (mood === "hum") {
      fx += `<g>${glyph(["..#", "..#", "###", "###"], 21, 5, "#e8922a")}${move("0 0;0 -1;0 -2;0 -3", "1.2s")}${fade("1;1;1;0", "1.2s")}</g>`;
      fx += `<g opacity="0">${glyph([".##", ".#.", "##.", "##."], 1, 6, "#d96a8c")}${move("0 0;0 -1;0 -2;0 -3", "1.2s")}${fade("0;0;1;1", "1.2s")}</g>`;
    }
    if (mood === "peck") fx += `<g>${r(OX + 4, 27, 1, 1, "#b98a4e")}${r(OX + 10, 27, 1, 1, "#b98a4e")}${fade("1;1;1;0", "1.6s")}</g>` + r(OX + 7, 27, 1, 1, "#b98a4e");
    if (mood === "catch") fx += `<g>${r(OX + 7, OY - 2, 2, 2, "#e8922a")}${move("0 0;0 -2;0 -4;0 -5;0 -4;0 -2;0 0;0 0", "1.4s")}</g>`;
    if (mood === "failed") fx += glyph(["..#..", ".###.", "#####"], 0, 25, "#6b4a2b") + r(2, 26, 1, 1, "#8d6a45");
    const kids = Math.min(Math.max(helpers, 0), 2);
    for (let i = 0; i < kids; i++) {
      const small = cells(S, 0, 20, () => true) + eyes(S, "open", 0);
      fx += `<g>${move(i === 0 ? "0 0;0 -1;0 0;0 0" : "0 0;0 0;0 -1;0 0", "0.8s")}<g transform="translate(${23 + i * 9} 18) scale(0.5)">${small}</g></g>`;
    }
    const n = Math.min(Math.max(eggs, 0), 4);
    const eggX = kids > 0 ? 24 + kids * 9 : 27;
    for (let i = 0; i < n; i++) {
      const x = eggX + i * 6;
      const whole = fineEgg(x, 22);
      if (mood === "done") fx += `<g>${whole}${move(i % 2 === 0 ? "0 0;0 -1;0 0;0 0" : "0 0;0 0;0 -1;0 0", "0.6s")}</g>`;
      else if (mood === "egg" && i === n - 1) fx += `<g>${whole}${move("0 -2;0 0;0 0;0 0;0 0;0 0", "1.8s")}</g>`;
      else fx += whole;
    }
    if (S.rare) {
      // Sparkles twinkle round it, and its crest flickers like a flame.
      const spark = (x, y, dur, at) => `<g opacity="0">${r(x, y - 0.5, 0.5, 1.5, "#fff3b0")}${r(x - 0.5, y, 1.5, 0.5, "#fff3b0")}${r(x, y, 0.5, 0.5, "#ffffff")}<animate attributeName="opacity" values="${at}" dur="${dur}" repeatCount="indefinite" calcMode="discrete"/></g>`;
      fx += spark(4.5, 10, "1.6s", "0;1;1;0;0;0;0;0") + spark(21.5, 12.5, "1.9s", "0;0;0;1;1;0;0;0") + spark(5, 23, "2.2s", "0;0;0;0;0;1;1;0") + spark(21.5, 24.5, "1.7s", "1;0;0;0;0;0;1;0") + spark(13, 4.5, "2.4s", "0;0;1;0;0;0;0;1");
      body += `<g>${r(6, 0, 1, 1, "#fff3b0")}${r(9, 1, 1, 1, "#fff3b0")}${fade("1;0;1;1;0;1", "0.9s")}</g>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SVG_W} ${SVG_H}" shape-rendering="crispEdges">` + (bare ? "" : `<rect width="${SVG_W}" height="${SVG_H}" rx="3" fill="#cfe6f5"/>${r(0, 28, SVG_W, 1, "#6b4f33")}`) + `<g>${hop}<g transform="translate(${OX} ${OY})">${legs}<g>${bob}${body}</g></g></g>${fx}</svg>`;
  }
  return __toCommonJS(birds_exports);
})();
const SPECIES = {"chicken": {"eyes": [[5, 5], [9, 5]], "lid": "#fbf6ea", "beak": {"x": 7, "y": 7, "w": 2, "h": 2}}, "duck": {"eyes": [[5, 6], [9, 6]], "lid": "#fdfbf5", "beak": {"x": 5, "y": 8, "w": 6, "h": 2}}, "hen": {"eyes": [[5, 5], [9, 5]], "lid": "#c58a52", "beak": {"x": 7, "y": 7, "w": 2, "h": 2}}, "rooster": {"eyes": [[5, 5], [9, 5]], "lid": "#e8b04a", "beak": {"x": 7, "y": 7, "w": 2, "h": 2}}, "goose": {"eyes": [[5, 3], [9, 3]], "lid": "#f7f5ee", "beak": {"x": 7, "y": 5, "w": 2, "h": 2}}, "turkey": {"eyes": [[5, 6], [9, 6]], "lid": "#c9a79c", "beak": {"x": 7, "y": 8, "w": 2, "h": 2}}, "owl": {"eyes": [[4, 6], [10, 6]], "lid": "#ecdcbc", "beak": {"x": 7, "y": 7, "w": 2, "h": 2}}, "pigeon": {"eyes": [[5, 6], [9, 6]], "lid": "#9aa4b2", "beak": {"x": 7, "y": 8, "w": 2, "h": 2}}, "flamingo": {"eyes": [[5, 3], [9, 3]], "lid": "#f6a3c0", "beak": {"x": 7, "y": 5, "w": 2, "h": 3}}, "penguin": {"eyes": [[5, 7], [9, 7]], "lid": "#fbfaf6", "beak": {"x": 7, "y": 9, "w": 2, "h": 2}}, "parrot": {"eyes": [[5, 6], [9, 6]], "lid": "#f9de5b", "beak": {"x": 7, "y": 8, "w": 2, "h": 2}}, "robin": {"eyes": [[5, 7], [9, 7]], "lid": "#ef7a3c", "beak": {"x": 7, "y": 9, "w": 2, "h": 2}}, "canary": {"eyes": [[5, 7], [9, 7]], "lid": "#ffd93b", "beak": {"x": 7, "y": 9, "w": 2, "h": 2}}, "crow": {"eyes": [[5, 6], [9, 6]], "lid": "#3b4160", "beak": {"x": 7, "y": 8, "w": 2, "h": 3}}, "bluejay": {"eyes": [[5, 6], [9, 6]], "lid": "#f4f6fa", "beak": {"x": 7, "y": 8, "w": 2, "h": 2}}, "cardinal": {"eyes": [[5, 6], [9, 6]], "lid": "#d8322f", "beak": {"x": 7, "y": 8, "w": 2, "h": 2}}, "toucan": {"eyes": [[5, 6], [9, 6]], "lid": "#fbf7ea", "beak": {"x": 5, "y": 8, "w": 6, "h": 3}}, "peacock": {"eyes": [[5, 5], [9, 5]], "lid": "#1e9aae", "beak": {"x": 7, "y": 7, "w": 2, "h": 2}}, "kiwi": {"eyes": [[5, 7], [9, 7]], "lid": "#8a6a4a", "beak": {"x": 7, "y": 9, "w": 2, "h": 6}}, "phoenix": {"eyes": [[5, 5], [9, 5]], "lid": "#ffc93c", "beak": {"x": 7, "y": 7, "w": 2, "h": 2}}};
// The five homes, version 2, each with its own signboard. Drawn on the same grid as the app: 24 squares wide,
// 39 tall, half squares allowed. `px(x, y, colour, w, h)` paints in squares.
const INK = '#2a2433';
const FONT = {
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'], Y: ['#.#', '#.#', '.#.', '.#.', '.#.'], F: ['###', '#..', '##.', '#..', '#..'],
  L: ['#..', '#..', '#..', '#..', '###'], O: ['###', '#.#', '#.#', '#.#', '###'], C: ['###', '#..', '#..', '#..', '###'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'], ' ': ['..', '..', '..', '..', '..'],
};
function letters(px, text, x, y, w, color, dot = 0.5) {
  const wide = [...text].reduce((s, ch) => s + (FONT[ch] || FONT[' '])[0].length + 1, -1) * dot;
  let tx = x + (w - wide) / 2;
  for (const ch of text) { const gl = FONT[ch] || FONT[' ']; gl.forEach((row, gy) => [...row].forEach((on, gx) => { if (on === '#') px(tx + gx * dot, y + gy * dot, color, dot, dot); })); tx += (gl[0].length + 1) * dot; }
}
const disc = (px, cx, cy, r, fill, ring) => {
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) { const d = Math.hypot(x + 0.5, y + 0.5); if (d <= r) px(cx + x, cy + y, fill); else if (d <= r + 1) px(cx + x, cy + y, ring); }
};

const HOMES = {
  // ---- Honey wood: a cosy cabin. Shingled roof, a chimney that smokes, a honeycomb window, a lantern by the door.
  honey: {
    name: 'Honey', note: 'A cosy honey-wood cabin. Its lantern glows and the chimney smokes while chats work.',
    draw(px, s) {
      const { t, working, eggs } = s;
      // Chimney and smoke.
      px(16, 1, INK, 5, 8); px(17, 2, '#8a4b3a', 3, 7); px(17, 2, '#a65d48', 1, 7); px(15.5, 0.5, INK, 6, 2); px(16, 1, '#6d3a2d', 5, 1);
      if (working) for (let k = 0; k < 3; k++) { const p = ((t / 900 + k / 3) % 1); px(18 + Math.sin(p * 6 + k) * 1.2, -1 - p * 7, `rgba(235,235,245,${(1 - p) * 0.8})`, 2 - p, 2 - p); }
      // Roof: shingle rows in three honey-browns, a dark ridge.
      for (let y = 2; y <= 12; y++) {
        const half = Math.min(13, 1 + (y - 2) * 1.25), x1 = Math.round(12 - half), x2 = Math.round(12 + half);
        px(x1, y, INK, x2 - x1, 1);
        if (y > 2 && x2 - x1 > 2) {
          const row = Math.floor((y - 3) / 2), tone = ['#7a4a2a', '#8f5a32', '#a46a3a'][row % 3];
          px(x1 + 1, y, tone, x2 - x1 - 2, 1);
          for (let x = x1 + 1 + (row % 2) * 2; x < x2 - 1; x += 4) px(x, y, '#5e3820', 1, 1);
          px(x1 + 1, y, '#c48a52', 1, 1);
        }
      }
      px(-0.5, 12, INK, 25, 1.5); px(0, 12, '#5e3820', 24, 0.5);
      // Walls: warm horizontal logs with lit tops.
      px(1, 13, INK, 22, 23);
      for (let y = 14; y < 35; y += 3) { px(2, y, '#d9a35f', 20, 2); px(2, y, '#efc88f', 20, 0.5); px(2, y + 2, '#a8733c', 20, 1); }
      for (let y = 14; y < 35; y += 3) { px(1.5, y + 0.5, '#8f5a32', 1, 1.5); px(21.5, y + 0.5, '#8f5a32', 1, 1.5); }
      // Honeycomb window: a pixel hexagon, lit gold inside.
      const hx = 12, hy = 18, lit = working ? (Math.sin(t / 300) > -0.3 ? '#ffd66b' : '#ffc23f') : '#e8b24a';
      [[2, 0, 4], [1, 1, 6], [0, 2, 8], [0, 3, 8], [1, 4, 6], [2, 5, 4]].forEach(([dx, dy, w]) => { px(hx - 4 + dx - 0.5, hy + dy - 0.5, INK, w + 1, 1); });
      [[2, 0, 4], [1, 1, 6], [0, 2, 8], [0, 3, 8], [1, 4, 6], [2, 5, 4]].forEach(([dx, dy, w]) => { px(hx - 4 + dx, hy + dy, lit, w, 0.5); });
      px(hx - 0.25, hy, INK, 0.5, 6); px(hx - 4, hy + 2.75, INK, 8, 0.5);
      if (eggs) { px(hx + 1, hy + 3.5, '#fbf1dc', 2, 1.5); px(hx + 1, hy + 3.5, '#fff', 0.5, 0.5); }
      // Door: rounded top, a brass knob; the plate above it.
      px(9, 26, INK, 6, 10); px(9.5, 25.5, INK, 5, 1); px(10, 26.5, '#6d3a2d', 4, 9.5); px(10, 26.5, '#8a4b3a', 1, 9.5); px(13, 31, '#ffd23f', 0.5, 0.5);
      px(6, 23, INK, 12, 3); px(6.5, 23.5, '#fff8ea', 11, 2);
      letters(px, 'MY FLOCK', 6.5, 23.75, 11, INK, 0.3);
      // Lantern by the door, glowing while chats work.
      px(4, 27, INK, 3, 4); px(4.5, 27.5, working ? '#ffe9a8' : '#c9a86a', 2, 3); px(5, 26, INK, 1, 1);
      if (working) { px(3, 26.5, 'rgba(255,220,120,.25)', 5, 5); }
      // Stone base.
      px(0, 36, INK, 24, 3);
      for (let x = 0.5, k = 0; x < 23.5; x += 3, k++) px(x, 36.5, ['#9aa2b4', '#8590a4', '#b0b7c6'][k % 3], 2.5, 2);
    },
    sign(ctx, x, y, w, h, who, what, c) {
      // A carved wooden plank on two ropes, with a drip of honey at one corner.
      ctx.fillStyle = INK; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.fillStyle = '#c8914f'; ctx.fillRect(x, y, w, h);
      for (let k = 0; k < h; k += 8) { ctx.fillStyle = k % 16 ? '#bd8646' : '#d39c5a'; ctx.fillRect(x, y + k, w, 4); }
      ctx.fillStyle = '#e2b273'; ctx.fillRect(x, y, w, 3); ctx.fillStyle = '#9c6a34'; ctx.fillRect(x, y + h - 4, w, 4);
      ctx.fillStyle = '#ffb92e'; ctx.fillRect(x + w - 30, y + h, 10, 6); ctx.fillRect(x + w - 27, y + h + 6, 5, 6); ctx.fillStyle = '#ffd66b'; ctx.fillRect(x + w - 29, y + h, 3, 4);
      tag(ctx, x + 12, y + 10, who, c, '#fff', INK);
      words(ctx, x + 12, y + 34, w - 24, what, '#2a1a10');
    },
    rope: '#a8733c',
  },

  // ---- Rocket: retro, riveted, ready. Its antenna blinks, and it fires up and puffs smoke while chats work.
  rocket: {
    name: 'Rocket', note: 'A riveted retro rocket. Antenna blinks; the engine fires and smokes while chats work.',
    draw(px, s) {
      const { t, working, eggs } = s;
      const c = 12;
      // Antenna, blinking.
      px(c - 0.25, -1, INK, 0.5, 3); px(c - 0.75, -2, Math.floor(t / 500) % 2 ? '#ff5252' : '#7a2020', 1.5, 1.5);
      // Nose cone: red tip, then white with a highlight.
      for (let y = 1; y <= 10; y++) {
        const half = Math.min(8, 0.5 + y * 0.85);
        px(c - half - 0.5, y, INK, half * 2 + 1, 1);
        px(c - half, y, y < 5 ? '#e85a4f' : '#f2f4f7', half * 2, 1);
        px(c - half, y, y < 5 ? '#ff8a7f' : '#fff', 0.5, 1);
        px(c + half - 1, y, y < 5 ? '#b8433a' : '#c8d0dc', 1, 1);
      }
      // Hull with panel seams and rivets.
      px(3.5, 10, INK, 17, 22); px(4.5, 10.5, '#e4e8ee', 15, 21); px(4.5, 10.5, '#fff', 1, 21); px(18.5, 10.5, '#b8c0cc', 1, 21);
      px(4.5, 16, '#c8d0dc', 15, 0.5); px(4.5, 27, '#c8d0dc', 15, 0.5);
      for (let x = 6; x < 19; x += 3) { px(x, 15.5, '#9aa4b4', 0.5, 0.5); px(x, 26.5, '#9aa4b4', 0.5, 0.5); }
      px(4.5, 24, '#e85a4f', 15, 2); px(4.5, 24, '#ff8a7f', 15, 0.5);
      // Porthole with a riveted brass rim.
      disc(px, c, 19, 3, '#1c2840', INK);
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; px(c - 0.25 + Math.cos(a) * 3.6, 19 - 0.25 + Math.sin(a) * 3.6, '#e0b04a', 0.5, 0.5); }
      px(c - 2, 17, 'rgba(255,255,255,.35)', 1.5, 1);
      if (eggs) { px(c - 1, 19, '#fbf1dc', 2, 1.5); }
      // Name plate.
      px(6, 28, INK, 12, 3); px(6.5, 28.5, '#2a2433', 11, 2); letters(px, 'MY FLOCK', 6.5, 28.75, 11, '#f2f4f7', 0.3);
      // Striped fins.
      for (let i = 0; i < 7; i++) {
        const w = Math.floor(i / 2) + 1;
        px(3.5 - w, 26 + i, INK, w + 0.5, 1); px(3.5 - w + 0.5, 26 + i, i % 2 ? '#e85a4f' : '#f2f4f7', w - 0.5, 1);
        px(20.5, 26 + i, INK, w + 0.5, 1); px(20.5, 26 + i, i % 2 ? '#b8433a' : '#c8d0dc', w, 1);
      }
      // Engine bell.
      px(c - 4, 32, INK, 8, 2.5); px(c - 3.5, 32.5, '#6c7586', 7, 1.5); px(c - 3.5, 32.5, '#9aa4b4', 7, 0.5);
      // Flame and smoke.
      if (working) {
        const f = Math.floor(t / 90) % 3;
        px(c - 3, 34.5, '#fff3b0', 6, 1); px(c - 2.5, 35.5, '#ffcf3f', 5, 1 + (f === 1 ? 0.5 : 0)); px(c - 1.5, 36.5 + (f === 1 ? 0.5 : 0), '#ff9a2e', 3, 1); px(c - 0.5, 37.5 + (f === 2 ? 0.5 : 0), '#ff5236', 1, 1);
        for (let k = 0; k < 4; k++) { const p = ((t / 700 + k / 4) % 1); px(c - 5 - p * 6 + (k % 2) * 10 + p * 12 * (k % 2), 37 + p * 1.5, `rgba(220,224,232,${(1 - p) * 0.7})`, 2 + p * 2, 1.5 + p); }
      }
    },
    sign(ctx, x, y, w, h, who, what, c) {
      // A riveted mission panel in the rocket's colours: steel frame, a red stripe, a deep navy screen, white words.
      ctx.fillStyle = INK; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.fillStyle = '#c8d0dc'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#eef1f5'; ctx.fillRect(x, y, w, 3);
      ctx.fillStyle = '#e85a4f'; ctx.fillRect(x, y + h - 6, w, 4);
      for (const [rx, ry] of [[6, 6], [w - 10, 6], [6, h - 14], [w - 10, h - 14]]) { ctx.fillStyle = '#8590a4'; ctx.fillRect(x + rx, y + ry, 4, 4); }
      ctx.fillStyle = '#1c2840'; ctx.fillRect(x + 14, y + 10, w - 28, h - 24);
      tag(ctx, x + 22, y + 16, who, '#e85a4f', '#fff', INK);
      words(ctx, x + 22, y + 40, w - 44, what, '#f2f4f7');
      if (Math.floor(performance.now() / 500) % 2) { ctx.fillStyle = '#ffcf3f'; ctx.fillRect(x + w - 30, y + h - 26, 7, 3); }
    },
    rope: '#6c7586',
  },

  // ---- Lighthouse: glass lantern room, a railing, red and white bands, rocks and little waves.
  lighthouse: {
    name: 'Lighthouse', note: 'Its lamp turns while chats work and sweeps a beam when one needs you. Waves lap the rocks.',
    draw(px, s) {
      const { t, working, needs, eggs } = s;
      const c = 12;
      // Flag on top.
      px(c - 0.25, -1, INK, 0.5, 3); px(c + 0.25, -1, '#e85a4f', 2.5 + Math.sin(t / 200) * 0.5, 1.2);
      // Roof cap.
      for (let y = 1; y <= 3; y++) { const half = 1 + y * 1.4; px(c - half - 0.5, y, INK, half * 2 + 1, 1); px(c - half, y, '#c8473d', half * 2, 1); px(c - half, y, '#e8685e', 0.5, 1); }
      // Lantern room: glass panes, a lamp that turns while chats work (and flashes when one needs you).
      px(c - 5, 4, INK, 10, 6);
      const turn = working || needs ? t / 250 : 0;
      for (let k = 0; k < 4; k++) {
        const lit = needs ? Math.floor(t / 200) % 2 === 0 : working ? Math.floor(turn + k) % 4 === 0 : k === 1;
        px(c - 4.5 + k * 2.25, 4.5, lit ? '#fff3b0' : '#ffe08a', 2, 5);
        if (lit) px(c - 4.5 + k * 2.25, 4.5, '#ffffff', 0.5, 5);
      }
      px(c - 4.75, 4.5, INK, 0.25, 5);
      // Gallery and railing.
      px(c - 7, 10, INK, 14, 1.5); px(c - 6.5, 10.25, '#3d3352', 13, 0.75);
      for (let x = c - 6.5; x <= c + 6; x += 1.5) px(x, 8.5, INK, 0.5, 1.5);
      px(c - 7, 8.5, INK, 14, 0.5);
      // Tower: tapered red and white bands with light and shade.
      for (let y = 11.5; y <= 34; y++) {
        const half = 4 + (y - 11.5) / 6, band = Math.floor((y - 11.5) / 5) % 2 === 0;
        px(c - half - 0.5, y, INK, half * 2 + 1, 1);
        px(c - half, y, band ? '#e85a4f' : '#f7f3ea', half * 2, 1);
        px(c - half, y, band ? '#ff8a7f' : '#fff', 0.75, 1);
        px(c + half - 1.5, y, band ? '#b8473d' : '#d9d2c4', 1.5, 1);
      }
      // Window with an egg, plate, door.
      px(c - 1.5, 15, INK, 3, 3); px(c - 1, 15.5, eggs ? '#fbf1dc' : '#2a2433', 2, 2);
      px(c - 6.5, 22.5, INK, 13, 3); px(c - 6, 23, '#f7f3ea', 12, 2); letters(px, 'MY FLOCK', c - 6, 23.25, 12, INK, 0.3);
      px(c - 2, 29, INK, 4, 6); px(c - 1.5, 29.5, '#5a3a22', 3, 5.5); px(c - 1.5, 29.5, '#7a5232', 0.5, 5.5);
      // Rocks and waves.
      px(1, 35, INK, 22, 4);
      for (let x = 1.5, k = 0; x < 22.5; x += 2.5, k++) px(x, 35.5 + (k % 2) * 0.5, ['#6c7586', '#8590a4', '#5a636e'][k % 3], 2.25, 3);
      for (let x = -1; x < 25; x += 2) { const up = Math.sin(t / 300 + x) > 0; px(x, 37.5 + (up ? 0 : 0.5), '#4fa3ff', 1.5, 0.5); px(x + (up ? 0.5 : 0), 37 + (up ? 0 : 0.5), '#bfe0ff', 0.5, 0.5); }
    },
    sign(ctx, x, y, w, h, who, what, c) {
      // A navy sea-board: rope border, brass corners, a life-ring badge for the name.
      ctx.fillStyle = INK; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.fillStyle = '#1f3557'; ctx.fillRect(x, y, w, h);
      for (let k = 0; k < w; k += 8) { ctx.fillStyle = k % 16 ? '#d8c08a' : '#b89a5c'; ctx.fillRect(x + k, y, 6, 4); ctx.fillRect(x + k, y + h - 4, 6, 4); }
      for (let k = 0; k < h; k += 8) { ctx.fillStyle = k % 16 ? '#d8c08a' : '#b89a5c'; ctx.fillRect(x, y + k, 4, 6); ctx.fillRect(x + w - 4, y + k, 4, 6); }
      for (const [rx, ry] of [[0, 0], [w - 8, 0], [0, h - 8], [w - 8, h - 8]]) { ctx.fillStyle = '#e0b04a'; ctx.fillRect(x + rx, y + ry, 8, 8); }
      tag(ctx, x + 14, y + 12, who, '#e85a4f', '#fff', INK);
      words(ctx, x + 14, y + 36, w - 28, what, '#f3f0e6');
    },
    rope: '#d8c08a',
  },

  // ---- UFO (new): a saucer on landing legs, glass dome, running lights that chase while chats work.
  // ---- UFO, version 3: it hovers instead of standing on legs. A bird pilot waves from the dome, the rim lights chase
  // while chats work, and the tractor beam (its door) lights up bright when one needs you, with an egg floating in it.
  ufo: {
    name: 'UFO', note: 'A hovering saucer with a bird pilot. Lights chase while chats work; the tractor beam shines when one needs you.',
    draw(px, s) {
      const { t, working, needs, eggs } = s;
      const c = 12, hv = working || needs ? Math.round(Math.sin(t / 450) * 2) / 2 : 0;
      // Ground: grass with a glowing landing ring and the saucer's shadow.
      px(0, 35.5, INK, 24, 3.5); px(0.5, 36, '#5f8f4e', 23, 1); px(0.5, 37, '#4b7540', 23, 2);
      px(c - 7, 35.5, needs ? '#bff3ff' : '#7fd0e8', 14, 0.5); px(c - 5, 36, 'rgba(30,30,50,.35)', 10 - hv, 0.5);
      // Tractor beam: soft while working, bright and pulsing when one needs you, with light moving down it.
      if (working || needs) {
        const a = needs ? 0.42 + Math.sin(t / 200) * 0.12 : 0.16;
        for (let y = 19; y < 35.5; y += 0.5) { const half = 2 + (y - 19) * 0.33; px(c - half, y, `rgba(160,240,255,${a})`, half * 2, 0.5); }
        for (let k = 0; k < 3; k++) { const y = 19 + ((t / 40 + k * 5.5) % 16.5), half = 2 + (y - 19) * 0.33; px(c - half, y, `rgba(255,255,255,${needs ? 0.55 : 0.3})`, half * 2, 0.5); }
        if (eggs) { const ey = 29 - Math.abs(Math.sin(t / 600)) * 3; px(c - 1, ey, INK, 2.5, 3); px(c - 0.5, ey + 0.5, '#fbf1dc', 1.5, 2); px(c - 0.5, ey + 0.5, '#fff', 0.5, 0.5); }
      }
      // Antenna with a blinking tip.
      px(c - 0.25, 0.5 + hv, INK, 0.5, 3); px(c - 0.75, 0 + hv, (Math.floor(t / 500) % 2 && working) || needs ? '#ff5252' : '#ffd23f', 1.5, 1);
      // Glass dome with the pilot: a small yellow bird in goggles that waves.
      for (let y = 3; y <= 11; y++) { const half = Math.sqrt(Math.max(0, 64 - (y - 11) ** 2)); px(c - half - 0.5, y + hv, INK, half * 2 + 1, 1); px(c - half, y + hv, needs ? '#d6f7ff' : '#a9e1f2', half * 2, 1); }
      px(c - 5, 5.5 + hv, '#fff', 1, 2); px(c - 4, 4.5 + hv, '#fff', 1, 1);
      px(c - 2, 6.5 + hv, INK, 4, 4.5); px(c - 1.5, 7 + hv, '#ffd23f', 3, 4); px(c - 1.5, 7.5 + hv, '#3d3352', 3, 1); px(c - 1, 7.5 + hv, '#8fe3ff', 0.75, 0.75); px(c + 0.5, 7.5 + hv, '#8fe3ff', 0.75, 0.75);
      px(c + 1.5, 9 + hv, '#ff9d2e', 1, 0.5);
      const wave = working || needs ? Math.round(Math.sin(t / 180)) : 0; px(c - 3, 8 + hv + wave * 0.5, INK, 1.5, 1.5); px(c - 2.75, 8.25 + hv + wave * 0.5, '#ffd23f', 1, 1);
      // Saucer: a wide disc with a band of portholes and chasing rim lights.
      for (let y = 11; y <= 18; y++) {
        const half = y <= 14 ? 8 + (y - 11) * 1.4 : 12.2 - (y - 14) * 1.7;
        px(c - half - 0.5, y + hv, INK, half * 2 + 1, 1);
        px(c - half, y + hv, y < 13 ? '#e4e8ee' : y < 15 ? '#c3cad6' : '#8f98aa', half * 2, 1);
      }
      px(c - 12, 14 + hv, '#5f6b82', 24, 1);
      for (let k = 0; k < 8; k++) { const on = working ? (Math.floor(t / 130) % 8) === k : needs ? Math.floor(t / 300) % 2 === k % 2 : k % 4 === 0; px(c - 10.5 + k * 3, 14 + hv, on ? (needs ? '#ff5252' : '#ffd23f') : '#4b4560', 1, 1); }
      px(c - 5, 11.5 + hv, INK, 10, 2); px(c - 4.5, 11.75 + hv, '#2a2433', 9, 1.5); letters(px, 'MY FLOCK', c - 4.5, 12 + hv, 9, '#9fe3f7', 0.25);
      // The hatch under the saucer, where the beam comes out.
      px(c - 2.5, 18 + hv, INK, 5, 1); px(c - 2, 18.25 + hv, working || needs ? '#bff3ff' : '#5f6b82', 4, 0.5);
    },
    sign(ctx, x, y, w, h, who, what, c) {
      // A hologram projected from the saucer: deep navy glass, a cyan frame, moving scan lines.
      ctx.save();
      ctx.fillStyle = 'rgba(159,216,239,.18)'; ctx.beginPath(); ctx.moveTo(x + w / 2 - 10, y - 26); ctx.lineTo(x + w / 2 + 10, y - 26); ctx.lineTo(x + w, y); ctx.lineTo(x, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(16,40,70,.86)'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#9fe3f7'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      ctx.fillStyle = '#9fe3f7'; for (const [cx, cy] of [[x, y], [x + w - 8, y], [x, y + h - 8], [x + w - 8, y + h - 8]]) ctx.fillRect(cx, cy, 8, 8);
      const scan = (performance.now() / 30) % h; ctx.fillStyle = 'rgba(159,227,247,.14)'; ctx.fillRect(x, y + scan, w, 6);
      tag(ctx, x + 14, y + 12, who, '#9fe3f7', '#0f2238', '#e8fbff');
      words(ctx, x + 14, y + 36, w - 28, what, '#e8f9ff', false, true);
      ctx.restore();
    },
    rope: null,
  },

  // ---- Hot-air balloon (a choice): striped and tethered. The burner flames and it lifts a little while chats work;
  // when one needs you the flame roars and a red pennant waves on the basket.
  balloon: {
    name: 'Balloon', note: 'A striped hot-air balloon on a tether. It lifts while chats work; the burner roars when one needs you.',
    draw(px, s) {
      const { t, working, needs, eggs } = s;
      const c = 12, lift = working || needs ? -1 + Math.round(Math.sin(t / 700) * 2) / 2 : 0;
      // Ground and the tether stake.
      px(0, 35.5, INK, 24, 3.5); px(0.5, 36, '#6c9a52', 23, 1); px(0.5, 37, '#567d42', 23, 2);
      px(19, 34, INK, 1.5, 2); for (let y = 33 + lift; y < 34; y += 0.5) px(17 + (y - 33) * 2, y, '#c8b48a', 0.5, 0.5);
      // Envelope: rounded top, tapering down, six coloured gores with shade on the right.
      const cols = ['#ff7a59', '#fff4dc', '#ffd23f', '#ff7a59', '#fff4dc', '#ffd23f'];
      for (let y = 0; y <= 21; y++) {
        const half = y <= 10 ? Math.sqrt(Math.max(0, 110 - (y - 10.5) ** 2)) : 10.5 - (y - 10) * 0.7;
        if (half <= 0.5) continue;
        const L = c - half, yy = y + lift;
        px(L - 0.5, yy, INK, half * 2 + 1, 1);
        for (let x = L; x < c + half; x += 0.5) {
          const g = Math.min(5, Math.floor(((x - L) / (half * 2)) * 6));
          px(x, yy, cols[g], 0.5, 1);
        }
        px(c + half - 1.5, yy, 'rgba(60,30,40,.18)', 1.5, 1); px(L, yy, 'rgba(255,255,255,.35)', 0.5, 1);
      }
      // A ribbon across it with the name.
      px(c - 7, 11.5 + lift, INK, 14, 2.5); px(c - 6.5, 12 + lift, '#3e6fb0', 13, 1.5); letters(px, 'MY FLOCK', c - 6.5, 12.2 + lift, 13, '#fff', 0.25);
      // Ropes, burner and flame.
      for (let y = 21; y < 27; y += 0.5) { px(c - 3 + (y - 21) * 0.3, y + lift, '#7a5a3a', 0.5, 0.5); px(c + 2.5 - (y - 21) * 0.3, y + lift, '#7a5a3a', 0.5, 0.5); }
      px(c - 1.5, 23.5 + lift, INK, 3, 1.5); px(c - 1, 23.75 + lift, '#9aa2b4', 2, 1);
      if (working || needs) { const f = needs ? 2.5 + Math.abs(Math.sin(t / 90)) : 1 + Math.abs(Math.sin(t / 140)) * 0.8; px(c - 0.75, 23.5 + lift - f, '#ffb23f', 1.5, f); px(c - 0.25, 23.5 + lift - f * 0.6, '#fff2a8', 0.5, f * 0.6); }
      // Wicker basket with sandbags.
      px(c - 4.5, 26.5 + lift, INK, 9, 7); px(c - 4, 27 + lift, '#c48a4f', 8, 6); px(c - 4.5, 26.5 + lift, '#8a5a30', 9, 1);
      for (let y = 28; y < 33; y += 1) for (let x = c - 4 + (y % 2) * 0.5; x < c + 4; x += 1) px(x, y + lift, '#a8703c', 0.5, 0.5);
      px(c - 6, 28 + lift, INK, 1.5, 2.5); px(c - 5.75, 28.5 + lift, '#d8c49a', 1, 1.5); px(c + 4.5, 28 + lift, INK, 1.5, 2.5); px(c + 4.75, 28.5 + lift, '#d8c49a', 1, 1.5);
      if (eggs) { px(c - 1, 25.5 + lift, INK, 2.5, 2); px(c - 0.5, 25.75 + lift, '#fbf1dc', 1.5, 1.5); }
      if (needs) { const fl = Math.round(Math.sin(t / 150)); px(c + 3.5, 23 + lift, INK, 0.5, 4); px(c + 4, 23 + lift + fl * 0.5, '#ff5252', 2, 1); px(c + 6, 23.25 + lift + fl * 0.5, '#ff5252', 1, 0.5); }
    },
    sign(ctx, x, y, w, h, who, what, c) {
      // A cloth banner: cream canvas, stitched edge, striped ends cut in a swallowtail.
      const tail = (sx, dir) => { ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(sx, y - 3); ctx.lineTo(sx + dir * 26, y - 3); ctx.lineTo(sx + dir * 14, y + h / 2); ctx.lineTo(sx + dir * 26, y + h + 3); ctx.lineTo(sx, y + h + 3); ctx.fill();
        ctx.fillStyle = '#ff7a59'; ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + dir * 20, y); ctx.lineTo(sx + dir * 9, y + h / 2); ctx.lineTo(sx + dir * 20, y + h); ctx.lineTo(sx, y + h); ctx.fill(); };
      tail(x, -1); tail(x + w, 1);
      ctx.fillStyle = INK; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.fillStyle = '#fff4dc'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(x, y, w, 5); ctx.fillStyle = '#ff7a59'; ctx.fillRect(x, y + h - 5, w, 5);
      ctx.fillStyle = '#d8c49a'; for (let k = 6; k < w - 6; k += 8) { ctx.fillRect(x + k, y + 9, 4, 1.5); ctx.fillRect(x + k, y + h - 11, 4, 1.5); }
      tag(ctx, x + 14, y + 16, who, c, '#fff', INK);
      words(ctx, x + 14, y + 40, w - 28, what, '#2a2433');
    },
    rope: '#7a5a3a',
  },

  // ---- Windmill (a choice): a plaster mill in a tulip field. Its sails turn while chats work; a red flag goes up on
  // the cap when one needs you.
  windmill: {
    name: 'Windmill', note: 'A little mill in a tulip field. Its sails turn while chats work; a red flag goes up when one needs you.',
    draw(px, s) {
      const { t, working, needs, eggs } = s;
      const c = 12;
      // Ground with tulips.
      px(0, 35.5, INK, 24, 3.5); px(0.5, 36, '#6c9a52', 23, 3);
      for (let k = 0; k < 8; k++) { const tx = 0.5 + k * 3 + (k > 3 ? 1.5 : 0); if (Math.abs(tx - c) < 3) continue; px(tx + 0.25, 34.5, '#3f6b34', 0.5, 1.5); px(tx, 33.5, ['#ff5d6c', '#ffd23f', '#ff8fb1'][k % 3], 1, 1); }
      // Tower: plaster, tapering, with a timber gallery.
      for (let y = 13; y < 35.5; y++) { const half = 5 + (y - 13) * 0.14; px(c - half - 0.5, y, INK, half * 2 + 1, 1); px(c - half, y, '#f3e8d2', half * 2, 1); px(c + half - 1.5, y, '#dccbaa', 1.5, 1); }
      px(c - 8, 22, INK, 16, 1.5); px(c - 7.5, 22.25, '#8a5a30', 15, 0.75); for (let x = c - 7; x < c + 7; x += 2) px(x, 23.5, '#8a5a30', 0.5, 1.5);
      // Window and door.
      px(c - 1.5, 16, INK, 3, 3.5); px(c - 1, 16.5, working ? '#ffe39a' : '#9cc4dc', 2, 2.5); px(c - 0.25, 16.5, INK, 0.5, 2.5);
      px(c - 2, 29.5, INK, 4, 6); px(c - 1.5, 30, '#4f7fb0', 3, 5.5); px(c - 1.5, 30, '#6f9fd0', 0.5, 5.5); px(c + 0.75, 32.5, '#ffd23f', 0.5, 0.5);
      px(c - 5, 25.5, INK, 10, 2.5); px(c - 4.5, 26, '#fff', 9, 1.5); letters(px, 'MY FLOCK', c - 4.5, 26.2, 9, '#2f5f9a', 0.25);
      if (eggs) { px(c + 3, 20.5, INK, 2, 1.5); px(c + 3.25, 20.75, '#fbf1dc', 1.5, 1); }
      // Cap: a rounded thatch roof.
      for (let y = 8; y <= 13; y++) { const half = Math.sqrt(Math.max(0, 36 - (13 - y) ** 2)) * 1.05; px(c - half - 0.5, y, INK, half * 2 + 1, 1); px(c - half, y, y % 2 ? '#7a5a3a' : '#8f6a44', half * 2, 1); }
      // Flag when one needs you.
      if (needs) { const fl = Math.round(Math.sin(t / 140)); px(c - 0.25, 3, INK, 0.5, 5); px(c + 0.25, 3 + fl * 0.5, '#ff5252', 3, 1.5); }
      // Sails: four lattice blades round the hub, turning while chats work.
      const a0 = working || needs ? t / 700 : 0.35;
      for (let k = 0; k < 4; k++) {
        const a = a0 + k * Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
        for (let r = 1.5; r <= 11; r += 0.5) {
          px(c + ux * r - 0.25, 10.5 + uy * r - 0.25, '#6d4a2a', 0.5, 0.5);
          if (r > 3) for (let q = 0.75; q <= 3; q += 0.5) px(c + ux * r + vx * q - 0.25, 10.5 + uy * r + vy * q - 0.25, (Math.round(r * 2) % 3 === 0 || q > 2.6) ? '#6d4a2a' : '#fff8ea', 0.5, 0.5);
        }
      }
      disc(px, c, 10.5, 1, '#3d3352', INK);
    },
    sign(ctx, x, y, w, h, who, what, c) {
      // A painted blue-and-white tile board.
      ctx.fillStyle = INK; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.fillStyle = '#2f5f9a'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#fbf8f1'; ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
      ctx.fillStyle = '#2f5f9a';
      for (const [cx, cy, dx, dy] of [[x + 6, y + 6, 1, 1], [x + w - 6, y + 6, -1, 1], [x + 6, y + h - 6, 1, -1], [x + w - 6, y + h - 6, -1, -1]]) {
        ctx.fillRect(cx + (dx > 0 ? 0 : -10), cy + (dy > 0 ? 0 : -3), 10, 3); ctx.fillRect(cx + (dx > 0 ? 0 : -3), cy + (dy > 0 ? 0 : -10), 3, 10); ctx.fillRect(cx + dx * 5 - 1.5, cy + dy * 5 - 1.5, 3, 3);
      }
            tag(ctx, x + 16, y + 14, who, c, '#fff', INK);
      words(ctx, x + 16, y + 38, w - 32, what, '#1f3557');
    },
    rope: '#2f5f9a',
  },

  // ---- Treehouse (a choice): a little house up in a leafy tree, a rope ladder for its door. A lantern glows and
  // the leaves rustle while chats work; the porch bell rings when one needs you.
  treehouse: {
    name: 'Treehouse', note: 'A house up in a leafy tree. The lantern glows while chats work; the porch bell rings when one needs you.',
    draw(px, s) {
      const { t, working, needs, eggs } = s;
      const c = 12;
      // Ground and roots.
      px(0, 35.5, INK, 24, 3.5); px(0.5, 36, '#6c9a52', 23, 3); px(c - 4, 34.5, '#6d4a2a', 2, 1); px(c + 2, 34.5, '#6d4a2a', 2, 1);
      // Trunk with bark.
      px(c - 2.5, 20, INK, 5, 16); px(c - 2, 20, '#8a5a30', 4, 16); for (let y = 21; y < 35; y += 2.5) px(c - 1 + (y % 2), y, '#6d4a2a', 1, 1.5); px(c - 2, 20, '#a8703c', 0.75, 16);
      // Canopy: overlapping leaf blobs, rustling while chats work.
      const rus = working || needs ? Math.round(Math.sin(t / 260)) * 0.5 : 0;
      for (const [lx, ly, r, col] of [[4, 8, 4, '#4f8a4a'], [20, 8, 4, '#4f8a4a'], [8, 4, 4.5, '#5e9e52'], [16, 4, 4.5, '#5e9e52'], [12, 3, 4, '#6fb35e']]) disc(px, lx + rus * (lx < c ? -1 : 1), ly, r, col, INK);
      for (const [lx, ly] of [[6, 2], [15, 1.5], [19, 6], [3, 7], [10, 5]]) px(lx + rus, ly, '#9bd47f', 1, 1);
      // The house: planks, a red roof, a round lit window.
      for (let y = 6; y <= 11; y++) { const half = 2 + (y - 6) * 1.4; px(c - half - 0.5, y, INK, half * 2 + 1, 1); px(c - half, y, y % 2 ? '#c8453a' : '#e05a4a', half * 2, 1); }
      px(c - 7, 11.5, INK, 14, 9); for (let y = 12; y < 20; y += 2) { px(c - 6.5, y, '#d9a35f', 13, 1.5); px(c - 6.5, y + 1.5, '#a8733c', 13, 0.5); }
      disc(px, c - 3, 15, 1.5, working ? '#ffe39a' : '#9cc4dc', INK);
      px(c + 1.5, 13.5, INK, 3.5, 6.5); px(c + 2, 14, '#6d3a2d', 2.5, 6); px(c + 4, 17, '#ffd23f', 0.5, 0.5);
      px(c - 5.5, 18, INK, 7, 2); px(c - 5, 18.25, '#fff8ea', 6, 1.5); letters(px, 'MY FLOCK', c - 5, 18.45, 6, INK, 0.2);
      if (eggs) { px(c - 6, 10, INK, 3, 2); px(c - 5.5, 10.25, '#fbf1dc', 2, 1.5); }
      // Porch and the rope ladder down to the ground.
      px(c - 8, 20, INK, 16, 1.5); px(c - 7.5, 20.25, '#8a5a30', 15, 0.75);
      for (let y = 21.5; y < 35.5; y += 0.5) { px(c + 4, y, '#c8b48a', 0.5, 0.5); px(c + 7, y, '#c8b48a', 0.5, 0.5); }
      for (let y = 23; y < 35; y += 2.5) px(c + 4, y, '#8a5a30', 3.5, 0.5);
      // Lantern on a branch, and the porch bell.
      px(c - 11, 15, '#6d4a2a', 4, 0.75); const sw = working ? Math.round(Math.sin(t / 500)) * 0.5 : 0;
      px(c - 10 + sw, 15.75, INK, 0.5, 1.5); px(c - 10.75 + sw, 17, INK, 2, 2.5); px(c - 10.25 + sw, 17.5, working ? '#ffe39a' : '#c9a86a', 1, 1.5);
      if (working) px(c - 12 + sw, 16.5, 'rgba(255,220,120,.25)', 4.5, 4);
      const ring = needs ? Math.round(Math.sin(t / 90)) * 0.5 : 0;
      px(c + 6.5, 12, '#6d4a2a', 0.5, 2); px(c + 5.75 + ring, 14, INK, 2, 2); px(c + 6.25 + ring, 14.25, '#ffd23f', 1, 1.5);
      if (needs) { px(c + 8.5, 13.5, '#fff', 1, 0.5); px(c + 8.5, 15, '#fff', 1, 0.5); px(c + 9, 14.25, '#fff', 1, 0.5); }
    },
    sign(ctx, x, y, w, h, who, what, c) {
      // A bark board framed by crossed twigs, with leaves at the corners.
      ctx.fillStyle = INK; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.fillStyle = '#8a5a30'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#f3e6c8'; ctx.fillRect(x + 7, y + 7, w - 14, h - 14);
      ctx.fillStyle = '#6d4a2a'; ctx.fillRect(x - 8, y + 2, 20, 4); ctx.fillRect(x + w - 12, y + h - 6, 20, 4); ctx.fillRect(x + w - 12, y + 2, 20, 4); ctx.fillRect(x - 8, y + h - 6, 20, 4);
      ctx.fillStyle = '#5e9e52'; for (const [lx, ly] of [[x - 6, y - 6], [x + w - 2, y - 6], [x - 6, y + h - 2], [x + w - 2, y + h - 2]]) { ctx.fillRect(lx, ly, 8, 8); ctx.fillStyle = '#9bd47f'; ctx.fillRect(lx + 2, ly + 2, 3, 3); ctx.fillStyle = '#5e9e52'; }
      tag(ctx, x + 16, y + 15, who, c, '#fff', INK);
      words(ctx, x + 16, y + 39, w - 32, what, '#2a1a10');
    },
    rope: '#8a5a30',
  },
};

// The name tag and the words on every sign.
function tag(ctx, x, y, text, bg, fg, line, mono) {
  ctx.font = mono ? '13px "VT323", monospace' : '700 11px "Silkscreen", monospace';
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = line; ctx.fillRect(x - 2, y - 2, w + 4, 20);
  ctx.fillStyle = bg; ctx.fillRect(x, y, w, 16);
  ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 6, y + 8.5);
}
function wrap(ctx, w, text, mono) {
  ctx.font = mono ? '26px "VT323", monospace' : '600 20px "Inter", sans-serif';
  const out = []; let line = '';
  for (const word of text.split(' ')) { const next = line ? line + ' ' + word : word; if (ctx.measureText(next).width > w && line) { out.push(line); line = word; } else line = next; }
  out.push(line);
  if (out.length > 4) { out.length = 4; out[3] = out[3].replace(/\s*\S*$/, '') + '…'; }
  return out;
}
function words(ctx, x, y, w, text, color, mono, glow) {
  const out = wrap(ctx, w, text, mono);
  ctx.fillStyle = color; ctx.textBaseline = 'top';
  ctx.save(); if (glow) { ctx.shadowColor = '#4fd0ff'; ctx.shadowBlur = 6; }
  out.forEach((l, k) => ctx.fillText(l, x, y + k * 27));
  ctx.restore();
}
// What each home has sticking out of it for the birds to stand on. `beam(g, x0, x1, y, t, st)`: from the far tip x0
// to where it meets the home x1, birds standing on line y (screen points).
const PERCHES = {
  honey: { x: 1, y: 26, beam(g, x0, x1, y) {
    // A round log porch beam: bark, rings on the cut end, a carved brace into the wall.
    g.fillStyle = INK; g.fillRect(x0, y - 1, x1 - x0, 12);
    g.fillStyle = '#8f5a32'; g.fillRect(x0 + 2, y + 1, x1 - x0 - 2, 8); g.fillStyle = '#b27842'; g.fillRect(x0 + 2, y + 1, x1 - x0 - 2, 2);
    g.fillStyle = '#6d4226'; for (let x = x0 + 14; x < x1 - 6; x += 22) g.fillRect(x, y + 4, 9, 2);
    g.fillStyle = INK; g.beginPath(); g.ellipse(x0 + 2, y + 5, 5, 7, 0, 0, 7); g.fill(); g.fillStyle = '#e2b273'; g.beginPath(); g.ellipse(x0 + 2, y + 5, 3.5, 5.5, 0, 0, 7); g.fill(); g.fillStyle = '#b27842'; g.fillRect(x0 + 1, y + 4, 2, 2);
    g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(x1 - 2, y + 34); g.lineTo(x1 - 34, y + 9); g.stroke(); g.strokeStyle = '#8f5a32'; g.lineWidth = 2.5; g.stroke();
  } },
  rocket: { x: 4.5, y: 25, beam(g, x0, x1, y, t) {
    // The crew walkway astronauts use: a steel deck with a handrail, a truss under it and a white hatch room at the rocket.
    g.fillStyle = INK; g.fillRect(x0, y - 1, x1 - x0, 8); g.fillStyle = '#c8d0dc'; g.fillRect(x0 + 2, y + 1, x1 - x0 - 2, 4); g.fillStyle = '#eef1f5'; g.fillRect(x0 + 2, y + 1, x1 - x0 - 2, 1.5);
    g.fillStyle = INK; g.fillRect(x0, y + 22, x1 - x0, 4);
    g.strokeStyle = '#6c7586'; g.lineWidth = 2; g.beginPath();
    for (let x = x0 + 2, k = 0; x < x1 - 10; x += 18, k++) { g.moveTo(x, y + 7); g.lineTo(x + 18, y + 22); g.moveTo(x + 18, y + 7); g.lineTo(x + 18, y + 22); } g.stroke();
    g.fillStyle = INK; g.fillRect(x0, y - 22, x1 - x0 - 24, 2.5); for (let x = x0 + 4; x < x1 - 26; x += 54) g.fillRect(x, y - 22, 2.5, 22);
    for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? INK : '#ffd23f'; g.fillRect(x0 + k * 6, y + 1, 6, 4); }
    g.fillStyle = INK; g.fillRect(x1 - 26, y - 30, 28, 32); g.fillStyle = '#f2f4f7'; g.fillRect(x1 - 24, y - 28, 24, 28); g.fillStyle = '#9fd8ef'; g.fillRect(x1 - 19, y - 22, 12, 9);
    g.fillStyle = Math.floor(t / 600) % 2 ? '#5cf2a6' : '#2f7a55'; g.fillRect(x1 - 5, y - 26, 3, 3);
  } },
  lighthouse: { x: 6, y: 26, beam(g, x0, x1, y) {
    // A pier gangway: planks, posts down to the water and rope rails swinging between them.
    g.fillStyle = INK; g.fillRect(x0, y - 1, x1 - x0, 7);
    for (let x = x0 + 1, k = 0; x < x1; x += 12, k++) { g.fillStyle = k % 2 ? '#c9a46e' : '#b8915a'; g.fillRect(x, y + 1, 11, 3); }
    const posts = []; for (let x = x0 + 4; x < x1 - 4; x += 70) posts.push(x); posts.push(x1 - 6);
    for (const x of posts) { g.fillStyle = INK; g.fillRect(x - 1, y - 18, 6, 48); g.fillStyle = '#8f6438'; g.fillRect(x, y - 17, 4, 46); g.fillStyle = '#f7f3ea'; g.fillRect(x, y - 17, 4, 4); }
    g.strokeStyle = '#d8c49a'; g.lineWidth = 2;
    for (let i = 0; i < posts.length - 1; i++) { const a = posts[i] + 2, b = posts[i + 1] + 2; g.beginPath(); g.moveTo(a, y - 14); g.quadraticCurveTo((a + b) / 2, y - 4, b, y - 14); g.stroke(); }
    g.fillStyle = 'rgba(74,144,200,.5)'; for (const x of posts) g.fillRect(x - 4, y + 28, 12, 2);
  } },
  ufo: { x: 0.5, y: 15, beam(g, x0, x1, y, t, st) {
    // A light bridge out of the saucer's rim: glowing, see-through, with light running along it.
    const on = st.working || st.needs;
    g.save(); g.shadowColor = '#4fd0ff'; g.shadowBlur = on ? 12 : 4;
    g.fillStyle = on ? 'rgba(120,220,255,.6)' : 'rgba(120,220,255,.35)'; g.fillRect(x0, y, x1 - x0, 11); g.restore();
    g.fillStyle = '#e8fbff'; g.fillRect(x0, y, x1 - x0, 2.5); g.fillStyle = 'rgba(40,150,210,.9)'; g.fillRect(x0, y + 9, x1 - x0, 2);
    g.fillStyle = 'rgba(255,255,255,.35)'; for (let x = x0 + 10; x < x1; x += 30) g.fillRect(x, y + 3, 2, 6);
    if (on) for (let k = 0; k < 3; k++) { const x = x1 - ((t / 6 + k * 140) % (x1 - x0)); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(x, y + 3, 22, 5); }
    g.fillStyle = INK; g.fillRect(x0 - 8, y - 4, 10, 19); g.fillStyle = '#9fe3f7'; g.fillRect(x0 - 6, y - 2, 6, 15); g.fillStyle = '#fff'; g.fillRect(x0 - 5, y, 2, 4);
  } },
  balloon: { x: 7.5, y: 29, beam(g, x0, x1, y, t) {
    // The tether rope from the basket to a stake, with little bunting flags under it.
    g.fillStyle = INK; g.fillRect(x0 - 6, y - 6, 8, 60); g.fillStyle = '#8f6438'; g.fillRect(x0 - 4, y - 4, 4, 56);
    g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y + 1); g.quadraticCurveTo((x0 + x1) / 2, y + 7, x1, y + 1); g.stroke();
    g.strokeStyle = '#d8c49a'; g.lineWidth = 2; g.stroke();
    const cols = ['#ff7a59', '#ffd23f', '#3e6fb0', '#fff4dc'];
    for (let x = x0 + 14, k = 0; x < x1 - 14; x += 22, k++) { const f = (x - x0) / (x1 - x0), sag = 4 * 6 * f * (1 - f) + 1, sw = Math.sin(t / 400 + k) * 1.5;
      g.fillStyle = INK; g.beginPath(); g.moveTo(x - 7, y + sag + 2); g.lineTo(x + 7, y + sag + 2); g.lineTo(x + sw, y + sag + 17); g.fill();
      g.fillStyle = cols[k % 4]; g.beginPath(); g.moveTo(x - 5, y + sag + 3); g.lineTo(x + 5, y + sag + 3); g.lineTo(x + sw, y + sag + 14); g.fill(); }
  } },
  windmill: { x: 4, y: 22, beam(g, x0, x1, y) {
    // The mill's gallery walkway, carried on out: timber deck, struts back to the tower, a blue-painted railing.
    g.fillStyle = INK; g.fillRect(x0, y - 1, x1 - x0, 8); g.fillStyle = '#8a5a30'; g.fillRect(x0 + 2, y + 1, x1 - x0 - 2, 4); g.fillStyle = '#a8703c'; g.fillRect(x0 + 2, y + 1, x1 - x0 - 2, 1.5);
    g.fillStyle = INK; g.fillRect(x0, y - 22, x1 - x0, 4); g.fillStyle = '#4f7fb0'; g.fillRect(x0 + 1, y - 21, x1 - x0 - 1, 2);
    for (let x = x0 + 2; x < x1; x += 16) { g.fillStyle = INK; g.fillRect(x, y - 19, 4, 19); g.fillStyle = '#fbf8f1'; g.fillRect(x + 1, y - 18, 2, 17); }
  } },
  treehouse: { x: 9.5, y: 25, beam(g, x0, x1, y, t, st) {
    // A branch growing out of the trunk: thick at the tree, thin at the tip, twigs and leaf clusters.
    g.fillStyle = INK; g.beginPath(); g.moveTo(x1 + 2, y - 3); g.lineTo(x0 + 6, y); g.lineTo(x0, y + 4); g.lineTo(x0 + 6, y + 7); g.lineTo(x1 + 2, y + 15); g.closePath(); g.fill();
    g.fillStyle = '#8a5a30'; g.beginPath(); g.moveTo(x1, y - 1); g.lineTo(x0 + 6, y + 1.5); g.lineTo(x0 + 3, y + 4); g.lineTo(x0 + 6, y + 5.5); g.lineTo(x1, y + 13); g.closePath(); g.fill();
    g.fillStyle = '#a8703c'; g.beginPath(); g.moveTo(x1, y - 1); g.lineTo(x0 + 6, y + 1.5); g.lineTo(x0 + 6, y + 3); g.lineTo(x1, y + 2); g.closePath(); g.fill();
    const rus = st.working ? Math.sin(t / 300) * 1.5 : 0;
    const leaf = (lx, ly, r) => { const blobs = [[0, 0, r], [-r * 0.9, r * 0.3, r * 0.75], [r * 0.9, r * 0.25, r * 0.7], [r * 0.2, -r * 0.7, r * 0.7]];
      g.fillStyle = INK; for (const [dx, dy, rr] of blobs) { g.beginPath(); g.arc(lx + dx, ly + dy, rr + 2, 0, 7); g.fill(); }
      for (const [dx, dy, rr] of blobs) { g.fillStyle = '#5e9e52'; g.beginPath(); g.arc(lx + dx, ly + dy, rr, 0, 7); g.fill(); }
      g.fillStyle = '#9bd47f'; for (const [dx, dy, rr] of blobs) g.fillRect(lx + dx - rr / 3, ly + dy - rr / 2, 3, 3); };
    g.strokeStyle = INK; g.lineWidth = 3;
    for (const [f, up] of [[0.25, 1], [0.55, -1], [0.8, 1]]) { const x = x0 + (x1 - x0) * f; g.beginPath(); g.moveTo(x, y + 5); g.lineTo(x - 14, y + 5 + up * 16); g.stroke(); leaf(x - 16 + rus, y + 5 + up * 22, 10); }
    leaf(x0 + 2 + rus, y + 2, 9);
  } },
};
