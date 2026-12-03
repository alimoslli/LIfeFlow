// Layers for cleaning rec3 (real eggs and nest): f0 = the made-up Claude app without Flockmind; f1 = the "You" placard;
// f2 = the "Done today" list (film kit v1.1.95) where the app now opens it: under the home. f1 and f2 are on transparent.
const DONE = [
  ['Finished the onboarding screens', 'onb', '5:42 PM'], ['Wrote the streak endpoint', 'api', '5:40 PM'], ['Ran the test suite, all green', 'tst', '5:31 PM'],
  ['Built the medium widget', 'wid', '5:31 PM'], ['Fixed sync after sleep', 'syn', '5:30 PM'], ['Drafted the paywall copy', 'pay', '5:12 PM'],
  ['A helper checked the icons', 'ico', '4:58 PM'], ['Added quiet hours', 'rem', '4:51 PM']];
// The kit's drawNestList: 300 wide, 44 + 38 per row + 10; #2a2433 outline r10 around #fffaf0 r8; "Done today" 13 bold,
// "tap to close" 10.5 #8792a2; rows: tinted egg, task 12.5/500, time 10.5 right, chat name 10.5/600 in the bird's ink.
function doneList(x0, y0) {
  const P = (v) => X(v), w = 300, h = 44 + 38 * DONE.length + 10, txt = (t, x, y, size, weight, c, right = false) => { g.font = `${weight} ${P(size)}px Inter`; g.fillStyle = c; g.textBaseline = 'top'; g.textAlign = right ? 'right' : 'left'; g.fillText(t, x0 + P(x), y0 + P(y)); g.textAlign = 'left'; };
  g.fillStyle = '#2a2433'; rrect(x0 + P(1), y0 + P(1), P(w - 2), P(h - 2), P(10)); g.fill(); g.fillStyle = '#fffaf0'; rrect(x0 + P(3), y0 + P(3), P(w - 6), P(h - 6), P(8)); g.fill();
  txt('Done today', 14, 12, 13, 700, '#2a2433'); txt('tap to close', w - 14, 15, 10.5, 400, '#8792a2', true);
  DONE.forEach(([task, id, time], i) => {
    const iy = 40 + i * 38, look = bubbleLook(CH[id].kind);
    nestEgg(x0 / PT + 14, y0 / PT + iy + 5, look.bg);
    txt(time, w - 14, iy + 4, 10.5, 400, '#8792a2', true);
    txt(task, 28, iy + 2, 12.5, 500, '#2a2433');
    txt(CH[id].name, 28, iy + 19, 10.5, 600, look.ink);
  });
}
// It opens under the home (the kit's Stage.toggleNestList): its top 8 under the "21 done" badge (badge bottom 814 px in
// rec3), its right edge at the screen's right edge minus 8 pt, so it never covers the birds.
const LIST_XY = [2940 - 16 - 600, 814 + 16];
makeScreen({ TOTAL: 0.2, load: LOAD, draw(T) {
  const f = Math.round(T * 30);
  if (f === 0) { claudeApp({ title: 'Reminders', sel: 'Reminders', chats: ['Fix sync after sleep', 'Streak API', 'Reminders', 'Home screen widget', 'Design tokens', 'App Store copy'].map((n) => ({ name: n, dot: n === 'Streak API' })), convo: remindersConvo(-30, 1.25).filter((b) => b.kind !== 'status').concat([{ at: -1, kind: 'p', text: 'All 52 tests pass. Quiet hours and the follow-up reminder are in; nothing needed from you.' }]), T: 60 }); return; }
  g.clearRect(0, 0, W, H);
  if (f === 1) placard(735, 478, 'You · Reminders', 'Your turn');
  if (f === 2) doneList(LIST_XY[0], LIST_XY[1]);
} });
