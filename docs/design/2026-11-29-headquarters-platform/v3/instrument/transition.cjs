const { css, O } = require('./base.cjs');
const D = 'file://' + __dirname + '/';
// Frame at about 55% of a 0.6 s move. The building pushes in around the arched
// "Management" portal (front door: left 1232, top 84, 152 x 176) while the portal
// itself grows into a doorway; the management page rises inside it.
const s = 1.9, ox = 1308, oy = 172;                // building push-in, about the portal
const A = { x: 420, y: 36, w: 880 };               // the portal, grown
const ah = A.w * 176 / 152, R = A.w / 2;
const P = { k: 0.56 };                             // management page scale inside the doorway
const pw = 1440 * P.k, ph = 900 * P.k, px = A.x + (A.w - pw) / 2, py = 318;
const html = `<!doctype html><html><head><meta charset="utf-8"><title>Headquarters</title><style>${css}
body{background:#0b0f0d}
.out{position:absolute;inset:0;background:url('${D}_push.png') 0 0/1440px 900px no-repeat;filter:blur(7px);transform:scale(1.03)}
.veil{position:absolute;inset:0;background:linear-gradient(90deg,rgba(11,15,13,.86),rgba(11,15,13,.6) 420px,rgba(11,15,13,.55))}
.door{position:absolute;left:${A.x}px;top:${A.y}px;width:${A.w}px;height:${ah}px;border-radius:${R}px ${R}px 0 0;overflow:hidden;
  box-shadow:0 0 0 1.5px rgba(245,196,110,.8),0 0 0 16px rgba(11,15,13,.25),0 0 140px 20px rgba(245,165,36,.28)}
.door .lounge{position:absolute;inset:-20px;background:url('${O}lounge.webp') 50% 30%/cover;}
.door .lounge:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,15,13,.1),rgba(11,15,13,.55) 70%)}
.page{position:absolute;left:${px - A.x}px;top:${py - A.y}px;width:${pw}px;height:${ph}px;border-radius:12px;overflow:hidden;
  background:url('${D}management.png') 0 0/${pw}px ${ph}px;box-shadow:0 40px 90px -20px rgba(0,0,0,.65),0 0 0 1px rgba(255,255,255,.06)}
.cap{position:absolute;left:56px;bottom:56px;color:rgba(244,239,229,.75);font-size:13.5px;line-height:1.55;width:300px}
.cap b{display:block;font-family:Fraunces,serif;font-weight:600;font-size:24px;color:#f4efe5;margin-bottom:8px;letter-spacing:-.01em}
.cap span{display:block;margin-top:14px;font-size:12.5px;color:rgba(244,239,229,.5)}
.top{position:absolute;left:56px;top:24px;font-size:13px;color:rgba(244,239,229,.55)}
</style></head><body>
<div class="out"></div><div class="veil"></div>
<div class="door"><div class="lounge"></div><div class="page"></div></div>
<div class="cap"><b>Walking in</b>Tap Management in the building. The view pushes through the lit arch, the room behind it opens, and the company tree settles into place. Back plays it in reverse.<span class="num">Frame at 0.33 of 0.6 s</span></div>
</body></html>`;
require('fs').writeFileSync(__dirname + '/transition.html', html);
