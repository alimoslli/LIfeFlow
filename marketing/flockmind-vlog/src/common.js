// Shared helpers for the synthetic screen timelines (2940x1912 px; 1 pt = 2 px; Flockmind "Normal": 1 app pt = 1 pt).
'use strict';
const IMG = {};
function loadImg(key, url) { return new Promise((r) => { const im = new Image(); im.onload = () => { IMG[key] = im; r(); }; im.onerror = () => { console.error('missing ' + url); r(); }; im.src = url; }); }
function makeScreen(TL) {
  window.FILM = {
    FPS, frames: Math.round(TL.TOTAL * FPS), TOTAL: TL.TOTAL,
    async ready() {
      await Promise.all(['700 50px Inter', '600 50px Inter', '500 50px Inter', '400 50px Inter', '800 20px Inter', '400 20px "JetBrains Mono"', '700 11px Silkscreen', '26px VT323'].map((f) => document.fonts.load(f)));
      await (TL.load?.() ?? Promise.resolve());
      return { frames: this.frames, total: TL.TOTAL, meta: TL.meta ?? {} };
    },
    async frame(f, type = 'png') {
      for (let k = 0; k < 8; k++) { PENDING = []; const T = f / FPS; NOW = T * 1000; g = OUT; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none'; TL.draw(T); if (!PENDING.length) break; await Promise.all(PENDING); }
      return type === 'jpeg' ? cv.toDataURL('image/jpeg', 0.95) : cv.toDataURL('image/png');
    },
  };
}
