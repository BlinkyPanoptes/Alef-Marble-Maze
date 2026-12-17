/* Alef Marble Maze: wiring, rendering and the frame loop. */
(function () {
  'use strict';

  var A = window.AlefMaze;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var STAGE_W = 720, STAGE_H = 540;

  var CONFIG = A.config; // every tunable value lives in js/config.js

  var stage = document.getElementById('stage');
  var trackSvg = document.getElementById('track');
  var piecesSvg = document.getElementById('pieces');
  var btnAudio = document.getElementById('btn-audio');
  var btnClose = document.getElementById('btn-close');

  // ---- Scaling: keep the 720x540 board at 4:3, as large as the frame allows.
  function fit() {
    var s = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    stage.style.width = (STAGE_W * s) + 'px';
    stage.style.height = (STAGE_H * s) + 'px';
    stage.style.fontSize = (16 * s) + 'px'; // HTML text on the board (the slider) scales with it
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  fit();

  function el(name, attrs, parent) {
    var node = document.createElementNS(SVG_NS, name);
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(node);
    return node;
  }

  // ---- Engraved groove: every layer uses the one route path.
  var groove = trackSvg.querySelector('#groove');
  var routePath = null;
  var LAYERS = [                     // [class, offset] - offsets fake the carved bevel
    ['g-highlight', '0.8 1.4'],
    ['g-rim', null],
    ['g-wall', null],
    ['g-floor', '0.4 1'],
    ['g-dots', null]
  ];
  LAYERS.forEach(function (layer) {
    var attrs = { d: A.geometry.pathD, 'class': layer[0] };
    if (layer[1]) attrs.transform = 'translate(' + layer[1] + ')';
    var p = el('path', attrs, groove);
    if (layer[0] === 'g-rim') routePath = p; // untransformed layer: used for the physics
  });

  // ---- Green target circle and red marble (separate layer from the track).
  // Both: cream rim, coloured face, thin inner edge. The green one also carries
  // the reference's checkered flag.
  function plainCircle(parent, r, fill) {
    el('circle', { 'class': 'piece-rim', r: r }, parent);
    el('circle', { 'class': 'piece-face', r: r - 3.5, fill: fill }, parent);
    el('circle', { 'class': 'piece-edge', r: r - 3.5 }, parent);
  }

  var end = A.geometry.end;
  var target = el('g', { id: 'target', transform: 'translate(' + end.x + ' ' + end.y + ')' }, piecesSvg);
  plainCircle(target, CONFIG.pieces.targetRadius, 'url(#green-fill)');
  (function checkeredFlag(r) {
    var k = (r - 3.5) / 15;
    var f = el('g', { 'class': 'marker-flag', transform: 'scale(' + k + ')' }, target);
    el('line', { x1: -5.5, y1: 8, x2: -5.5, y2: -8 }, f);
    for (var row = 0; row < 2; row++) {
      for (var col = 0; col < 3; col++) {
        el('rect', {
          x: -5 + col * 3.6, y: -8 + row * 3.6, width: 3.6, height: 3.6,
          'class': (row + col) % 2 ? 'flag-dark' : 'flag-light'
        }, f);
      }
    }
  })(CONFIG.pieces.targetRadius);

  // The red marble starts on the route's start point and rolls to the green centre.
  var marble = el('g', { id: 'marble' }, piecesSvg);
  var mr = CONFIG.pieces.marbleRadius;
  el('ellipse', { 'class': 'marble-shadow', cx: 1.5, cy: 2.5, rx: mr, ry: mr * 0.92 }, marble);
  plainCircle(marble, mr, 'url(#red-fill)');

  // ---- Sensitivity: multiplies gravity, on a copy of the physics values.
  var physicsParams = {};
  for (var key in CONFIG.physics) physicsParams[key] = CONFIG.physics[key];
  var STORE_KEY = 'alefMaze.sensitivity';
  function clampPercent(p) {
    var t = CONFIG.tuning;
    p = Math.round(p / t.sliderStep) * t.sliderStep;
    return Math.min(t.sliderMax, Math.max(t.sliderMin, p));
  }
  function setSensitivity(percent) {
    physicsParams.gravity = CONFIG.physics.gravity * percent / 100;
  }
  var sensitivityPercent = Math.round(CONFIG.tuning.sensitivity * 100);
  setSensitivity(sensitivityPercent);

  // Sensitivity slider (config.tuning.showSensitivitySlider), large, in the
  // bottom band, no text: [-] arrow - track - arrow [+]. Tapping - or + moves
  // it one step. The value is kept on the device, so a reload keeps it.
  var MINUS_ICON =
    '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14.5" class="sens-disc"/>' +
    '<path d="M9 16H23" class="sens-sign"/></svg>';
  var PLUS_ICON =
    '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14.5" class="sens-disc"/>' +
    '<path d="M9 16H23M16 9V23" class="sens-sign"/></svg>';
  var ARROW_LEFT = '<svg viewBox="0 0 12 16" aria-hidden="true"><path d="M11 1L1 8L11 15Z"/></svg>';
  var ARROW_RIGHT = '<svg viewBox="0 0 12 16" aria-hidden="true"><path d="M1 1L11 8L1 15Z"/></svg>';

  if (CONFIG.tuning.showSensitivitySlider) (function () {
    try {
      var saved = parseFloat(window.localStorage.getItem(STORE_KEY));
      if (saved) sensitivityPercent = clampPercent(saved);
    } catch (err) { /* storage blocked: start from the config value */ }
    setSensitivity(sensitivityPercent);

    function part(cls, html) {
      var span = document.createElement('span');
      span.className = cls;
      span.innerHTML = html;
      return span;
    }
    var box = document.createElement('div');
    box.id = 'sensitivity';
    var range = document.createElement('input');
    range.type = 'range';
    range.id = 'sensitivity-range';
    range.setAttribute('aria-label', 'Sensitivity'); // for screen readers only, not shown
    range.min = CONFIG.tuning.sliderMin;
    range.max = CONFIG.tuning.sliderMax;
    range.step = CONFIG.tuning.sliderStep;
    range.value = sensitivityPercent;
    var minus = part('sens-step', MINUS_ICON);
    var plus = part('sens-step', PLUS_ICON);
    box.appendChild(minus);
    box.appendChild(part('sens-arrow', ARROW_LEFT));
    box.appendChild(range);
    box.appendChild(part('sens-arrow', ARROW_RIGHT));
    box.appendChild(plus);
    stage.appendChild(box);

    function apply(percent) {
      sensitivityPercent = clampPercent(percent);
      range.value = sensitivityPercent;
      setSensitivity(sensitivityPercent);
      try { window.localStorage.setItem(STORE_KEY, String(sensitivityPercent)); } catch (err) {}
    }
    range.addEventListener('input', function () { apply(parseFloat(range.value)); });
    minus.addEventListener('click', function () { apply(sensitivityPercent - CONFIG.tuning.sliderStep); });
    plus.addEventListener('click', function () { apply(sensitivityPercent + CONFIG.tuning.sliderStep); });
    // Using the slider must not count as the start tap.
    box.addEventListener('click', function (e) { e.stopPropagation(); });
  })();

  // ---- Game state.
  var track = A.Track.fromSvgPath(routePath, 1);
  var state = A.physics.createState();
  var tilt = new A.tilt.TiltInput(window);
  var smoothed = { x: 0, y: 0 };
  var control = { x: 0, y: 0 }; // what the marble responds to (see config.controls)
  var toDiagonal = A.physics.createDiagonalControl(CONFIG.controls.switchMargin);
  var sensorState = 'idle'; // idle | pending | granted | denied | unsupported

  function drawMarble() {
    var p = track.sample(state.s);
    marble.setAttribute('transform', 'translate(' + p.x.toFixed(2) + ' ' + p.y.toFixed(2) + ')');
  }
  drawMarble();

  // ---- Test overlay (only with ?debug=1 in the address; see js/debug.js).
  var debugUpdate = A.debug && A.debug.enabled(window.location.search) ?
    A.debug.createOverlay(stage, CONFIG) : null;
  function drawDebug() {
    if (debugUpdate) debugUpdate({ track: track, state: state, tilt: smoothed, control: control, sensorState: sensorState, hasReading: tilt.hasReading,
      screenAngle: tilt.angle, reportedAngle: tilt.reportedAngle });
  }

  // ---- Start: a tap anywhere on the board turns the sensors on, and the
  // pose at that moment becomes neutral. Later taps do nothing unless the
  // sensors could not be started (then the next tap tries again).
  // A host page (the SCORM package's Play button) can start the game the same
  // way through AlefMaze.game.start(), called inside its own tap.
  function startSensors() {
    if (sensorState === 'pending' || sensorState === 'granted') return;
    sensorState = 'pending';
    tilt.start().then(function (result) { sensorState = result; });
  }
  stage.addEventListener('click', startSensors);

  // ---- Buttons. They must not count as the start tap.
  var audioOn = true;
  btnAudio.addEventListener('click', function (e) {
    e.stopPropagation();
    audioOn = !audioOn;
    btnAudio.setAttribute('aria-pressed', String(audioOn));
    btnAudio.querySelector('img').src = audioOn ? 'assets/btn-audio-on.png' : 'assets/btn-audio-off.png';
    // Audio behaviour is not defined yet: this only switches the button state.
  });

  btnClose.addEventListener('click', function (e) {
    e.stopPropagation();
    // The game itself does nothing on X. A host page sets AlefMaze.game.onClose
    // (the SCORM package reports completion to the LMS there).
    if (typeof A.game.onClose === 'function') A.game.onClose();
  });

  // ---- Hooks for a host page.
  A.game = {
    start: startSensors,
    onClose: null,
    getSensitivity: function () { return sensitivityPercent; }
  };

  // ---- Frame loop: fixed physics steps, independent of display refresh rate.
  var last = null, acc = 0;
  function frame(now) {
    var dt = last === null ? 0 : Math.min((now - last) / 1000, CONFIG.loop.maxFrameTime);
    last = now;

    if (tilt.hasReading) {
      var k = 1 - Math.exp(-dt / CONFIG.tilt.smoothing);
      smoothed.x += (tilt.raw.x - smoothed.x) * k;
      smoothed.y += (tilt.raw.y - smoothed.y) * k;
    }
    control = CONFIG.controls.diagonalOnly ? toDiagonal(smoothed) : smoothed;

    acc += dt;
    while (acc >= CONFIG.loop.fixedStep) {
      A.physics.step(state, track, control, CONFIG.loop.fixedStep, physicsParams);
      acc -= CONFIG.loop.fixedStep;
    }
    drawMarble();
    drawDebug();

    if (state.finished) return; // marble rests on the green centre
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);

  // Resume cleanly after the page was hidden (no huge catch-up step).
  document.addEventListener('visibilitychange', function () { last = null; });
})();
