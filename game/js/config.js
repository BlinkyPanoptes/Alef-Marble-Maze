/* Alef Marble Maze: all tunable values in one place.
 *
 * These are starting values chosen on desktop with simulated tilt. They have
 * NOT been tuned on an iPad yet: adjust them after testing on the device.
 * Changing them never changes the route's shape or where the marble can go.
 *
 * Tilt below is measured as sin(angle away from the neutral pose):
 *   5 deg = 0.087, 10 deg = 0.174, 15 deg = 0.259, 20 deg = 0.342, 30 deg = 0.5
 */
(function (root) {
  'use strict';

  var config = {
    physics: {
      // Acceleration along the groove at 90 degrees of tilt (px/s^2).
      // Main sensitivity control: higher = faster response to the same tilt.
      // At 15 degrees the marble accelerates at gravity * 0.259.
      gravity: 1500,

      // Tilt ignored around the neutral pose (sin of angle, 0.035 = about 2 degrees).
      // Higher = steadier when the iPad is held still, but less responsive.
      deadzone: 0.035,

      // Constant slow-down while rolling (px/s^2). Also holds the marble still on
      // tilts smaller than rollingResistance / gravity (here about 2 degrees
      // on top of the dead zone).
      rollingResistance: 45,

      // Speed-proportional drag (1/s). Higher = the marble coasts less.
      damping: 0.6,

      // Speed limit (px/s). The whole route is about 1850 px long.
      maxSpeed: 380,

      // Speed lost on bends: speed kept after turning by an angle (radians) is
      // e^(-cornerLoss * angle). 0.25 keeps 46% through a 180 degree turn.
      cornerLoss: 0.25
    },

    controls: {
      // true: the marble responds only to the four slanted tilts (up-left,
      // up-right, down-left, down-right); every tilt counts as the nearest of
      // them. false: any tilt direction (the earlier behaviour).
      diagonalOnly: true,

      // How far (sin of angle, 0.03 = about 2 degrees) a tilt must cross to the
      // other side before the diagonal switches, e.g. from up-left to down-left.
      switchMargin: 0.03
    },

    tilt: {
      // Sensor low-pass time constant (s). Higher = smoother but laggier.
      smoothing: 0.06
    },

    loop: {
      fixedStep: 1 / 120,  // physics step (s); movement does not depend on frame rate
      maxFrameTime: 0.1    // longer frames (tab switch, hiccup) are cut short (s)
    },

    tuning: {
      // On-screen sensitivity slider, large, in the bottom band, no text (slow
      // marble icon on the left, fast marble icon on the right). Added by the PM
      // on 2026-12-14; redesigned to Sam's notes on 2026-12-17. false removes it.
      showSensitivitySlider: true,

      // How strongly the marble responds to tilt: multiplies physics.gravity.
      // 1 = 100% (the values above). The speed limit (maxSpeed) stays the same.
      sensitivity: 1,

      // Slider range and step, in percent.
      sliderMin: 100,
      sliderMax: 300,
      sliderStep: 10
    },

    pieces: {
      // Visual sizes (game px, on the 720 x 540 board), rim included. Visual only:
      // the route and where the marble can go do not change with them.
      marbleRadius: 21,    // the red marble
      targetRadius: 21     // the green target circle
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = config;
  else (root.AlefMaze = root.AlefMaze || {}).config = config;
})(this);
