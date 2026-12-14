/* End-to-end play check: the whole input chain, as on a phone or iPad.
 * Run from the project folder:  node dev/tests/play-check.js
 * Development only: not part of the game package.
 *
 * device pose -> beta/gamma a browser reports -> tilt.js (neutral pose, screen
 * mapping) -> the game loop's smoothing -> diagonal-only controls -> physics on
 * the real Alef route, frame by frame like game.js. Simulated players hold the
 * device in landscape, react with a delay, and the sensor is noisy.
 * Also checks that the game page's files exist and carry the same version.
 */
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '../..');
const tilt = require(path.join(ROOT, 'game/js/tilt.js'));
const Track = require(path.join(ROOT, 'game/js/track.js'));
const physics = require(path.join(ROOT, 'game/js/physics.js'));
const config = require(path.join(ROOT, 'game/js/config.js'));

let passed = 0, failed = 0;
function test(name, fn) {
  try { const note = fn(); passed++; console.log('  ok   ' + name + (note ? '  (' + note + ')' : '')); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}

// ---- Real route (same sampling as route-check.js).
const win0 = {};
new Function('window', fs.readFileSync(path.join(ROOT, 'game/js/geometry.js'), 'utf8'))(win0);
const G = win0.AlefMaze.geometry;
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
  let j = 0;
  return new Track(cum[cum.length - 1], s => {
    if (s < cum[j]) j = 0;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const seg = cum[j + 1] - cum[j] || 1, t = (s - cum[j]) / seg;
    return { x: pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, y: pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t };
  }, 1);
}
const TR = trackFromPathD(G.pathD);

// ---- Device poses (same model as run-tests.js).
const RAD = Math.PI / 180;
function rotX(t) { const c = Math.cos(t), s = Math.sin(t); return [1, 0, 0, 0, c, -s, 0, s, c]; }
function rotY(t) { const c = Math.cos(t), s = Math.sin(t); return [c, 0, s, 0, 1, 0, -s, 0, c]; }
function rotZ(t) { const c = Math.cos(t), s = Math.sin(t); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
function mul(a, b) {
  const r = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return r;
}
function eulerFromR(R) {
  const D = 180 / Math.PI;
  let b = Math.asin(Math.max(-1, Math.min(1, R[7])));
  let g = Math.atan2(-R[6], R[8]);
  if (g >= Math.PI / 2 || g < -Math.PI / 2) {
    b = Math.PI - b; if (b >= Math.PI) b -= 2 * Math.PI;
    g = Math.atan2(R[6], -R[8]);
  }
  return { beta: b * D, gamma: g * D };
}
/* side < 0 lowers the left edge, fwd < 0 lowers the far (top-of-screen) edge. */
function pose(screenAngle, lean, side, fwd) {
  const spin = rotZ((screenAngle === 90 ? 90 : -90) * RAD);
  return mul(rotY(side * RAD), mul(rotX((lean + fwd) * RAD), spin));
}

// ---- Deterministic noise.
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* One game session, frame by frame, the way game.js runs it.
 * opts: screenAngle, lean, fps, jitter (0..1 of a frame), noiseDeg, seed, seconds,
 *       player(state, t) -> { side, fwd } in degrees (what the hands do). */
function play(opts) {
  const rand = rng(opts.seed || 1);
  const win = { addEventListener() {}, orientation: opts.screenAngle === 90 ? 90 : -90 };
  const input = new tilt.TiltInput(win);
  input._listen();
  const sense = (side, fwd) => {
    const n = () => (rand() * 2 - 1) * (opts.noiseDeg || 0);
    input._onOrientation(eulerFromR(pose(opts.screenAngle, opts.lean, side + n(), fwd + n())));
  };
  sense(0, 0); // the start tap: neutral pose

  const state = physics.createState();
  const P = Object.assign({}, config.physics, { gravity: config.physics.gravity * (opts.sensitivity || 100) / 100 });
  const smoothed = { x: 0, y: 0 };
  const toDiagonal = physics.createDiagonalControl(config.controls.switchMargin);
  let acc = 0, t = 0, maxSpeed = 0, path = 0, lastS = 0, maxFrameMove = 0;
  const frame = 1 / (opts.fps || 60);
  while (t < opts.seconds) {
    const dt = Math.min(frame * (1 + ((rand() * 2 - 1) * (opts.jitter || 0))), config.loop.maxFrameTime);
    t += dt;
    const hands = opts.player(state, t);
    sense(hands.side, hands.fwd);
    const k = 1 - Math.exp(-dt / config.tilt.smoothing);
    smoothed.x += (input.raw.x - smoothed.x) * k;
    smoothed.y += (input.raw.y - smoothed.y) * k;
    const control = config.controls.diagonalOnly ? toDiagonal(smoothed) : smoothed;
    acc += dt;
    while (acc >= config.loop.fixedStep) {
      physics.step(state, TR, control, config.loop.fixedStep, P);
      acc -= config.loop.fixedStep;
    }
    maxSpeed = Math.max(maxSpeed, Math.abs(state.v));
    maxFrameMove = Math.max(maxFrameMove, Math.abs(state.s - lastS));
    path += Math.abs(state.s - lastS); lastS = state.s;
    if (state.finished && opts.stopAtFinish !== false) break;
  }
  return { state, t, maxSpeed, path, maxFrameMove };
}

/* Where the route goes next from the marble, on screen (unit vector). */
function routeAhead(s, ahead) {
  const a = TR.sample(s), b = TR.sample(Math.min(TR.length, s + ahead));
  const dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy) || 1;
  return { x: dx / n, y: dy / n };
}

/* A player who tips the device toward one of its corners: the corner nearest to
 * where the route goes next, by `deg` degrees, reacting `delay` seconds late. */
function cornerPlayer(deg, delay) {
  const seen = [];
  return (state, t) => {
    seen.push({ t, s: state.s });
    while (seen.length > 1 && seen[1].t <= t - delay) seen.shift();
    const d = routeAhead(seen[0].s, 25);
    const c = deg / Math.SQRT2;
    return { side: (d.x < 0 ? -1 : 1) * c, fwd: (d.y < 0 ? -1 : 1) * c };
  };
}
/* A player who only tips straight (left, right, toward or away), whichever is nearest. */
function straightPlayer(deg, delay) {
  const seen = [];
  return (state, t) => {
    seen.push({ t, s: state.s });
    while (seen.length > 1 && seen[1].t <= t - delay) seen.shift();
    const d = routeAhead(seen[0].s, 25);
    return Math.abs(d.x) >= Math.abs(d.y) ? { side: Math.sign(d.x) * deg, fwd: 0 } : { side: 0, fwd: Math.sign(d.y) * deg };
  };
}

const green = G.end;
const atGreen = st => { const p = TR.sample(st.s); return Math.hypot(p.x - green.x, p.y - green.y); };

console.log(`Real route ${TR.length.toFixed(0)} px. Controls: ${config.controls.diagonalOnly ? 'diagonal only' : 'any direction'}.\n`);

console.log('full play-through, corner-tilt player (the intended controls)');
for (const angle of [90, 270]) {
  for (const lean of [20, 50, 75]) {
    for (const deg of [10, 15, 25]) {
      test(`landscape ${angle}, leaning back ${lean} deg, tips ${deg} deg, 0.2 s reaction, 1 deg sensor noise: reaches green`, () => {
        const r = play({ screenAngle: angle, lean, fps: 60, jitter: 0.3, noiseDeg: 1, seed: angle + lean + deg, seconds: 90, player: cornerPlayer(deg, 0.2) });
        assert.ok(r.state.finished, `stuck at s=${r.state.s.toFixed(0)} of ${TR.length.toFixed(0)} after ${r.t.toFixed(0)} s`);
        assert.ok(atGreen(r.state) < 0.5, 'stops on the green centre');
        assert.ok(r.maxSpeed <= config.physics.maxSpeed + 1e-9, 'speed limit kept');
        return `${r.t.toFixed(1)} s`;
      });
    }
  }
}
test('gentle player: 6 deg tips, slow 0.4 s reaction, 2 deg noise, still reaches green', () => {
  const r = play({ screenAngle: 90, lean: 45, fps: 60, jitter: 0.3, noiseDeg: 2, seed: 7, seconds: 180, player: cornerPlayer(6, 0.4) });
  assert.ok(r.state.finished, `stuck at s=${r.state.s.toFixed(0)}`);
  return `${r.t.toFixed(1)} s`;
});

console.log('sensitivity slider (100% to 300%)');
test('slider range is 100% to 300% in 10% steps, default 100%', () => {
  const t = config.tuning;
  assert.deepStrictEqual([t.sliderMin, t.sliderMax, t.sliderStep, t.sensitivity], [100, 300, 10, 1]);
});
for (const sensitivity of [100, 150, 200, 250, 300]) {
  for (const deg of [6, 10, 15, 25]) {
    test(`${sensitivity}%: tipping ${deg} deg toward the corners reaches green, speed limit kept`, () => {
      const r = play({ screenAngle: 90, lean: 50, fps: 60, jitter: 0.3, noiseDeg: 1, seed: sensitivity + deg, seconds: 180, sensitivity, player: cornerPlayer(deg, 0.2) });
      assert.ok(r.state.finished, `stuck at ${Math.round(100 * r.state.s / TR.length)}%`);
      assert.ok(r.maxSpeed <= config.physics.maxSpeed + 1e-9, 'speed limit');
      return `${r.t.toFixed(1)} s`;
    });
  }
  test(`${sensitivity}%: held still with 1 deg sensor noise for 30 s, no drift`, () => {
    const r = play({ screenAngle: 90, lean: 50, fps: 60, jitter: 0.3, noiseDeg: 1, seed: sensitivity, seconds: 30, sensitivity, player: () => ({ side: 0, fwd: 0 }) });
    assert.ok(r.path < 3, `drifted ${r.path.toFixed(1)} px`);
  });
}

console.log('frame rate');
const ref = play({ screenAngle: 90, lean: 50, fps: 60, jitter: 0, noiseDeg: 0, seconds: 90, player: cornerPlayer(15, 0.2) });
for (const fps of [20, 30, 120, 144]) {
  test(`${fps} fps with uneven frames gives the same run as 60 fps (within 10%)`, () => {
    const r = play({ screenAngle: 90, lean: 50, fps, jitter: 0.5, noiseDeg: 0, seed: fps, seconds: 90, player: cornerPlayer(15, 0.2) });
    assert.ok(r.state.finished, 'finishes');
    assert.ok(Math.abs(r.t - ref.t) / ref.t < 0.10, `${r.t.toFixed(2)} s vs ${ref.t.toFixed(2)} s at 60 fps`);
    return `${r.t.toFixed(1)} s vs ${ref.t.toFixed(1)} s`;
  });
}
test('very long frames (2 s each, like a stalled or hidden tab) are cut short: no big jumps', () => {
  const r = play({ screenAngle: 90, lean: 50, fps: 0.5, seconds: 3, player: () => ({ side: -18, fwd: 18 }) });
  const cap = config.physics.maxSpeed * config.loop.maxFrameTime;
  assert.ok(r.maxFrameMove <= cap + 1e-6, `moved ${r.maxFrameMove.toFixed(1)} px in one frame (cap ${cap.toFixed(0)})`);
  return `largest move in one frame ${r.maxFrameMove.toFixed(1)} px, cap ${cap.toFixed(0)} px`;
});

console.log('holding still');
for (const lean of [0, 45, 80]) {
  test(`held still at ${lean} deg with 1 deg sensor noise for 30 s: marble stays put`, () => {
    const r = play({ screenAngle: 270, lean, fps: 60, jitter: 0.3, noiseDeg: 1, seed: lean + 3, seconds: 30, player: () => ({ side: 0, fwd: 0 }) });
    assert.ok(r.path < 3, `drifted ${r.path.toFixed(1)} px`);
    return `moved ${r.path.toFixed(2)} px`;
  });
}

console.log('other situations');
test('tipping back toward red returns the marble to the start, and it stops there', () => {
  let phase = 0;
  const fwdPlayer = cornerPlayer(15, 0.1);
  const r = play({ screenAngle: 90, lean: 50, fps: 60, noiseDeg: 0.5, seconds: 20, stopAtFinish: false, player: (st, t) => {
    if (phase === 0 && st.s > 300) phase = 1;
    if (phase === 0) return fwdPlayer(st, t);
    const d = routeAhead(Math.max(0, st.s - 25), 25); // tip toward where the route came from
    return { side: (d.x < 0 ? 1 : -1) * 10.6, fwd: (d.y < 0 ? 1 : -1) * 10.6 };
  } });
  assert.ok(r.state.s < 1 && r.state.s >= 0, `ended at s=${r.state.s.toFixed(1)}`);
  assert.ok(!r.state.finished);
});
test('after reaching green, any tilt keeps it on green', () => {
  let done = false, n = 0;
  const go = cornerPlayer(15, 0.1);
  const r = play({ screenAngle: 90, lean: 50, fps: 60, seconds: 60, stopAtFinish: false, player: (st, t) => {
    if (st.finished) { done = true; n++; return { side: n % 120 < 60 ? -25 : 25, fwd: n % 90 < 45 ? 25 : -25 }; }
    return go(st, t);
  } });
  assert.ok(done && r.state.finished && atGreen(r.state) < 0.5);
});
test('turning the device round to the other landscape mid-game does not send the marble off', () => {
  const win = { addEventListener() {}, orientation: 90 };
  const input = new tilt.TiltInput(win); input._listen();
  input._onOrientation(eulerFromR(pose(90, 50, 0, 0)));
  win.orientation = -90;
  const st = physics.createState(); st.s = 400;
  const toDiagonal = physics.createDiagonalControl(config.controls.switchMargin);
  for (let i = 0; i < 240; i++) {
    input._onOrientation(eulerFromR(pose(270, 50, 0, 0)));
    physics.step(st, TR, toDiagonal(input.raw), 1 / 120, config.physics);
  }
  assert.ok(Math.abs(st.s - 400) < 1, `moved ${Math.abs(st.s - 400).toFixed(1)} px`);
});

console.log('straight-tilt player (for information: straight tilts are not controls of their own)');
for (const deg of [10, 15, 25]) {
  const r = play({ screenAngle: 90, lean: 50, fps: 60, jitter: 0.3, noiseDeg: 1, seed: deg, seconds: 90, player: straightPlayer(deg, 0.2) });
  const at = TR.sample(r.state.s);
  console.log(`  info ${deg} deg straight tips only: ${r.state.finished ? 'reaches green in ' + r.t.toFixed(1) + ' s' : 'does not reach green in 90 s (stopped at ' + Math.round(100 * r.state.s / TR.length) + '% of the route, at (' + at.x.toFixed(0) + ', ' + at.y.toFixed(0) + '), route heading ' + JSON.stringify(routeAhead(r.state.s, 25), (k, v) => typeof v === 'number' ? +v.toFixed(2) : v) + ')'}`);
}

console.log('game page files');
const html = fs.readFileSync(path.join(ROOT, 'game/index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]).filter(u => !/^(https?:|data:)/.test(u));
test('every file the page links to exists', () => {
  const missing = refs.map(u => u.split('?')[0]).filter(f => !fs.existsSync(path.join(ROOT, 'game', f)));
  assert.deepStrictEqual(missing, []);
  return refs.length + ' files';
});
test('all js and css links carry the same ?v= version', () => {
  const code = refs.filter(u => /\.(js|css)(\?|$)/.test(u));
  const versions = new Set(code.map(u => (u.match(/\?v=(\w+)/) || [])[1]));
  assert.ok(!versions.has(undefined), 'a link has no ?v=: ' + code.filter(u => !/\?v=/.test(u)).join(', '));
  assert.strictEqual(versions.size, 1, 'mixed versions: ' + [...versions].join(', '));
  return 'v=' + [...versions][0];
});
test('images the code swaps in exist (audio off/on, close)', () => {
  const js = fs.readFileSync(path.join(ROOT, 'game/js/game.js'), 'utf8');
  const imgs = [...js.matchAll(/'(assets\/[^']+)'/g)].map(m => m[1]);
  assert.ok(imgs.length >= 2);
  for (const f of imgs) assert.ok(fs.existsSync(path.join(ROOT, 'game', f)), f);
});
test('script order: debug.js loads before game.js, config.js first', () => {
  const order = refs.filter(u => /\.js/.test(u)).map(u => u.split('?')[0]);
  assert.strictEqual(order[0], 'js/config.js');
  assert.ok(order.indexOf('js/debug.js') < order.indexOf('js/game.js'));
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
