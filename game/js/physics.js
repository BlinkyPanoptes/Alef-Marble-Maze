/* Marble motion along the route.
 *
 * The marble only moves along the route (state.s = distance from the red
 * centre). Tilt accelerates it by the component of "downhill" that lies along
 * the groove at its position, so tilting across the groove does nothing and
 * corners need the tilt to change. Both ends are closed: the red end stops the
 * marble, and arriving at the green end finishes the run and stops it.
 * Because the marble can only travel along the route, no shortcut exists.
 */
(function (root) {
  'use strict';

  function createState() {
    return { s: 0, v: 0, finished: false };
  }

  /* Remove the dead zone around neutral, keeping the response continuous. */
  function applyDeadzone(tilt, dz) {
    var m = Math.sqrt(tilt.x * tilt.x + tilt.y * tilt.y);
    if (m <= dz) return { x: 0, y: 0 };
    var k = (m - dz) / m;
    return { x: tilt.x * k, y: tilt.y * k };
  }

  /* Diagonal-only controls: the tilt counts only as one of the four slanted
   * directions (up-left, up-right, down-left, down-right), whichever is
   * nearest, at the full strength of the tilt. Straight left, right, up and
   * down are not directions of their own. Each axis keeps its last side until
   * the tilt crosses to the other side by more than `margin` (sin of angle), so
   * a straight sideways tilt does not flicker between the upper and lower
   * diagonal. Returns a function: tilt {x, y} -> control {x, y}. */
  function createDiagonalControl(margin) {
    var sx = 0, sy = 0;
    function side(v, current) {
      if (v > margin) return 1;
      if (v < -margin) return -1;
      return current || (v < 0 ? -1 : 1);
    }
    return function (tilt) {
      var m = Math.sqrt(tilt.x * tilt.x + tilt.y * tilt.y);
      sx = side(tilt.x, sx);
      sy = side(tilt.y, sy);
      var k = m * Math.SQRT1_2;
      return { x: sx * k, y: sy * k };
    };
  }

  /* Advance one fixed time step. tilt: screen-space downhill vector.
   * p: the physics values from config.js (gravity, deadzone, rollingResistance,
   * damping, maxSpeed, cornerLoss). */
  function step(state, track, tilt, dt, p) {
    if (state.finished) return state;
    var t = track.sample(state.s);
    var g = applyDeadzone(tilt, p.deadzone);
    var v = state.v + p.gravity * (g.x * t.tx + g.y * t.ty) * dt;

    var rr = p.rollingResistance * dt;
    if (Math.abs(v) <= rr) v = 0;
    else v -= v > 0 ? rr : -rr;

    v *= Math.exp(-p.damping * dt);
    if (v > p.maxSpeed) v = p.maxSpeed;
    else if (v < -p.maxSpeed) v = -p.maxSpeed;

    var s1 = state.s + v * dt;
    if (s1 <= 0) {
      s1 = 0;
      v = 0;
    } else if (s1 >= track.length) {
      s1 = track.length;
      v = 0;
      state.finished = true;
    } else {
      v *= Math.exp(-p.cornerLoss * track.turnBetween(state.s, s1));
    }
    state.s = s1;
    state.v = v;
    return state;
  }

  var api = { createState: createState, applyDeadzone: applyDeadzone, createDiagonalControl: createDiagonalControl, step: step };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.AlefMaze = root.AlefMaze || {}).physics = api;
})(this);
