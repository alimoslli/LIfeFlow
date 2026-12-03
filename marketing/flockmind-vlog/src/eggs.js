// syn E: three chats finish close together: three birds fly to the nest at once, each egg lands, the badge counts up.
const TRIPS = { tst: 0.5, wid: 0.9, syn: 1.4, pay: 3.6 };
const ECFG = { len: () => 340, starts: { api: -30, onb: -29, tst: -28, wid: -27, syn: -26, pay: -25 }, trips: TRIPS,
  moods: Object.fromEntries(Object.entries(TRIPS).map(([id, t]) => [id, (T) => (T >= t + 2.9 ? 'done' : null)])) };
makeScreen({ TOTAL: 7.0, load: LOAD, draw(T) {
  claudeApp({ title: 'Reminders', sel: 'Reminders', chats: ['Fix sync after sleep', 'Streak API', 'Reminders', 'Home screen widget', 'Design tokens', 'App Store copy'].map((n) => ({ name: n, dot: n !== 'Reminders' })), convo: remindersConvo(-14, 1.25), T: T + 50 });
  const P = perchState(T, ECFG), landed = eggsLanded(T, TRIPS);
  drawFlock(T, P, { scroll: true, eggs: 5, done: 17 + landed, helpers: { syn: T < 1.4 ? 1 : 0 } });
  youBird(T, 'rem', 'Writing code');
  const LANE = tripLanes(TRIPS);
  for (const [id, t0] of Object.entries(TRIPS)) {
    if (T < t0 || T >= t0 + 2.9) continue;
    const b0 = perchState(t0 - 0.01, ECFG).birds.find((b) => b.id === id); if (!b0) continue;
    const p = eggTrip(T, t0, { x: b0.x, y: PERCH_Y + 1 }, LANE[id]);
    birdAt(CH[id].kind, 'onit', T + t0, p.x, p.y, 32, p.flip);
    if (p.egg) nestEgg(p.x - 3, p.y + 1);
  }
} });
