/* The route as an arc-length lookup table.
 *
 * Built from the same SVG path that draws the groove, so what the player sees
 * and where the marble can go are one and the same geometry. Position along
 * the route is the distance s from the start (red centre, s = 0) to the end
 * (green centre, s = length).
 */
(function (root) {
  'use strict';

  /* length: total route length. pointAt(d) -> {x, y}. step: sample spacing. */
  function Track(length, pointAt, step) {
    step = step || 1;
    var n = Math.max(2, Math.ceil(length / step) + 1);
    this.length = length;
    this.step = length / (n - 1);
    this.n = n;
    this.x = new Float64Array(n);
    this.y = new Float64Array(n);
    this.tx = new Float64Array(n);
    this.ty = new Float64Array(n);
    this.turn = new Float64Array(n); // cumulative absolute turning (radians)

    var i;
    for (i = 0; i < n; i++) {
      var p = pointAt(Math.min(i * this.step, length));
      this.x[i] = p.x;
      this.y[i] = p.y;
    }
    for (i = 0; i < n; i++) {
      var a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      var dx = this.x[b] - this.x[a], dy = this.y[b] - this.y[a];
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      this.tx[i] = dx / len;
      this.ty[i] = dy / len;
    }
    for (i = 1; i < n; i++) {
      var c = this.tx[i - 1] * this.tx[i] + this.ty[i - 1] * this.ty[i];
      var sn = this.tx[i - 1] * this.ty[i] - this.ty[i - 1] * this.tx[i];
      this.turn[i] = this.turn[i - 1] + Math.abs(Math.atan2(sn, c));
    }
  }

  Track.fromSvgPath = function (pathEl, step) {
    return new Track(pathEl.getTotalLength(), function (d) {
      return pathEl.getPointAtLength(d);
    }, step);
  };

  Track.prototype._index = function (s) {
    var f = Math.min(Math.max(s, 0), this.length) / this.step;
    var i = Math.min(Math.floor(f), this.n - 2);
    return { i: i, t: f - i };
  };

  /* Position and unit tangent (direction of increasing s) at distance s. */
  Track.prototype.sample = function (s) {
    var k = this._index(s), i = k.i, t = k.t;
    var tx = this.tx[i] + (this.tx[i + 1] - this.tx[i]) * t;
    var ty = this.ty[i] + (this.ty[i + 1] - this.ty[i]) * t;
    var len = Math.sqrt(tx * tx + ty * ty) || 1;
    return {
      x: this.x[i] + (this.x[i + 1] - this.x[i]) * t,
      y: this.y[i] + (this.y[i + 1] - this.y[i]) * t,
      tx: tx / len,
      ty: ty / len
    };
  };

  /* Total direction change (radians) of the route between s0 and s1. */
  Track.prototype.turnBetween = function (s0, s1) {
    var a = this._index(s0), b = this._index(s1);
    var ka = this.turn[a.i] + (this.turn[a.i + 1] - this.turn[a.i]) * a.t;
    var kb = this.turn[b.i] + (this.turn[b.i + 1] - this.turn[b.i]) * b.t;
    return Math.abs(kb - ka);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Track;
  else (root.AlefMaze = root.AlefMaze || {}).Track = Track;
})(this);
