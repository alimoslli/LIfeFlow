const { face } = require('./faces.cjs');
// photo: key in faces.cjs; tint: avatar tint when no photo; off: off shift (faded)
const heads = [
  { id:'victor', name:'Victor Hale', title:'CFO', long:'Chief Financial Officer', photo:'victor', team:[['Ruth Kim','Finance and Pricing Analyst','walnut']] },
  { id:'owen', name:'Owen Park', title:'Chief Product Officer', short:'Product', tint:'dusk', team:[['Nina Brooks','Product Designer','nina'],['Ethan Ross','UX Research Manager','moss']] },
  { id:'priya', name:'Priya Shah', title:'CTO', long:'Chief Technology Officer', tint:'moss', team:[['Sam Ortiz','Code Reviewer','sam'],['Leo Chen','Site Reliability Engineer','dusk'],['Ava Kim','Data Engineer','walnut'],['Ben Carter','Release Manager','moss',1]] },
  { id:'grace', name:'Grace Moreno', title:'Quality and Security Manager', short:'Quality and Security', tint:'walnut', team:[['Tara Nguyen','QA Tester','dusk'],['Daniel Ross','Security and Privacy Manager','daniel'],['Hannah Wolfe','Compliance Tracker','moss',1]] },
  { id:'kenji', name:'Kenji Mori', title:'Chief AI Officer', tint:'dusk', team:[['Sofia Alvarez','Situation Writer','sofia'],['Ezra Lane','Skyling Quality Manager','walnut'],['Mina Patel','Answer Grader','moss']] },
  { id:'chloe', name:'Chloe Dubois', title:'CMO', long:'Chief Marketing Officer', photo:'chloe', team:[['Marcus Hill','Video Producer','dusk'],['Zoe Adams','Community Manager','walnut',1],['Jade Morgan','Campus Partnerships Manager','moss',1],['Liam Foster','Growth Analyst','dusk']] },
  { id:'rosa', name:'Rosa Delgado', title:'Customer Feedback Manager', short:'Customer Feedback', photo:'rosa', team:[['Noah Price','Support Agent','walnut']] },
  { id:'aaron', name:'Aaron Blake', title:'Head of Research', short:'Research', tint:'moss', off:1, team:[] },
];
const PHOTOS = new Set(['ali','victor','chloe','rosa','nina','sam','sofia','daniel']);
function initials(n){ return n.split(' ').map(w=>w[0]).join('').slice(0,2); }
// avatar html: who = photo key or tint; size px
function avatar(name, key, size, extra=''){
  if (PHOTOS.has(key)) return `<div class="av" style="width:${size}px;height:${size}px;${face(key,size)}${extra}"></div>`;
  const fs = Math.round(size*0.4);
  return `<div class="mono t-${key||'moss'}" style="width:${size}px;height:${size}px;font-size:${fs}px;${extra}">${initials(name)}</div>`;
}
module.exports = { heads, avatar, PHOTOS };
