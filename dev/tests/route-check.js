/* Route playability check on the real Alef geometry.
 * Run from the project folder:  node dev/tests/route-check.js
 * Development only: not part of the game package.
 *
 * Finds every sharp corner on the route, then simulates a player at each one
 * who follows the letter: tilt along the stroke into the corner, then toward
 * the next stroke. Reports whether the marble gets round, using the game's own
 * physics code and config values, at 15, 8 and 25 degrees of tilt. With
 * config.controls.diagonalOnly the player's tilt goes through the same
 * diagonal-only controls as in the game.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const Track = require(path.join(__dirname, '../../game/js/track.js'));
const physics = require(path.join(__dirname, '../../game/js/physics.js'));
const config = require(path.join(__dirname, '../../game/js/config.js'));

// geometry.js is a browser file: evaluate it with a stand-in window.
const win = {};
new Function('window', fs.readFileSync(path.join(__dirname, '../../game/js/geometry.js'), 'utf8'))(win);
const G = win.AlefMaze.geometry;

/* Sample the SVG path (M and C commands only) densely, then build the Track. */
function trackFromPathD(d) {
  const nums = d.match(/[MC]|-?\d*\.?\d+/g);
  const pts = [];
  let i = 0, cur = null;
  while (i < nums.length) {
    const cmd = nums[i++];
    if (cmd === 'M') { cur = [+nums[i++], +nums[i++]]; pts.push(cur); }
    else if (cmd === 'C') {
      const c1 = [+nums[i++], +nums[i++]], c2 = [+nums[i++], +nums[i++]], p = [+nums[i++], +nums[i++]];
      for (let k = 1; k <= 40; k++) {
        const t = k / 40, u = 1 - t;
        pts.push([
          u * u * u * cur[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p[0],
          u * u * u * cur[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p[1]
        ]);
      }
      cur = p;
    }
  }
  const cum = [0];
  for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const L = cum[cum.length - 1];
  let j = 0;
  return new Track(L, s => {
    if (s < cum[j]) j = 0;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const seg = cum[j + 1] - cum[j] || 1, t = (s - cum[j]) / seg;
    return { x: pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, y: pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t };
  }, 1);
}

const tr = trackFromPathD(G.pathD);
const P = config.physics;
const DT = 1 / 120;
const TILT = Math.sin(15 * Math.PI / 180);

// Corners: direction change over a 16 px window greater than 60 degrees.
const corners = [];
for (let s = 10; s < tr.length - 10; s += 1) {
  const a = tr.sample(s - 8), b = tr.sample(s + 8);
  const ang = Math.acos(Math.max(-1, Math.min(1, a.tx * b.tx + a.ty * b.ty))) * 180 / Math.PI;
  if (ang > 60) {
    const last = corners[corners.length - 1];
    if (last && s - last.s < 20) { if (ang > last.angle) { last.s = s; last.angle = ang; } }
    else corners.push({ s, angle: ang });
  }
}

function dirBetween(s0, s1) {
  const a = tr.sample(s0), b = tr.sample(s1);
  const dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy) || 1;
  return { x: dx / n, y: dy / n };
}

/* A player who follows the letter: tilt along the stroke the marble is on
 * until it reaches the corner (3 s), then change the tilt toward the next
 * stroke (4 s). Returns true if the marble gets 15 px past the corner. */
const DIAG = config.controls.diagonalOnly;
const newControl = () => DIAG ? physics.createDiagonalControl(config.controls.switchMargin) : (t => t);
function tryCorner(c, inTilt, outTilt) {
  const st = physics.createState(); st.s = Math.max(0, c.s - 30);
  const ctl = newControl();
  for (let t = 0; t < 3; t += DT) physics.step(st, tr, ctl(inTilt), DT, P);
  for (let t = 0; t < 4; t += DT) {
    physics.step(st, tr, ctl(outTilt), DT, P);
    if (st.s >= c.s + 15 || st.finished) return true;
  }
  return false;
}
const scale = (d, m) => ({ x: d.x * m, y: d.y * m });

console.log(`Controls: ${DIAG ? 'diagonal only (four slanted tilts)' : 'any direction'}`);
console.log(`Route length ${tr.length.toFixed(0)} px, ${corners.length} sharp corners (over 60 degrees)
`);
console.log('  where (x, y)    turn    follow stroke, then turn   same at 8 deg   same at 25 deg');
let stuck = 0;
for (const c of corners) {
  const p = tr.sample(c.s);
  const inc = dirBetween(c.s - 25, c.s), next = dirBetween(c.s, c.s + 25);
  const res = [15, 8, 25].map(deg => {
    const m = Math.sin(deg * Math.PI / 180);
    return tryCorner(c, scale(inc, m), scale(next, m));
  });
  if (!res[0]) stuck++;
  const w = ok => (ok ? 'gets round' : 'STUCK').padEnd(13);
  console.log(`  (${p.x.toFixed(0).padStart(3)}, ${p.y.toFixed(0).padStart(3)})  ${c.angle.toFixed(0).padStart(4)} deg   ${w(res[0])}              ${w(res[1])}   ${w(res[2])}`);
}

// Whole route with a player who always tilts toward where the route goes next.
const st = physics.createState(); let t = 0;
const wholeCtl = newControl();
while (!st.finished && t < 120) {
  const d = dirBetween(st.s, Math.min(tr.length, st.s + 25));
  physics.step(st, tr, wholeCtl({ x: d.x * TILT, y: d.y * TILT }), DT, P); t += DT;
}
const at = tr.sample(st.s);
console.log(`\nWhole route, tilting 15 deg toward the next part of the route: ${st.finished ? 'finished in ' + t.toFixed(1) + ' s' : 'did NOT finish; stuck at (' + at.x.toFixed(0) + ', ' + at.y.toFixed(0) + ')'}`);
console.log(`Corners where following the strokes at 15 deg gets stuck: ${stuck} of ${corners.length}`);
