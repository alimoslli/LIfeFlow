// Calibration: the treehouse perch with two napping birds and the nest, drawn by the app's code, on transparent.
const PL = { len: 120 };
makeScreen({ TOTAL: 1, draw(T) {
  g.clearRect(0, 0, W, H);
  perchScene({ home: 'treehouse', perchLen: PL.len, working: false, needs: false, n: 2, birds: [
    { kind: 'turkey', mood: 'asleep', slot: 0 }, { kind: 'cardinal', mood: 'asleep', slot: 1 } ] });
} });
