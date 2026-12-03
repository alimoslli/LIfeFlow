// syn D: "Take me there" (film kit v1.1.95, shot "go" then "back"): the Space slides from the fullscreen Claude app to
// Codex. The tapped bird (cardinal, Onboarding) is now your open chat's bird: it glides down to Codex's chat box and says
// "Your turn". Your old bird (flamingo, Reminders) flies home to the perch. The penguin glides 110 left into the middle and
// the sign switches to its words; the menu bar shows the cardinal and "1 needs you". He clicks Approve in Codex (he answers
// in the app; no bird approves anything); the chat gets back to work: "On it!", then the laptop, by the chat box.
const DCFG = { len: () => 340, starts: { api: -30, onb: -29, tst: -28, wid: -27, syn: -26, pay: -25, rem: -24 }, nappers: NAPPERS,
  needs: { onb: [-5, 1e9], api: [-2.6, 1e9] }, hide: { rem: (T) => T < remHome(T).land } };
const SLIDE = [0.05, 0.6], APPROVE = 2.55, WORK = 2.95, NEEDS_T0 = 7.95; // codexclip T=0 is needs.js T=7.95
const API_SIGN = { name: 'Streak API', text: SIGN_LINES.q + ' It was working on: Writing the streak endpoint.', c: bubbleLook('penguin').ink };
// a flyer moves 14% of the way to its target each frame (30 fps)
function glide(T, start, target, until = 1e9) {
  const p = { ...start }; const n = Math.floor(Math.min(T, until) * 30);
  for (let i = 0; i < n; i++) { const q = target(i / 30); p.x += (q.x - p.x) * 0.14; p.y += (q.y - p.y) * 0.14; }
  return p;
}
const ONB_FROM = needsPos(6.0, 1.0, 0); // where it held still while its card was open
const onbBusy = (T) => T >= WORK;
const onbTarget = (t) => ({ x: onbBusy(t) ? youX(t, CHATBOX.codex, true) : CHATBOX.codex.x, y: CHATBOX.codex.y });
const REM_FROM = { x: youX(NEEDS_T0, CHATBOX.claude, true), y: CHATBOX.claude.y };
let REM_LAND = null;
function remSpot() { const P = perchState(10, { ...DCFG, hide: {} }); return { x: P.birds.find((b) => b.id === 'rem').x, y: PERCH_Y + 1 }; }
function remHome(T) { // flies home to its spot; lands within 6 pt or after 3 s
  if (REM_LAND == null) { const s = remSpot(); let p = { ...REM_FROM }, i = 0; for (; i < 90; i++) { if (Math.hypot(s.x - p.x, s.y - p.y) < 6) break; p.x += (s.x - p.x) * 0.14; p.y += (s.y - p.y) * 0.14; } REM_LAND = i / 30; }
  const s = remSpot();
  return { p: glide(T, REM_FROM, () => s), land: REM_LAND };
}
let BTN = null;
function dCursor(T, st) { if (st.btn) BTN = st.btn; const b = BTN ?? { x: 1243, y: 499.5 }; return mouse(T, [[0, 702, 207], [0.7, 702, 207], [1.9, b.x, b.y], [9, b.x, b.y]]); }
makeScreen({ TOTAL: 6.5, load: LOAD, draw(T) {
  const k = ease(seg(T, SLIDE[0], SLIDE[1]));
  const st = { T, approveAt: APPROVE, pressAt: APPROVE - 0.14, menu: T > 0.45 ? ' 1 needs you' : null, menuKind: 'cardinal' };
  if (k < 1) { g.save(); g.translate(-k * W, 0); claudeApp({ title: 'Reminders', sel: 'Reminders', chats: ['Fix sync after sleep', 'Streak API', 'Reminders', 'Home screen widget', 'Design tokens', 'App Store copy'].map((n) => ({ name: n, dot: n !== 'Reminders' })), convo: remindersConvo(-6, 1.25), T: T + 38.6 }); g.restore(); }
  if (k > 0) { g.save(); g.translate((1 - k) * W, 0); codexApp(st); g.restore(); } else codexApp({ ...st, menu: null });
  const P = perchState(T, DCFG);
  drawFlock(T, P, { needs: true, sign: { roll: 1, ...(T < 0.3 ? { name: 'Onboarding', text: SIGN_LINES.ok + ' It was working on: Adding the onboarding screens.', c: bubbleLook('cardinal').ink } : API_SIGN) }, helpers: { syn: 1 }, eggs: 5, done: 17 });
  // Flockmind's birds stay on screen through the Space change (they are its own panels)
  const r = remHome(T);
  if (T < r.land) birdAt('flamingo', 'onit', T, r.p.x, r.p.y, 48, r.p.x > REM_FROM.x);
  const a0 = needsPos(T + 10, 3.4, 1), a = { x: a0.x - 110 * (1 - Math.pow(0.86, Math.max(0, (T - 0.1) * 30))), y: a0.y };
  birdAt('penguin', 'needs', T, a.x, a.y, 48); placard(a.x, a.y - 58, 'Streak API', 'Needs you', 'needs');
  const c = glide(T, ONB_FROM, onbTarget), on = T >= WORK && T < WORK + 2.5;
  youBird(T, 'onb', T < WORK ? 'Your turn' : on ? 'On it!' : 'Writing code', { x: c.x, y: c.y, mood: T < WORK ? 'waiting' : on ? 'onit' : workMood(T, 0.4) });
  const cur = dCursor(T, st); macCursor(cur.x, cur.y, T > APPROVE - 0.14 && T < APPROVE ? 0.5 : 0);
} });
