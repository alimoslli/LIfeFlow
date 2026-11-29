// Face crops: centre (cx, cy) and head height (hh) in source pixels.
const O = 'file:///workspace/LIfeFlow/public/hq/office/';
const F = {
  ali:    { src: O + 'penthouse.webp', w: 1440, h: 960, cx: 700, cy: 312, hh: 250 },
  victor: { src: O + 'assistant-working.webp', w: 960, h: 640, cx: 604, cy: 160, hh: 170 },
  chloe:  { src: O + 'marketing-working.webp', w: 960, h: 640, cx: 652, cy: 282, hh: 115 },
  rosa:   { src: O + 'support-working.webp', w: 960, h: 640, cx: 684, cy: 226, hh: 125 },
  nina:   { src: O + 'designer-working.webp', w: 960, h: 640, cx: 604, cy: 252, hh: 110 },
  sam:    { src: O + 'developer-working.webp', w: 960, h: 640, cx: 588, cy: 238, hh: 110 },
  sofia:  { src: O + 'ailab-working.webp', w: 960, h: 640, cx: 640, cy: 262, hh: 120 },
  daniel: { src: O + 'qa-working.webp', w: 960, h: 640, cx: 652, cy: 268, hh: 100 },
};
// returns inline style for a round avatar of size s
function face(key, s, fill = 0.78) {
  const f = F[key];
  const k = (s * fill) / f.hh;
  const bw = f.w * k, bh = f.h * k;
  const x = s / 2 - f.cx * k, y = s / 2 - f.cy * k;
  return `background-image:url('${f.src}');background-size:${bw.toFixed(1)}px ${bh.toFixed(1)}px;background-position:${x.toFixed(1)}px ${y.toFixed(1)}px;`;
}
module.exports = { F, face };
