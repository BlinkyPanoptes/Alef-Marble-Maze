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

console.log('physical poses (device held like a player holds it)');
/* Earth frame: x east, y north, z up. The player faces north.
 * Build the device's real rotation for a pose, derive the beta/gamma a
 * browser reports for it (W3C Z-X'-Y'' angles, gamma in [-90, 90)), feed
 * them to the game's tilt code and check the direction it reads. */
function rotX(t) { const c = Math.cos(t), s = Math.sin(t); return [1, 0, 0, 0, c, -s, 0, s, c]; }
function rotY(t) { const c = Math.cos(t), s = Math.sin(t); return [c, 0, s, 0, 1, 0, -s, 0, c]; }
function rotZ(t) { const c = Math.cos(t), s = Math.sin(t); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
function mul(a, b) {
  const r = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return r;
}
function eulerFromR(R) {
  // R = Rz(alpha) Rx(beta) Ry(gamma): third row = [-cb*sg, sb, cb*cg]
  const D = 180 / Math.PI;
  let b = Math.asin(Math.max(-1, Math.min(1, R[7])));
  let g = Math.atan2(-R[6], R[8]);
  if (g >= Math.PI / 2 || g < -Math.PI / 2) { // pick the solution with gamma in [-90, 90)
    b = Math.PI - b; if (b >= Math.PI) b -= 2 * Math.PI;
    g = Math.atan2(R[6], -R[8]);
  }
  return { beta: b * D, gamma: g * D };
}
const RAD = Math.PI / 180;
/* Pose: landscape with the device top pointing to the player's left
 * (screen angle 90) or right (screen angle 270 / -90), leaned back toward the
 * player by `lean` degrees, then tipped: side < 0 lowers the left edge,
 * fwd < 0 lowers the far (top-of-screen) edge. */
function pose(screenAngle, lean, side, fwd) {
  const spin = rotZ((screenAngle === 90 ? 90 : -90) * RAD);
  return mul(rotY(side * RAD), mul(rotX((lean + fwd) * RAD), spin)); // rotY(+) raises the east edge
}
function readDirection(screenAngle, lean, side, fwd) {
  const t = new tilt.TiltInput({ addEventListener() {}, orientation: screenAngle === 90 ? 90 : -90 });
  t._listen();
  t._onOrientation(eulerFromR(pose(screenAngle, lean, 0, 0)));   // tap: neutral
  t._onOrientation(eulerFromR(pose(screenAngle, lean, side, fwd)));
  return t.raw;
}
test('pose model: device flat portrait reads beta 0, gamma 0', () => {
  const e = eulerFromR(rotZ(0)); near(e.beta, 0); near(e.gamma, 0);
});
test('pose model: upright portrait facing the player reads beta 90', () => {
  const e = eulerFromR(rotX(90 * RAD)); near(e.beta, 90, 1e-6);
});
for (const angle of [90, 270]) {
  for (const lean of [0, 30, 50, 70, 85]) {
    test(`landscape ${angle}, held leaning back ${lean} deg: all four tilts read the right way`, () => {
      const L = readDirection(angle, lean, -10, 0), Rr = readDirection(angle, lean, 10, 0);
      const U = readDirection(angle, lean, 0, -10), Dn = readDirection(angle, lean, 0, 10);
      const msg = (n, v) => `${n}: x ${v.x.toFixed(3)}, y ${v.y.toFixed(3)}`;
      assert.ok(L.x < -0.1 && Math.abs(L.y) < Math.abs(L.x) * 0.2, msg('left edge down', L));
      assert.ok(Rr.x > 0.1 && Math.abs(Rr.y) < Math.abs(Rr.x) * 0.2, msg('right edge down', Rr));
      assert.ok(U.y < -0.1 && Math.abs(U.x) < Math.abs(U.y) * 0.2, msg('far edge down', U));
      assert.ok(Dn.y > 0.1 && Math.abs(Dn.x) < Math.abs(Dn.y) * 0.2, msg('near edge down', Dn));
    });
  }
}

test('turning the device to the other landscape mid-game keeps "level" (no runaway marble)', () => {
  const win = { addEventListener() {}, orientation: 90 };
  const t = new tilt.TiltInput(win); t._listen();
  t._onOrientation(eulerFromR(pose(90, 50, 0, 0)));   // tap in landscape 90, leaning back 50
  win.orientation = -90;                              // player turns the iPad round
  t._onOrientation(eulerFromR(pose(270, 50, 0, 0)));  // held the same way relative to the player
  assert.ok(Math.hypot(t.raw.x, t.raw.y) < 0.02, `reads x ${t.raw.x.toFixed(3)}, y ${t.raw.y.toFixed(3)}`);
  t._onOrientation(eulerFromR(pose(270, 50, -10, 0))); // and directions still work after turning
  assert.ok(t.raw.x < -0.1, 'left edge down still reads left');
});

console.log('iPad: browser reports the screen orientation wrongly or not at all');
/* A window like iPad Safari's: no window.orientation; screen.orientation.angle
 * may be correct, missing (reads 0) or the opposite landscape. */
function ipadWindow(reported, landscapeLayout) {
  const win = { addEventListener() {}, innerWidth: landscapeLayout === false ? 768 : 1024, innerHeight: landscapeLayout === false ? 1024 : 768 };
  if (reported !== null) win.screen = { orientation: { angle: reported } };
  return win;
}
function readWith(win, angle, lean, side, fwd) {
  const t = new tilt.TiltInput(win); t._listen();
  t._onOrientation(eulerFromR(pose(angle, lean, 0, 0)));   // start tap
  t._onOrientation(eulerFromR(pose(angle, lean, side, fwd)));
  return { raw: { x: t.raw.x, y: t.raw.y }, angle: t.angle };
}
function fourTiltsRight(win, angle, lean) {
  const L = readWith(win, angle, lean, -10, 0).raw, Rr = readWith(win, angle, lean, 10, 0).raw;
  const U = readWith(win, angle, lean, 0, -10).raw, Dn = readWith(win, angle, lean, 0, 10).raw;
  const DR = readWith(win, angle, lean, 8, 8).raw;
  const f = v => `x ${v.x.toFixed(2)} y ${v.y.toFixed(2)}`;
  assert.ok(L.x < -0.1 && Math.abs(L.y) < Math.abs(L.x) * 0.2, 'left: ' + f(L));
  assert.ok(Rr.x > 0.1 && Math.abs(Rr.y) < Math.abs(Rr.x) * 0.2, 'right: ' + f(Rr));
  assert.ok(U.y < -0.1 && Math.abs(U.x) < Math.abs(U.y) * 0.2, 'up: ' + f(U));
  assert.ok(Dn.y > 0.1 && Math.abs(Dn.x) < Math.abs(Dn.y) * 0.2, 'down: ' + f(Dn));
  assert.ok(DR.x > 0.08 && DR.y > 0.08, 'down-right: ' + f(DR));
}
for (const angle of [90, 270]) {
  const other = angle === 90 ? 270 : 90;
  for (const lean of [25, 50, 85]) {
    test(`landscape ${angle}, leaning back ${lean} deg, browser reports correctly: all tilts right`, () => {
      fourTiltsRight(ipadWindow(angle), angle, lean);
    });
    test(`landscape ${angle}, leaning back ${lean} deg, browser reports nothing (0): corrected, all tilts right`, () => {
      fourTiltsRight(ipadWindow(null), angle, lean);
    });
    test(`landscape ${angle}, leaning back ${lean} deg, browser reports the other landscape: corrected, all tilts right`, () => {
      fourTiltsRight(ipadWindow(other), angle, lean);
    });
  }
}
test('without the correction, a missing report really does turn the tilts (the bug the check guards against)', () => {
  // Same pose, but tapped while flat enough that gravity cannot tell: reads 0, so tilts come out turned 90 deg.
  const r = readWith(ipadWindow(null), 90, 0, 10, 0);
  assert.strictEqual(r.angle, 0);
  assert.ok(Math.abs(r.raw.y) > Math.abs(r.raw.x), 'a right tilt reads as up or down when the angle is wrong');
});
test('device held flat at the tap: the browser report is used unchanged', () => {
  const win = ipadWindow(270);
  assert.strictEqual(readWith(win, 270, 5, 0, 0).angle, 270);
});
test('rotation lock (held sideways, page stays portrait): no correction, the reported 0 is kept', () => {
  const r = readWith(ipadWindow(0, false), 90, 50, 0, 0);
  assert.strictEqual(r.angle, 0);
});
test('a wrong report is corrected for the whole session, also after turning the device round', () => {
  const win = ipadWindow(270);                       // truth 90, reports 270
  const t = new tilt.TiltInput(win); t._listen();
  t._onOrientation(eulerFromR(pose(90, 50, 0, 0)));
  assert.strictEqual(t.angle, 90);
  win.screen.orientation.angle = 90;                 // turned round: truth 270, reports 90
  t._onOrientation(eulerFromR(pose(270, 50, 0, 0)));
  assert.strictEqual(t.angle, 270);
  assert.ok(Math.hypot(t.raw.x, t.raw.y) < 0.02, 'still level after turning');
  t._onOrientation(eulerFromR(pose(270, 50, -10, 0)));
  assert.ok(t.raw.x < -0.1, 'left still reads left');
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

console.log('diagonal-only controls');
const diagM = config.controls.switchMargin;
const isDiagonal = (c, m) => { near(Math.abs(c.x), m * Math.SQRT1_2, 1e-9); near(Math.abs(c.y), m * Math.SQRT1_2, 1e-9); };
test('shipped config uses diagonal-only controls', () => {
  assert.strictEqual(config.controls.diagonalOnly, true);
});
test('every tilt becomes one of the four slanted directions at the same strength', () => {
  for (let a = 0; a < 360; a += 7) {
    const t = { x: 0.2 * Math.cos(a * Math.PI / 180), y: 0.2 * Math.sin(a * Math.PI / 180) };
    isDiagonal(physics.createDiagonalControl(diagM)(t), 0.2);
  }
});
test('each corner tilt gives its own diagonal', () => {
  const f = physics.createDiagonalControl(diagM);
  const ul = f({ x: -0.2, y: -0.1 }); assert.ok(ul.x < 0 && ul.y < 0, 'up-left');
  const ur = f({ x: 0.2, y: -0.1 }); assert.ok(ur.x > 0 && ur.y < 0, 'up-right');
  const dr = f({ x: 0.2, y: 0.1 }); assert.ok(dr.x > 0 && dr.y > 0, 'down-right');
  const dl = f({ x: -0.2, y: 0.1 }); assert.ok(dl.x < 0 && dl.y > 0, 'down-left');
});
test('a straight sideways tilt does not flicker between upper and lower diagonal', () => {
  const f = physics.createDiagonalControl(diagM);
  assert.ok(f({ x: -0.2, y: -0.1 }).y < 0);
  for (const y of [0.01, -0.02, 0.025, 0, -0.01]) assert.ok(f({ x: -0.2, y }).y < 0, 'stays up-left at y=' + y);
  assert.ok(f({ x: -0.2, y: diagM + 0.01 }).y > 0, 'switches once clearly past the margin');
});
test('no tilt gives no control', () => {
  const c = physics.createDiagonalControl(diagM)({ x: 0, y: 0 }); near(c.x, 0); near(c.y, 0);
});
test('flat and upright strokes still move with diagonal controls (71% of the push)', () => {
  const flat = run(physics.createState(), straight, physics.createDiagonalControl(diagM)({ x: 0.3, y: 0 }), 0.5);
  assert.ok(flat.s > 10, 'flat stroke, s=' + flat.s);
  const upright = polylineTrack([[0, 0], [0, 300]]);
  const up = run(physics.createState(), upright, physics.createDiagonalControl(diagM)({ x: 0, y: 0.3 }), 0.5);
  assert.ok(up.s > 10, 'upright stroke, s=' + up.s);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
