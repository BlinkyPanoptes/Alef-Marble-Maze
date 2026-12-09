/* Device tilt -> screen-space "downhill" vector.
 *
 * Reads the W3C `deviceorientation` event (beta/gamma), turns it into the
 * direction of gravity in the device frame, re-references it to the neutral
 * pose captured at the first reading after start(), and rotates it into screen
 * coordinates (x right, y down) for the current screen orientation.
 *
 * The result is a 2D vector whose length is sin(tilt away from neutral):
 * 0 when the iPad is held in the neutral pose, up to 1 at 90 degrees.
 */
(function (root) {
  'use strict';

  var DEG = Math.PI / 180;

  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function normalize(a) {
    var n = Math.sqrt(dot(a, a)) || 1;
    return [a[0] / n, a[1] / n, a[2] / n];
  }

  /* Unit vector pointing at the ground, in the device frame
   * (x: right edge, y: top edge, z: out of the screen, all in the device's
   * natural portrait orientation), from the W3C Euler angles beta and gamma.
   * Flat, screen up: (0, 0, -1). Upright portrait: (0, -1, 0). */
  function downFromEuler(betaDeg, gammaDeg) {
    var b = betaDeg * DEG, g = gammaDeg * DEG;
    return [Math.cos(b) * Math.sin(g), -Math.sin(b), -Math.cos(b) * Math.cos(g)];
  }

  /* Row-major 3x3 rotation taking unit vector a onto unit vector b. */
  function rotationAligning(a, b) {
    var c = dot(a, b);
    if (c < -0.999999) {
      // Opposite vectors: half turn about any axis perpendicular to a.
      var u = normalize(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
      return [
        2 * u[0] * u[0] - 1, 2 * u[0] * u[1], 2 * u[0] * u[2],
        2 * u[1] * u[0], 2 * u[1] * u[1] - 1, 2 * u[1] * u[2],
        2 * u[2] * u[0], 2 * u[2] * u[1], 2 * u[2] * u[2] - 1
      ];
    }
    var v = cross(a, b), k = 1 / (1 + c);
    return [
      c + k * v[0] * v[0], k * v[0] * v[1] - v[2], k * v[0] * v[2] + v[1],
      k * v[1] * v[0] + v[2], c + k * v[1] * v[1], k * v[1] * v[2] - v[0],
      k * v[2] * v[0] - v[1], k * v[2] * v[1] + v[0], c + k * v[2] * v[2]
    ];
  }

  function applyMat(m, v) {
    return [
      m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
      m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
      m[6] * v[0] + m[7] * v[1] + m[8] * v[2]
    ];
  }

  /* Device-frame planar vector (dx right, dy toward top edge) -> screen
   * vector (x right, y down) for screen orientation angle 0/90/180/270
   * (-90 is accepted). 90 = landscape with the device turned counter-clockwise. */
  function deviceToScreen(dx, dy, angleDeg) {
    var n = ((Math.round(angleDeg) % 360) + 360) % 360;
    var a = -n * DEG;
    var ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a));
    var u = dx, v = -dy;
    return { x: u * ca - v * sa, y: u * sa + v * ca };
  }

  /* Current screen orientation angle. iOS Safari exposes window.orientation
   * (also inside iframes); newer browsers expose screen.orientation.angle. */
  function screenAngle(win) {
    if (typeof win.orientation === 'number') return win.orientation;
    var so = win.screen && win.screen.orientation;
    if (so && typeof so.angle === 'number') return so.angle;
    return 0;
  }

  /* Sensor wrapper. start() must be called synchronously inside a user
   * gesture (tap): iOS 13+ only shows the motion permission prompt then. */
  function TiltInput(win) {
    this.win = win;
    this.listening = false;
    this.neutral = null;   // screen-frame "down" captured as the neutral pose
    this.toNeutral = null; // rotation taking the neutral pose to "flat"
    this.raw = { x: 0, y: 0 };
    this.hasReading = false;
    this._onOrientation = this._onOrientation.bind(this);
  }

  /* Resolves 'granted', 'denied' or 'unsupported'. */
  TiltInput.prototype.start = function () {
    var self = this;
    var DOE = this.win.DeviceOrientationEvent;
    if (!DOE) return Promise.resolve('unsupported');
    if (typeof DOE.requestPermission === 'function') {
      var request;
      try {
        request = DOE.requestPermission();
      } catch (err) {
        return Promise.resolve('denied');
      }
      return Promise.resolve(request).then(function (state) {
        if (state === 'granted') self._listen();
        return state;
      }, function () { return 'denied'; });
    }
    this._listen();
    return Promise.resolve('granted');
  };

  TiltInput.prototype._listen = function () {
    this.neutral = null; // the next reading becomes the neutral pose
    this.hasReading = false;
    if (!this.listening) {
      this.win.addEventListener('deviceorientation', this._onOrientation);
      this.listening = true;
    }
  };

  TiltInput.prototype._onOrientation = function (e) {
    if (e.beta == null || e.gamma == null) return; // no sensor (desktop)
    var down = downFromEuler(e.beta, e.gamma);
    // Express "down" in screen axes first (x right, y up, z out of the screen),
    // so the neutral pose is kept relative to the screen the player sees. If
    // the player turns the device to the other landscape mid-game, holding it
    // the same way, the reading stays level instead of jumping.
    var s = deviceToScreen(down[0], down[1], screenAngle(this.win));
    var v = [s.x, -s.y, down[2]];
    if (!this.neutral) {
      this.neutral = v;
      this.toNeutral = rotationAligning(v, [0, 0, -1]);
    }
    var rel = applyMat(this.toNeutral, v);
    this.raw.x = rel[0];
    this.raw.y = -rel[1];
    this.hasReading = true;
  };

  var api = {
    downFromEuler: downFromEuler,
    rotationAligning: rotationAligning,
    applyMat: applyMat,
    deviceToScreen: deviceToScreen,
    screenAngle: screenAngle,
    TiltInput: TiltInput
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.AlefMaze = root.AlefMaze || {}).tilt = api;
})(this);
