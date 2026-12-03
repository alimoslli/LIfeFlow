// The Codex app (ChatGPT for Mac, Codex tab) for the made-up project, over the cleaned window with a neutral menu bar and Dock (plates/codex_neutral.png).
'use strict';
const CX = { text: '#ececec', dim: '#8f8f8f', sel: '#292929', user: '#1f3b6e', card: '#212121', line: '#363636', mono: '#151515' };
const CODEX_CHATS = ['Onboarding screens', 'Paywall copy', 'Settings screen', 'Dark mode colours', 'Habit icons', 'Push notification setup', 'Widget sizes', 'App Store screenshots', 'Streak freeze idea', 'Empty states', 'Calendar heatmap', 'Weekly summary email', 'Import from CSV', 'Haptics pass', 'Accessibility labels', 'Release checklist'];

// st: { T, approveAt, pressAt, menu: text|null }
function codexApp(st) {
  g.drawImage(IMG.codex, 0, 0);
  g.textBaseline = 'middle';
  g.font = SF(26, 500); g.fillStyle = '#f2f2f2'; g.fillText('Onboarding screens', 839, 113);
  g.font = SF(27, 400); g.fillStyle = CX.text; g.fillText('Streaky roadmap', 215, 431);
  CODEX_CHATS.forEach((c, k) => {
    const y = 684 + k * 62; if (y > 1745) return;
    if (k === 0) { g.fillStyle = CX.sel; rrect(198, y - 30, 572, 59, 12); g.fill(); }
    g.font = SF(27, 400); g.fillStyle = CX.text; g.fillText(c, 215, y);
  });
  g.fillStyle = '#1f8a70'; g.beginPath(); g.arc(129, 1713, 22, 0, 7); g.fill(); g.font = SF(20, 600); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText('S', 129, 1714); g.textAlign = 'left';
  // conversation
  const x = 1139, T = st.T, approved = T >= st.approveAt;
  g.save(); g.beginPath(); g.rect(818, 150, 2112, 1370); g.clip(); g.textBaseline = 'alphabetic';
  const lift = approved ? Math.min(1, (T - st.approveAt) / 0.35) * 0 : 0;
  let y = 560 - lift;
  g.fillStyle = CX.user; rrect(1590, y, 1019, 152, 30); g.fill(); g.font = SF(28, 400); g.fillStyle = '#ffffff';
  ['Build the three onboarding screens from my notes: welcome,', 'pick your habits, and a reminder time. Swipe between them.'].forEach((l, k) => g.fillText(l, 1622, y + 60 + k * 46));
  y += 230;
  g.font = SF(28, 400); g.fillStyle = CX.dim; g.fillText('Worked for 6m 41s', x, y); chevronRight(x + g.measureText('Worked for 6m 41s').width + 20, y - 9, 7, CX.dim);
  y += 64; g.fillStyle = CX.text;
  for (const l of ['The three screens are in app/onboarding/: Welcome, PickHabits and ReminderTime, with a', 'progress dots row and a Skip link. For the swipe animation and a light tap on "Next" I need', 'two packages, so I\'m asking before I install them.']) { g.fillText(l, x, y); y += 46; }
  y += 40;
  // the approval prompt (in the conversation, as Codex shows it)
  const cy = y, ch = approved ? 92 : 330;
  g.fillStyle = CX.card; rrect(x, cy, 1470, ch, 24); g.fill(); g.strokeStyle = CX.line; g.lineWidth = 2; rrect(x + 1, cy + 1, 1468, ch - 2, 23); g.stroke();
  if (!approved) {
    g.font = SF(28, 600); g.fillStyle = '#f4f4f4'; g.fillText('Run this command?', x + 36, cy + 62);
    g.fillStyle = CX.mono; rrect(x + 36, cy + 92, 1398, 74, 14); g.fill();
    g.font = '400 26px "JetBrains Mono"'; g.fillStyle = '#d6d6d6'; g.fillText('npx expo install lottie-react-native expo-haptics', x + 62, cy + 139);
    g.font = SF(26, 400); g.fillStyle = CX.dim; g.fillText('Adds 2 packages to package.json', x + 36, cy + 222);
    const press = st.pressAt != null && T >= st.pressAt && T < st.approveAt;
    // buttons: Deny (ghost) and Approve (white)
    g.font = SF(27, 600); const aw = g.measureText('Approve').width + 64, dw = g.measureText('Deny').width + 64, by = cy + 248, bh = 58;
    const ax = x + 1470 - 36 - aw, dx = ax - 18 - dw;
    g.strokeStyle = '#4a4a4a'; g.lineWidth = 2; rrect(dx, by, dw, bh, 29); g.stroke(); g.fillStyle = '#e8e8e8'; g.fillText('Deny', dx + 32, by + 38);
    g.fillStyle = press ? '#d4d4d4' : '#f5f5f5'; rrect(ax, by, aw, bh, 29); g.fill(); g.fillStyle = '#111'; g.fillText('Approve', ax + 32, by + 38);
    st.btn = { x: (ax + aw / 2) / 2, y: (by + bh / 2) / 2 };
  } else {
    g.font = SF(27, 400); g.fillStyle = '#7fcf95'; g.fillText('✓', x + 36, cy + 56); g.fillStyle = CX.dim; g.fillText('Ran  npx expo install lottie-react-native expo-haptics', x + 76, cy + 56);
    let yy = cy + ch + 70; const k = T - st.approveAt - 0.6;
    if (k > 0) {
      const text = 'Installed both. Wiring the swipe animation into Welcome and the tap feedback into the Next button now.';
      const n = Math.floor(k * 75); g.font = SF(28, 400); g.fillStyle = CX.text; const ls = wrapWords(text, 1470, SF(28)); let left = n;
      ls.forEach((l, i) => { if (left <= 0) return; g.fillText(l.slice(0, left), x, yy + i * 46); left -= l.length + 1; });
      if (k > 1.6) { g.fillStyle = CX.dim; g.fillText('Working  ' + Math.floor(3 + (k - 1.6)) + 's', x, yy + ls.length * 46 + 40); }
    }
  }
  g.restore();
  if (st.menu) menuItem(st.menu, st.menuKind ?? 'cardinal', st.T);
}
// Flockmind's menu-bar item: the open chat's bird, 18 pt tall, then " 1 needs you" / " N" (white, 13 pt).
function menuItem(text, kind, T) {
  g.save(); g.font = SF(26, 500); g.textBaseline = 'middle'; const tw = g.measureText(text).width, right = 2512, y = 32; // left of the battery (plates.py: extras start at x 2540)
  g.fillStyle = '#ffffff'; g.fillText(text, right - tw, y + 1);
  const U = X(18) / 26; const im = birdImage(kind, 'still', 0, 0, 0, U, [-1, -1, 30, 31]);
  if (im) { g.imageSmoothingEnabled = false; g.drawImage(im, Math.round(right - tw - 10 - 22 * U), Math.round(y - 15 * U)); }
  g.restore();
}
