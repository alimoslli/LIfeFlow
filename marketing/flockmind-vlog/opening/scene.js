// The opening's timeline (Safari on the Flockmind website, Finder, the Mac's warning, Privacy & Security, the welcome): window.setT(t) puts the recreated Mac in its state at t seconds (30 fps renderer, see render.mjs).
// The welcome's buttons are pressed by the renderer at ACTIONS times (real clicks into the app's own page).
'use strict';
const $ = (id) => document.getElementById(id);
const SEG = { saf: [0, 2.4], fin: [2.4, 4.6], alr: [4.6, 5.9], set: [5.9, 8.0], flk: [8.0, 11.2] };
const TOTAL = 11.2;
// Start closes the welcome (kit A8). From CLOSED on, the frame is the desktop the vlog's "home" beat is drawn over
// (src/settle.js); the pointer is hidden there because settle.js draws its own.
const CLOSED = 10.95;
window.ACTIONS = [[8.45, 'Honey'], [8.85, 'Next'], [9.45, 'Add the plug-in'], [9.95, 'Next'], [10.4, 'Allow'], [10.85, 'Start']];
const MENUS = { saf: ['Safari', 'File', 'Edit', 'View', 'History', 'Bookmarks', 'Window', 'Help'], fin: ['Finder', 'File', 'Edit', 'View', 'Go', 'Window', 'Help'],
  set: ['System Settings', 'Edit', 'View', 'Window', 'Help'], flk: ['Flockmind'] };
const penguin = () => PerchBirds.birdSvg('penguin', 'still', 0, 0, true).replace('viewBox="0 0 68 30"', 'viewBox="3 4 20 26"');
const appIcon = (size = 64) => `<div class="appicon" style="width:${size}px;height:${size}px;border-radius:${size * 0.22}px">${penguin().replace('<svg', `<svg style="width:${size * 0.75}px;height:${size * 0.95}px"`)}</div>`;
document.querySelector('#alert .ai').innerHTML = appIcon(64);

// ---- the welcome: the app's own page from the film kit, as on a first-time Mac (the kit's own state handler)
const homes = [['honey', 'Honey', 'A cosy cabin; its chimney smokes while chats work'], ['rocket', 'Rocket', 'Its engine fires while a chat works'], ['lighthouse', 'Lighthouse', 'Its lamp sweeps when a chat needs you'], ['ufo', 'UFO', 'Its beam shines when a chat needs you'], ['balloon', 'Balloon', 'It lifts while chats work'], ['windmill', 'Windmill', 'Its sails turn while chats work'], ['treehouse', 'Treehouse', 'Its lantern glows while chats work']];
const S = { welcome: true, play: { murmurOut: false, bestToss: 0, bestStack: 0 }, summary: '0 done today', groups: [], home: 'honey',
  connect: [
    { key: 'claude', name: 'Claude Code', status: 'ready', note: 'Chats on this Mac already show up. Add the plug-in for tasks and "needs you".', action: 'Add the plug-in' },
    { key: 'usage', name: 'Usage limit', status: 'off', note: 'Warns you before you hit your Claude limit. Your own status line keeps showing as it does.', action: 'Turn on' },
    { key: 'codex', name: 'Codex', status: 'off', note: 'The app, the terminal and the editor extension.', action: 'Connect' },
    { key: 'cursor', name: 'Cursor', status: 'missing', note: 'Open Cursor once, then come back.' }],
  settings: { live: '', liveOk: false, hasKey: false, relay: '', sounds: true, autoDance: true, side: 'right', mode: 'box', home: 'honey', homes: homes.map(([key, name, note]) => ({ key, name, note })), follow: true, access: false, accessWhy: '', size: 'normal', shown: true, version: 'Flockmind 1.1', update: '' },
  birds: { kinds: [], eggsEver: 0, unlocked: false } };
const DONE = { claude: 'Chats on this Mac report tasks, helpers and when they need you.' };
const frame = $('welcome');
const push = () => { try { frame.contentWindow.perchNative(JSON.parse(JSON.stringify(S))); } catch (e) { /* not ready */ } };
window.__welcomeTell = (m) => {
  if (m.type === 'ready') { push(); window.__welcomeReady = true; }
  if (m.type === 'connect') { const c = S.connect.find((x) => x.key === m.key); if (c && DONE[m.key]) { c.status = 'connected'; c.note = DONE[m.key]; delete c.action; } push(); }
  if (m.type === 'fixAccess') { S.settings.access = true; push(); }
  if (m.type === 'home') { S.home = S.settings.home = m.home; }
};
window.loadWelcome = (doc) => { frame.srcdoc = doc; };

// ---- helpers
const show = (id, on) => { $(id).style.display = on ? 'block' : 'none'; };
const center = (el, dx = 0, dy = 0) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2 + dx, y: r.top + r.height / 2 + dy }; };
function inFrame(label) {
  const d = frame.contentDocument; if (!d) return null;
  const b = [...d.querySelectorAll('button')].find((x) => x.offsetParent && x.textContent.trim().replace(/\s+/g, ' ') === label); if (!b) return null;
  const r = b.getBoundingClientRect(), f = frame.getBoundingClientRect(); return { x: f.left + r.left + r.width / 2, y: f.top + r.top + r.height / 2 };
}
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
function path(t, keys) { // keys: [t, () => point]; eased with a slight curve, like a hand
  if (t <= keys[0][0]) return keys[0][1]();
  for (let i = 1; i < keys.length; i++) {
    const [t1, f1] = keys[i], [t0, f0] = keys[i - 1];
    if (t < t1) { const a = f0(), b = f1(), k = (t - t0) / (t1 - t0), e = ease(k), bend = Math.sin(Math.PI * k) * 0.05; return { x: a.x + (b.x - a.x) * e - (b.y - a.y) * bend, y: a.y + (b.y - a.y) * e + (b.x - a.x) * bend }; }
  }
  return keys[keys.length - 1][1]();
}
const P = (x, y) => () => ({ x, y });
let lastFlk = { x: 735, y: 520 };
// The website beat (scene t, shared with opening/site.mjs, which renders the page's frames with the same hover and press).
// The button's centre is where site.mjs measured it, in the page (16 + 254/2, 366 + 53/2), placed in the Safari window.
const SITE = { from: 0.25, hover: 0.95, down: 1.15, up: 1.25, fill: [1.35, 2.3], button: { x: 462 + 143, y: 34 + 52 + 392 } };
window.SITE = SITE;
// #site shows the page's frame for scene t (site.mjs wrote one per frame of the Safari beat; it holds on the last).
window.showSite = async (t) => { const img = $('site'), f = Math.min(72, Math.round(t * 30)), src = `/site/${f}`; if (img.dataset.f === src) return; img.dataset.f = src; img.src = src; await img.decode(); };
const fk = (label, fallback) => () => { const p = inFrame(label); if (p) lastFlk = p; return p ?? fallback ?? lastFlk; };

function setT(t) {
  const seg = Object.keys(SEG).find((k) => t >= SEG[k][0] && t < SEG[k][1]) ?? 'flk';
  $('menu').innerHTML = (MENUS[seg === 'alr' ? 'fin' : seg]).map((m, i) => (i ? `<span>${m}</span>` : `<b>${m}</b>`)).join('');
  $('bg2').style.opacity = seg === 'flk' ? 1 : 0; // the app is open from here: its icon is in the Dock, running
  show('safari', seg === 'saf'); show('finder', seg === 'fin' || seg === 'alr'); show('alert', seg === 'alr');
  show('settings', seg === 'set' || seg === 'flk'); show('touch', seg === 'set' && t >= 6.95); show('flock', seg === 'flk' && t < CLOSED);
  let p = { x: 1000, y: 620 }, down = false;
  if (seg === 'saf') {
    // The Flockmind website: the pointer comes to "Download for Mac" and presses it (the page's own hover and press, see
    // site.mjs SITE), then Safari's download ring fills as Flockmind.zip comes in (the link is the latest release's zip).
    p = path(t, [[0, P(930, 640)], [SITE.from, P(930, 640)], [SITE.hover + 0.05, () => SITE.button]]); down = t >= SITE.down && t < SITE.up;
    const k = Math.min(1, Math.max(0, (t - SITE.fill[0]) / (SITE.fill[1] - SITE.fill[0])));
    $('safari').querySelector('.dl').style.opacity = t >= SITE.up ? 1 : 0; $('dlring').setAttribute('stroke-dasharray', `${60 * k} 60`);
  }
  if (seg === 'fin' || seg === 'alr') {
    const inApps = seg === 'alr', unz = t >= 2.95 && !inApps, dropped = t >= 4.25;
    $('fTitle').textContent = inApps ? 'Applications' : 'Downloads';
    $('fApps').classList.toggle('sel', inApps); $('fDown').classList.toggle('sel', !inApps);
    const zipSel = t < 2.95 ? ' sel' : '';
    $('fGrid').innerHTML = inApps ? `<div class="icon sel"><div class="pic">${appIcon(64)}</div><span>Flockmind</span></div>`
      : `<div class="icon${zipSel}" id="zipI"><div class="pic"><div class="zip"></div></div><span>Flockmind.zip</span></div>` + (unz && !dropped ? `<div class="icon sel" id="appI"><div class="pic">${appIcon(64)}</div><span>Flockmind</span></div>` : '');
    const dragging = t >= 3.35 && t < 4.25;
    $('fApps').classList.toggle('drop', !inApps && t >= 3.95 && t < 4.3);
    if (seg === 'fin') {
      const zc = () => center(document.querySelector('#zipI .pic')), ac = () => ({ x: zc().x + 128, y: zc().y }), apps = () => center($('fApps'), -30, 0);
      p = path(t, [[2.4, zc], [2.6, zc], [3.0, zc], [3.3, ac], [3.35, ac], [4.15, apps]]);
      down = (t > 2.62 && t < 2.67) || (t > 2.72 && t < 2.77) || dragging;
      const gh = $('ghost'); gh.style.display = dragging ? 'block' : 'none';
      if (dragging) { gh.innerHTML = appIcon(64); gh.style.left = `${p.x - 30}px`; gh.style.top = `${p.y - 34}px`; }
    } else {
      $('ghost').style.display = 'none';
      p = path(t, [[4.6, P(820, 560)], [4.75, P(820, 560)], [5.35, () => center($('aDone'))]]); down = t > 5.45 && t < 5.55;
      $('aDone').classList.toggle('down', down);
    }
  } else $('ghost').style.display = 'none';
  if (seg === 'set') {
    p = path(t, [[5.9, P(760, 640)], [6.0, P(760, 640)], [6.65, () => center($('sOpen'))]]); down = t > 6.75 && t < 6.85;
    $('sOpen').classList.toggle('down', down);
    const k = Math.min(1, Math.max(0, (t - 7.4) / 0.4)); $('fp').style.background = `rgba(255,90,122,${0.18 * k})`;
    if (t >= 6.95) p = { x: p.x, y: p.y };
  }
  if (seg === 'flk') {
    p = path(t, [[8.0, P(760, 620)], [8.1, P(760, 620)], [8.4, fk('Honey')], [8.8, fk('Next')], [9.4, fk('Add the plug-in')], [9.9, fk('Next')], [10.35, fk('Allow')], [10.8, fk('Start')]]);
    down = window.ACTIONS.some(([a]) => t > a - 0.03 && t < a + 0.07);
  }
  const ptr = $('ptr'); ptr.style.visibility = t >= CLOSED ? 'hidden' : 'visible'; ptr.style.transform = `translate(${p.x}px, ${p.y}px) scale(${down ? 0.9 : 1})`; ptr.style.transformOrigin = '0 0';
}
window.setT = setT; window.TOTAL = TOTAL;
