// syn B: the morning. Four nappers; chats start one after another; "+2"; he drags the perch longer; he points at birds.
const MCFG = { len: (T) => T < 8.6 ? 240 : T < 10.2 ? 240 + 100 * ease(seg(T, 8.6, 10.2)) : 340,
  starts: { api: 2.0, onb: 3.2, tst: 4.4, wid: 5.6, syn: 6.8, pay: 7.6 }, nappers: ['n1', 'n2', 'n3', 'n4'],
  moods: { syn: (T) => (T > 11.5 ? 'thinking' : null) } };
const MCUR = [[0, 980, 640], [7.6, 960, 560], [8.4, 1185 - 0, 332], [8.6, 1185, 332], [10.2, 1085, 332], [10.6, 1085, 332]];
function mCursor(T) {
  if (T < 10.6) { if (T >= 8.6 && T <= 10.2) { const G = homeGeo(HOME, MCFG.len(T)); return { x: G.x0W + 6, y: 332, press: 1 }; } return mouse(T, MCUR); }
  const P = perchState(T, MCFG), bx = (id) => P.birds.find((b) => b.id === id)?.x ?? 1300;
  return mouse(T, [[10.6, 1085, 332], [11.2, bx('api'), PERCH_Y - 14], [12.4, bx('api'), PERCH_Y - 14], [13.0, bx('tst'), PERCH_Y - 18], [14.2, bx('tst'), PERCH_Y - 18], [15.4, 1010, 760]]);
}
makeScreen({ TOTAL: 22, load: LOAD, draw(T) {
  const chats = ['Reminders', 'Home screen widget', 'Design tokens', 'App Store copy'];
  if (T >= 6.3) chats.unshift('Fix sync after sleep'); if (T >= 1.5) chats.unshift('Streak API');
  claudeApp({ title: 'Reminders', sel: 'Reminders', chats: chats.map((n) => ({ name: n, dot: n === 'Streak API' || n === 'Fix sync after sleep' })), convo: remindersConvo(0.6, 1.25), T });
  const P = perchState(T, MCFG), cur = mCursor(T);
  drawFlock(T, P, { cursor: cur, helpers: { wid: T > 9 ? 1 : 0 }, eggs: 5, done: 17 });
  youBird(T, 'rem', 'Writing code');
  macCursor(cur.x, cur.y);
} });
