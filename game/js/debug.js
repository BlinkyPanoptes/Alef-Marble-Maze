/* Alef Marble Maze: test overlay, shown only when the page address ends in
 * ?debug=1. It is not part of the game and draws nothing otherwise.
 *
 * On the marble:
 *   blue arrow   - the control the marble responds to: one of the four slanted
 *                  directions when config.controls.diagonalOnly is on, else the raw tilt
 *   yellow arrow - where the marble is actually rolling (length = speed)
 *   dashed line  - the groove's direction at the marble: the only two ways it can roll
 * Box in the bottom band: a dot for the raw tilt (like a joystick; the faint
 * slanted lines are the four control directions) and the same information in words.
 */
(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var TILT_COLOR = '#2f7df6';
  var MOVE_COLOR = '#ffd21f';

  function enabled(search) {
    return /[?&]debug(=1|=true)?(&|$)/.test(search || '');
  }

  function el(name, attrs, parent) {
    var node = document.createElementNS(SVG_NS, name);
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(node);
    return node;
  }

  /* Screen direction of a vector (x right, y down) in words. */
  function directionWords(x, y) {
    var m = Math.sqrt(x * x + y * y);
    if (m === 0) return '';
    var parts = [];
    if (Math.abs(y) > 0.38 * m) parts.push(y < 0 ? 'UP' : 'DOWN');
    if (Math.abs(x) > 0.38 * m) parts.push(x < 0 ? 'LEFT' : 'RIGHT');
    return parts.join('-');
  }

  /* Path for an arrow from (x, y) along unit (ux, uy), len px long. */
  function arrowD(x, y, ux, uy, len) {
    var ex = x + ux * len, ey = y + uy * len;
    var h = Math.min(9, len * 0.6), w = h * 0.6;
    var bx = ex - ux * h, by = ey - uy * h;
    return 'M' + x.toFixed(1) + ' ' + y.toFixed(1) + 'L' + bx.toFixed(1) + ' ' + by.toFixed(1) +
      'M' + ex.toFixed(1) + ' ' + ey.toFixed(1) +
      'L' + (bx - uy * w).toFixed(1) + ' ' + (by + ux * w).toFixed(1) +
      'L' + (bx + uy * w).toFixed(1) + ' ' + (by - ux * w).toFixed(1) + 'Z';
  }

  function arrow(parent, color) {
    var g = el('g', {}, parent);
    var props = { fill: color, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
    var under = el('path', Object.assign({ stroke: 'rgba(0,0,0,0.55)', 'stroke-width': 6 }, props), g);
    var over = el('path', Object.assign({ stroke: color, 'stroke-width': 3 }, props), g);
    return {
      set: function (d) { under.setAttribute('d', d); over.setAttribute('d', d); g.style.display = d ? '' : 'none'; }
    };
  }

  /* Builds the overlay inside the stage. Returns update(info) to call each frame. */
  function createOverlay(stage, config) {
    var svg = el('svg', { id: 'debug', viewBox: '0 0 720 540', 'aria-hidden': 'true' });
    svg.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;';
    stage.appendChild(svg);

    // Groove direction, tilt and movement arrows at the marble.
    var groove = el('line', { stroke: 'rgba(255,255,255,0.85)', 'stroke-width': 2, 'stroke-dasharray': '4 4' }, svg);
    var tiltArrow = arrow(svg, TILT_COLOR);
    var moveArrow = arrow(svg, MOVE_COLOR);

    // Readout box in the bottom band, left of the letter's lowest curve, clear of the route.
    var box = el('g', { 'font-family': 'Arial, Helvetica, sans-serif', 'font-size': 11.5, 'font-weight': 'bold' }, svg);
    el('rect', { x: 28, y: 456, width: 312, height: 60, rx: 8, fill: 'rgba(30,15,5,0.78)' }, box);
    var cx = 58, cy = 486, R = 25, FULL = 0.5; // dot at the edge = 30 degrees
    el('circle', { cx: cx, cy: cy, r: R, fill: 'rgba(255,255,255,0.08)', stroke: 'rgba(255,255,255,0.5)', 'stroke-width': 1 }, box);
    el('circle', { cx: cx, cy: cy, r: R * config.physics.deadzone / FULL, fill: 'none', stroke: 'rgba(255,255,255,0.5)', 'stroke-width': 1 }, box);
    el('path', { d: 'M' + (cx - R) + ' ' + cy + 'H' + (cx + R) + 'M' + cx + ' ' + (cy - R) + 'V' + (cy + R), stroke: 'rgba(255,255,255,0.25)', 'stroke-width': 1 }, box);
    el('path', { d: 'M' + (cx - R * 0.7071) + ' ' + (cy - R * 0.7071) + 'L' + (cx + R * 0.7071) + ' ' + (cy + R * 0.7071) +
      'M' + (cx - R * 0.7071) + ' ' + (cy + R * 0.7071) + 'L' + (cx + R * 0.7071) + ' ' + (cy - R * 0.7071),
      stroke: TILT_COLOR, 'stroke-opacity': 0.55, 'stroke-width': 1, 'stroke-dasharray': '2 2' }, box);
    var dot = el('circle', { cx: cx, cy: cy, r: 5, fill: TILT_COLOR, stroke: '#fff', 'stroke-width': 1.5 }, box);

    function line(y, color) { return el('text', { x: 94, y: y, fill: color }, box); }
    var tTilt = line(471, TILT_COLOR);
    var tAngle = line(484.5, '#ffffff');
    var tMove = line(498, MOVE_COLOR);
    var tSensor = line(511.5, 'rgba(255,255,255,0.75)');

    return function update(info) {
      var p = info.track.sample(info.state.s);
      var t = info.tilt, m = Math.sqrt(t.x * t.x + t.y * t.y);
      var deg = Math.asin(Math.min(m, 1)) * 180 / Math.PI;
      var level = m <= config.physics.deadzone;

      // Spirit-level dot: shows which way the board slopes.
      var k = Math.min(1, m / FULL) * R / (m || 1);
      dot.setAttribute('cx', (cx + t.x * k).toFixed(1));
      dot.setAttribute('cy', (cy + t.y * k).toFixed(1));

      // Groove axis through the marble.
      var L = 34;
      groove.setAttribute('x1', (p.x - p.tx * L).toFixed(1));
      groove.setAttribute('y1', (p.y - p.ty * L).toFixed(1));
      groove.setAttribute('x2', (p.x + p.tx * L).toFixed(1));
      groove.setAttribute('y2', (p.y + p.ty * L).toFixed(1));

      var c = info.control || t;
      tiltArrow.set(level ? '' : arrowD(p.x, p.y, c.x / m, c.y / m, 18 + Math.min(1, m / FULL) * 45));

      var v = info.state.v, speed = Math.abs(v), dir = v >= 0 ? 1 : -1;
      var mx = p.tx * dir, my = p.ty * dir;
      moveArrow.set(speed < 1 ? '' : arrowD(p.x, p.y, mx, my, 18 + Math.min(1, speed / config.physics.maxSpeed) * 45));

      tTilt.textContent = level ? 'Control: none (tilt inside dead zone)' :
        'Control: ' + directionWords(c.x, c.y) + '   (tilt: ' + directionWords(t.x, t.y) + ')';
      tAngle.textContent = 'Angle: ' + deg.toFixed(1) + '°   x ' + t.x.toFixed(2) + '  y ' + t.y.toFixed(2);
      tMove.textContent = info.state.finished ? 'Marble: on green, finished' :
        speed < 1 ? 'Marble: still' :
        'Marble: ' + directionWords(mx, my) + ', ' + Math.round(speed) + ' px/s ' + (v > 0 ? '(to green)' : '(to red)');
      tSensor.textContent = 'Sensors: ' + ({
        idle: 'off - tap the board to start',
        pending: 'starting...',
        granted: !info.hasReading ? 'on, no reading yet' :
          'on, screen ' + info.screenAngle + '\u00B0' +
          (info.screenAngle !== info.reportedAngle ? ' (browser said ' + info.reportedAngle + '\u00B0, corrected)' : ''),
        denied: 'permission refused - tap to retry',
        unsupported: 'not available on this device'
      }[info.sensorState] || info.sensorState);
    };
  }

  (root.AlefMaze = root.AlefMaze || {}).debug = { enabled: enabled, createOverlay: createOverlay, directionWords: directionWords };
})(this);
