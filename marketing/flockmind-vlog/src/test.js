makeScreen({ TOTAL: 1, async load() { await Promise.all([loadImg('claude', '/w/plates/claude_base.png'), loadImg('gst', '/w/plates/g_sticker.png')]); },
  draw(T) {
    claudeApp({ title: 'Reminders', sel: 'Reminders', chats: CLAUDE_CHATS.map((n, k) => ({ name: n, dot: k === 1 })), convo: remindersConvo(0), T: T + 14 });
    const len = 240, ids = ['api', 'onb', 'n1', 'n2'];
    drawPerch(len, ids.map((id, k) => ({ id, mood: k < 2 ? 'working' : 'asleep', x: spotX(len, k) })), { working: true });
    nest(5, 23);
    placard(spotX(len, 0), PERCH_Y - 40, 'Streak API', 'Writing code');
    youBird(T, 'rem', 'Writing code');
    const p = needsPos(2, 0, 0); birdAt('cardinal', 'needs', T, p.x, p.y, 48); placard(p.x, p.y - 60, 'Onboarding', 'Needs you', 'needs');
    card(p.x + 200, p.y - 60, 'Onboarding', 'Okay to install 2 packages: lottie-react-native and expo-haptics?', '#d8322f');
    macCursor(900, 500);
  } });
