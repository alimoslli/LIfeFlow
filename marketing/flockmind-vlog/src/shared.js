// Plates and the day's settings shared by the synthetic clips.
'use strict';
const NAPPERS = ['n1', 'n2', 'n3', 'n4'];
const LOAD = () => Promise.all([loadImg('claude', '/w/plates/claude_base.png'), loadImg('gst', '/w/plates/g_sticker.png'), loadImg('codex', '/w/plates/codex_neutral.png')]);
const HOVER_WORDS = { api: 'Writing code', onb: 'Adding onboarding', tst: 'Run the test suite', wid: 'Writing code', syn: 'Writing code', pay: 'Writing code' };
function hoveredBird(P, cur) { // the bird under the pointer
  for (const b of P.birds) if (!b.hidden && Math.abs(b.x - cur.x) < 16 && cur.y > PERCH_Y - 42 && cur.y < PERCH_Y + 2) return b;
  return null;
}
function drawFlock(T, P, o = {}) {
  drawPerch(P.shown ?? P.len, P.birds.map((b) => ({ ...b, helpers: o.helpers?.[b.id] ?? 0 })), { working: P.working.length > 0, needs: o.needs, sign: o.sign, scroll: o.scroll ?? true });
  plusChip(P.len, P.chip);
  nest(o.eggs ?? 5, o.done ?? 17);
  if (o.cursor) { const hb = hoveredBird(P, o.cursor); if (hb) placard(hb.x, PERCH_Y - 40 - (hb.hop ?? 0), CH[hb.id].name, o.words?.[hb.id] ?? HOVER_WORDS[hb.id] ?? 'Writing code'); }
}
