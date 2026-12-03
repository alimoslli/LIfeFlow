// syn B: the morning. No other chats yet this week, so the perch is the 34-pt stub (the kit's rule) until the first chat
// starts; then chats start one per beat and each new bird is added (1, 2, 3, 4: never a swap). The 5th and 6th become
// "+1", "+2"; he drags the perch longer and they pop in. Then the Sync fix duck (a Claude chat) sends a helper: one chick
// (with six birds the perch is crowded, so only one fits). He points at it ("Sent a helper: Run tests"), then at the Widget parrot next to it.
const MCFG = { len: (T) => T < 8.9 ? 240 : T < 10.5 ? 240 + 100 * ease(seg(T, 8.9, 10.5)) : 340, stub: true,
  starts: { api: 2.0, onb: 3.45, tst: 4.9, wid: 6.35, syn: 8.0, pay: 8.4 }, nappers: [] };
const HELPER_AT = 11.1; // the duck's helper chick pops out
const ON_SYN = [12.0, 14.0], ON_WID = [14.45, 15.9];
const MCUR = [[0, 980, 640], [7.9, 960, 560], [8.7, 1185, 332], [8.9, 1185, 332], [10.5, 1085, 332], [10.9, 1085, 332]];
function mCursor(T) {
  if (T < 10.9) { if (T >= 8.9 && T <= 10.5) { const G = homeGeo(HOME, MCFG.len(T)); return { x: G.x0W + 6, y: 332, press: 1 }; } return mouse(T, MCUR); }
  const P = perchState(T, MCFG), bx = (id) => P.birds.find((b) => b.id === id)?.x ?? 1300;
  // moves between birds go under the perch, so no other bird's placard flashes up on the way
  return mouse(T, [[10.9, 1085, 332], [11.4, 1150, 410], [ON_SYN[0], bx('syn'), PERCH_Y - 14], [ON_SYN[1], bx('syn'), PERCH_Y - 14], [14.25, bx('syn') + 27, 402],
    [ON_WID[0], bx('wid'), PERCH_Y - 16], [ON_WID[1], bx('wid'), PERCH_Y - 16], [16.2, bx('wid') - 10, 420], [17.0, 1010, 760]]);
}
const OFF = 0.7; // the clip starts 0.7 s before its own T 0, so shot 2 (the clip's first 2.5 s) ends before the first bird
makeScreen({ TOTAL: 24 + OFF, load: LOAD, draw(T0) {
  const T = T0 - OFF;
  const chats = ['Reminders', 'Home screen widget', 'Design tokens', 'App Store copy'];
  if (T >= 7.7) chats.unshift('Fix sync after sleep'); if (T >= 1.7) chats.unshift('Streak API');
  claudeApp({ title: 'Reminders', sel: 'Reminders', chats: chats.map((n) => ({ name: n, dot: n === 'Streak API' || n === 'Fix sync after sleep' })), convo: remindersConvo(0.6, 1.25), T });
  const P = perchState(T, MCFG), cur = mCursor(T);
  drawFlock(T, P, { cursor: cur, helpers: { syn: T >= HELPER_AT ? 1 : 0 }, words: { syn: T >= HELPER_AT ? 'Sent a helper: Run tests' : 'Writing code', wid: 'Writing code' }, eggs: 5, done: 17 });
  youBird(T, 'rem', 'Writing code');
  macCursor(cur.x, cur.y);
} });
