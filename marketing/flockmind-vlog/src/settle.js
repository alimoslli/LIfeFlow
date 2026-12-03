// syn F: the hand-off after the welcome (film kit A8, "Click Start, close the window: the home is on the edge of the
// screen"). Start closes the welcome; the desktop behind it is the opening's own frame (opening/scene.js at t >= 10.95,
// saved as plates/op_desktop.png). The home Ali picked (Honey) sits on the right edge. The welcome said "No chats this
// week yet", so nothing is perched: the app pulls the perch in to its 34-pt stub (the kit's Sim.step), no sign hangs under
// it, the lantern is off (nothing working) and the nest says "0 done". A calm beat; nothing else happens.
const START_PT = { x: 953, y: 571 }; // where the pointer pressed Start (opening still t10.84)
makeScreen({ TOTAL: 2.5, load: () => loadImg('desk', '/w/plates/op_desktop.png'), draw(T) {
  g.drawImage(IMG.desk, 0, 0);
  g.save(); g.globalAlpha = ease(clamp((T - 0.05) / 0.25)); // the home's window comes up as the welcome goes
  perchScene({ home: 'honey', perchLen: 34, working: false, needs: false, n: 1, birds: [], scroll: false });
  nest(0, 0);
  g.restore();
  macCursor(START_PT.x, START_PT.y);
} });
