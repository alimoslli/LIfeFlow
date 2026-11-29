const FONTS = 'file:///workspace/LIfeFlow/docs/design/2026-11-29-headquarters-platform/fonts/';
const O = 'file:///workspace/LIfeFlow/public/hq/office/';
const MARK = 'file:///workspace/LIfeFlow/public/brand/lifeflow-mark-transparent-512.png';
const css = `
@font-face{font-family:Fraunces;src:url('${FONTS}fraunces-latin-600-normal.woff2') format('woff2');font-weight:600}
@font-face{font-family:Geist;src:url('${FONTS}geist-latin.woff2') format('woff2');font-weight:100 900}
:root{
  --paper:#f3efe6; --sheet:#fffdf8; --ink:#191c19; --ink2:#454a44; --muted:#878a81; --faint:#b9b9ae;
  --rule:rgba(25,28,25,.08); --night:#0d1311; --sun:#f5a524; --sunInk:#9a5b00;
  --moss:#dfe6d6; --mossInk:#3e5639; --walnut:#ecdfcd; --walnutInk:#6d4b2a; --dusk:#dbe1ea; --duskInk:#344863;
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1440px;height:900px;overflow:hidden}
body{background:var(--paper);color:var(--ink);font-family:Geist,system-ui,sans-serif;font-size:14px;line-height:1.45;
  -webkit-font-smoothing:antialiased;font-feature-settings:"ss01","tnum" 0}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.num{font-variant-numeric:tabular-nums}
.av{border-radius:50%;flex:none;background-color:#ddd}
.mono{display:grid;place-items:center;font-family:Fraunces,serif;font-weight:600;border-radius:50%;flex:none}
.t-moss{background:var(--moss);color:var(--mossInk)} .t-walnut{background:var(--walnut);color:var(--walnutInk)} .t-dusk{background:var(--dusk);color:var(--duskInk)}
`;
module.exports = { css, O, MARK };
