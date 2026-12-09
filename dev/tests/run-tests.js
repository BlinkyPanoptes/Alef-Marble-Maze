/* Unit tests for the tilt mapping and the marble physics.
 * Run from the project folder:  node dev/tests/run-tests.js
 * Development only: not part of the game package. */
'use strict';
const assert = require('assert');
const path = require('path');
const tilt = require(path.join(__dirname, '../../game/js/tilt.js'));
const Track = require(path.join(__dirname, '../../game/js/track.js'));
const physics = require(path.join(__dirname, '../../game/js/physics.js'));
const config = require(path.join(__dirname, '../../game/js/config.js'));
physics.DEFAULTS = config.physics; // tests run with the shipped values

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps || 1e-6), (msg || '') + ` expected ${b}, got ${a}`);

/* Track from a polyline (stands in for the SVG path in Node). */
function polylineTrack(pts) {
  const segs = []; let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    segs.push({ a: pts[i - 1], b: pts[i], s0: total, l }); total += l;
  }
  return new Track(total, d => {
    const g = segs.find(q => d <= q.s0 + q.l) || segs[segs.length - 1];
    const t = Math.min(1, (d - g.s0) / g.l);
    return { x: g.a[0] + (g.b[0] - g.a[0]) * t, y: g.a[1] + (g.b[1] - g.a[1]) * t };
  }, 1);
}
function run(state, track, t, seconds, p) {
  const dt = 1 / 120;
  for (let i = 0; i < Math.round(seconds / dt); i++) physics.step(state, track, t, dt, p || physics.DEFAULTS);
  return state;
}

console.log('tilt mapping');
test('flat device points down -z', () => {
  const d = tilt.downFromEuler(0, 0); near(d[0], 0); near(d[1], 0); near(d[2], -1);
});
test('upright portrait points to the bottom edge', () => {
  const d = tilt.downFromEuler(90, 0); near(d[0], 0); near(d[1], -1); near(d[2], 0);
});
test('right edge lowered (gamma +) points right', () => {
  const d = tilt.downFromEuler(0, 20); assert.ok(d[0] > 0.3);
});
test('rotationAligning maps a onto b', () => {
  const a = tilt.downFromEuler(40, -15);
  const r = tilt.applyMat(tilt.rotationAligning(a, [0, 0, -1]), a);
  near(r[0], 0); near(r[1], 0); near(r[2], -1);
});
test('rotationAligning handles opposite vectors', () => {
  const r = tilt.applyMat(tilt.rotationAligning([0, 0, 1], [0, 0, -1]), [0, 0, 1]);
  near(r[2], -1);
});
test('screen mapping, angle 0 (portrait / desktop)', () => {
  const s = tilt.deviceToScreen(1, 0, 0); near(s.x, 1); near(s.y, 0);
  const t = tilt.deviceToScreen(0, 1, 0); near(t.x, 0); near(t.y, -1);
});
test('screen mapping, landscape 90 (turned counter-clockwise)', () => {
  // device top edge points to screen left; device right edge points up
  const top = tilt.deviceToScreen(0, 1, 90); near(top.x, -1); near(top.y, 0);
  const right = tilt.deviceToScreen(1, 0, 90); near(right.x, 0); near(right.y, -1);
});
test('screen mapping, landscape -90 and 270 agree', () => {
  const a = tilt.deviceToScreen(0.3, 0.7, -90), b = tilt.deviceToScreen(0.3, 0.7, 270);
  near(a.x, b.x); near(a.y, b.y);
  const top = tilt.deviceToScreen(0, 1, 270); near(top.x, 1); near(top.y, 0);
});
test('two landscape orientations are mirror images', () => {
  const a = tilt.deviceToScreen(0.2, -0.5, 90), b = tilt.deviceToScreen(0.2, -0.5, 270);
  near(a.x, -b.x); near(a.y, -b.y);
});
test('neutral pose gives zero tilt; tilting from it gives the expected direction', () => {
  const win = { addEventListener() {}, orientation: 90 };
  const t = new tilt.TiltInput(win); t._listen();
  t._onOrientation({ beta: 10, gamma: -50 });   // held in landscape, leaning toward the player
  near(t.raw.x, 0, 1e-9); near(t.raw.y, 0, 1e-9);
  t._onOrientation({ beta: 10, gamma: -40 });   // move away from that pose
  assert.ok(Math.hypot(t.raw.x, t.raw.y) > 0.1, 'tilt should register');
});
test('null readings (no sensor) are ignored', () => {
  const t = new tilt.TiltInput({ addEventListener() {} }); t._listen();
  t._onOrientation({ beta: null, gamma: null }); assert.strictEqual(t.hasReading, false);
});

console.log('physics');
const straight = polylineTrack([[0, 0], [300, 0]]);
test('starts at s = 0 and stays still without tilt', () => {
  const s = run(physics.createState(), straight, { x: 0, y: 0 }, 2); near(s.s, 0); near(s.v, 0);
});
test('tilt inside the dead zone does nothing', () => {
  const s = run(physics.createState(), straight, { x: 0.03, y: 0 }, 2); near(s.s, 0);
});
test('tilt along the route moves the marble forward', () => {
  const s = run(physics.createState(), straight, { x: 0.2, y: 0 }, 0.5); assert.ok(s.s > 10, 's=' + s.s);
});
test('tilt across the route does not move it', () => {
  const s = run(physics.createState(), straight, { x: 0, y: 0.5 }, 2); near(s.s, 0);
});
test('cannot go behind the start', () => {
  const s = run(physics.createState(), straight, { x: -0.5, y: 0 }, 2); near(s.s, 0); near(s.v, 0);
});
test('speed is capped', () => {
  const s = physics.createState(); run(s, polylineTrack([[0, 0], [100000, 0]]), { x: 1, y: 0 }, 5);
  assert.ok(s.v <= physics.DEFAULTS.maxSpeed + 1e-9);
});
test('reaching the end finishes and stops the marble there', () => {
  const s = run(physics.createState(), straight, { x: 0.5, y: 0 }, 5);
  assert.strictEqual(s.finished, true); near(s.s, straight.length); near(s.v, 0);
  run(s, straight, { x: -0.8, y: 0 }, 2); near(s.s, straight.length, 1e-9, 'stays at the end');
});
test('backward movement works', () => {
  const s = physics.createState(); s.s = 150;
  run(s, straight, { x: -0.3, y: 0 }, 0.3); assert.ok(s.s < 150);
});
test('no shortcut: start and end close together, marble must travel the whole loop', () => {
  // U-shaped route whose two ends are 20 px apart, like red and green.
  const u = polylineTrack([[0, 0], [0, 200], [20, 200], [20, 0]]);
  const s = physics.createState();
  run(s, u, { x: 1, y: 0 }, 3); // tilt straight from start toward end
  assert.strictEqual(s.finished, false, 'must not jump across the gap');
  near(s.s, 0, 1e-9, 'a sideways tilt at the start does not move it');
  run(s, u, { x: 0, y: 0.4 }, 3); // down the first leg
  assert.ok(s.s > 150 && !s.finished);
  run(s, u, { x: 0.4, y: 0 }, 1); run(s, u, { x: 0, y: -0.4 }, 4);
  assert.strictEqual(s.finished, true);
});
test('a corner needs a change of tilt (marble settles at a V)', () => {
  const v = polylineTrack([[0, 0], [100, 100], [200, 0]]);
  const s = run(physics.createState(), v, { x: 0, y: 0.5 }, 6); // "down" pulls into the V
  near(s.s, v.length / 2, 6, 'rests near the bottom of the V');
  assert.strictEqual(s.finished, false);
});
test('result does not depend on step size (60 vs 240 Hz within 3%)', () => {
  const tr = polylineTrack([[0, 0], [5000, 0]]);
  const a = physics.createState(), b = physics.createState();
  for (let i = 0; i < 60; i++) physics.step(a, tr, { x: 0.2, y: 0 }, 1 / 60, physics.DEFAULTS);
  for (let i = 0; i < 240; i++) physics.step(b, tr, { x: 0.2, y: 0 }, 1 / 240, physics.DEFAULTS);
  assert.ok(Math.abs(a.s - b.s) / b.s < 0.03, `${a.s} vs ${b.s}`);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
