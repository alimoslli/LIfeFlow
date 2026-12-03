// syn C: two chats need him. The cardinal (Codex, Onboarding) comes out of the door to the middle; the sign drops;
// then the penguin (Claude Code, Streak API) waits 110 to its right. He taps the cardinal: its card; then "Take me there".
const ALL = { api: -30, onb: -29, tst: -28, wid: -27, syn: -26, pay: -25 };
const NCFG = { len: () => 340, starts: ALL, nappers: NAPPERS, needs: { onb: [1.0, 1e9], api: [3.4, 1e9] } };
const ROLL = (T, t0) => (T < t0 ? 0 : 1 - Math.pow(0.78, (T - t0) * 30));
const NEEDS_SIGN = { name: 'Onboarding', text: SIGN_LINES.ok + ' It was working on: Adding the onboarding screens.', c: bubbleLook('cardinal').ink };
const CLICK1 = 6.0, CLICK2 = 7.7;
function flyers(T, holdAt = 1e9) {
  const out = [];
  const tA = Math.min(T, holdAt);
  if (T >= 1.0) out.push({ id: 'onb', p: needsPos(tA, 1.0, 0) });
  if (T >= 3.4) out.push({ id: 'api', p: needsPos(T, 3.4, 1) });
  return out;
}
function nCursor(T) {
  const f = needsPos(CLICK1, 1.0, 0);
  const btn = { x: f.x - 116 + 10 + 48, y: f.y - 60 - 8 - 10 - 13 };
  return mouse(T, [[0, 1010, 760], [4.9, 1010, 760], [5.7, f.x - 2, f.y - 30], [CLICK1 + 0.3, f.x - 2, f.y - 30], [7.2, btn.x, btn.y], [9, btn.x, btn.y]]);
}
makeScreen({ TOTAL: 8.6, load: LOAD, draw(T) {
  claudeApp({ title: 'Reminders', sel: 'Reminders', chats: ['Fix sync after sleep', 'Streak API', 'Reminders', 'Home screen widget', 'Design tokens', 'App Store copy'].map((n) => ({ name: n, dot: n !== 'Reminders' })), convo: remindersConvo(-6, 1.25), T: T + 30 });
  const P = perchState(T, NCFG), cur = nCursor(T);
  drawFlock(T, P, { needs: T >= 1.0, sign: { roll: ROLL(T, 1.15), ...NEEDS_SIGN }, helpers: { wid: 1 }, eggs: 5, done: 17 });
  youBird(T, 'rem', 'Writing code');
  // the bird whose card is open is drawn last: its card stays on top of the other birds (its panel is ordered front)
  const fl = flyers(T, CLICK1).sort((a, b) => (a.id === 'onb' && T >= CLICK1) - (b.id === 'onb' && T >= CLICK1));
  for (const f of fl) {
    const cardOpen = f.id === 'onb' && T >= CLICK1;
    birdAt(CH[f.id].kind, 'needs', T, f.p.x, f.p.y, 48);
    // the card says what the sign says (never the question itself)
    if (cardOpen) card(f.p.x, f.p.y - 60, 'Onboarding', NEEDS_SIGN.text, 'cardinal', T > 7.0);
    else placard(f.p.x, f.p.y - 60 + 2, CH[f.id].name, 'Needs you', 'needs');
  }
  macCursor(cur.x, cur.y, (T > CLICK1 && T < CLICK1 + 0.12) || (T > CLICK2 && T < CLICK2 + 0.12) ? 0.5 : 0);
} });
