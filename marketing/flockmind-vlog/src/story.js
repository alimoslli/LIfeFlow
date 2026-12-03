// The perch at a moment: which birds sit where, by the build-86 rules.
//   working birds first, in the order their chats first reported (chat 1 nearest the house), then nappers (most recent first);
//   (len - 14) / 50 spots (max 6); working chats that don't fit become the "+N" chip; re-spacing is instant (no sliding).
'use strict';
// cfg: { len: T => pt, starts: {id: t}, nappers: [id], needs: {id: [tLeave, tBack]}, trips: {id: t0}, done: {id: t}, moods: {id: T => mood}, helpers: {id: n}, offs }
function perchState(T, cfg) {
  const len = cfg.len(T);
  const away = (id) => { const n = cfg.needs?.[id]; return n && T >= n[0] && T < n[1]; };
  const working = Object.keys(cfg.starts).filter((id) => T >= cfg.starts[id]).sort((a, b) => cfg.starts[a] - cfg.starts[b]).filter((id) => !away(id));
  const nap = (cfg.nappers ?? []).filter((id) => !(cfg.starts[id] != null && T >= cfg.starts[id]));
  // nappers fill up to target = min(fits, max(4, ceil(fits * 0.75))) (Stage refresh, as in the film kit)
  const n = nFit(len), workShown = working.slice(0, n), target = Math.min(n, Math.max(4, Math.ceil(n * 0.75)));
  const shown = [...workShown, ...nap.slice(0, Math.max(0, target - workShown.length))], chip = working.length - workShown.length;
  const birds = shown.map((id, k) => {
    const isWork = working.includes(id), off = (cfg.offs?.[id] ?? k * 0.83);
    let mood = isWork ? workMood(T, off) : 'asleep', hop = 0;
    const st = cfg.starts[id];
    if (isWork && T - st < 2.5) { mood = 'onit'; hop = onitHop(T, st, off * 0.31); }
    if (cfg.moods?.[id]) mood = cfg.moods[id](T) ?? mood;
    const trip = cfg.trips?.[id]; const hidden = (trip != null && T >= trip && T < trip + 2.9) || !!cfg.hide?.[id]?.(T);
    return { id, mood, hop, x: spotXs(len, k, shown.length), hidden, dt: off };
  });
  return { len, birds, chip, working, shown: cfg.stub ? shownLen(T, cfg) : len };
}
// The perch as drawn: with no bird on it the app pulls it in to a 34-pt stub, and it eases 35% of the way to its wanted
// length every frame (the kit's Sim.step: wanted = perched.length ? perchLength : 34). Only used when cfg.stub is set.
const STUB = 34, SHOWN = new Map();
function shownLen(T, cfg) {
  const f = Math.max(0, Math.round(T * 30)); let c = SHOWN.get(cfg);
  if (!c) { c = [STUB]; SHOWN.set(cfg, c); }
  while (c.length <= f) {
    const t = c.length / 30, any = Object.keys(cfg.starts).some((id) => t >= cfg.starts[id]) || (cfg.nappers ?? []).length > 0;
    const want = any ? cfg.len(t) : STUB, prev = c[c.length - 1], next = prev + (want - prev) * 0.35;
    c.push(Math.abs(want - next) < 1 ? want : next);
  }
  return c[f];
}
// An egg trip (the kit's stepTrips): out 1.1 s on an eased arc rising 40, to its own spot over the nest (lane 0 over it,
// each next one 30 toward the perch and 6 higher); hover 0.7 s (bob sin(T*12)*2, the egg drops at 0.35 s); back 1.1 s.
// Returns the flying bird's feet, facing, and whether it still carries the egg. Birds fly "On it" (happy, flapping).
function eggTrip(T, t0, from, lane = 0) {
  const N = NEST(), to = { x: N.x - lane * 30, y: N.top - 2 - lane * 6 }, u = T - t0;
  const arc = (a, b, k) => { const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e - Math.sin(Math.PI * e) * 40 }; };
  if (u < 1.1) { const p = arc(from, to, u / 1.1); return { ...p, flip: to.x < from.x, egg: true }; }
  if (u < 1.8) { return { x: to.x, y: to.y - Math.sin(T * 12) * 2, flip: to.x < from.x, egg: u < 1.45 }; }
  const p = arc(to, from, (u - 1.8) / 1.1); return { ...p, flip: from.x < to.x, egg: false };
}
// lanes: each trip takes the lowest spot no other trip in the air is using when it starts
function tripLanes(trips) {
  const out = {}, list = Object.entries(trips).sort((a, b) => a[1] - b[1]);
  for (const [id, t0] of list) { const used = new Set(list.filter(([j, t]) => j !== id && t <= t0 && t0 < t + 2.9 && out[j] != null).map(([j]) => out[j])); let l = 0; while (used.has(l)) l++; out[id] = l; }
  return out;
}
function eggsLanded(T, trips) { return Object.values(trips).filter((t0) => T >= t0 + 1.45).length; }
