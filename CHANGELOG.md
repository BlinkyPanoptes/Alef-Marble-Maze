# Changelog

## 2026-12-17: − and + at the ends of the sensitivity slider

- The slow and fast marble icons are replaced by − and + buttons (wooden discs). Each tap moves the slider one
  step (10%). The arrows stay until Sam confirms what they should show.
- File versions raised to `?v=6`.

## 2026-12-17: Sensitivity slider redesign (Sam's notes)

- The slider is now large and centred in the bottom band, below the letter, with no text: a slow marble icon on
  the left, a fast marble icon on the right, an arrow at each end of the groove-like track, and a red marble as
  the thumb. Same range (100% to 300%), same behaviour (kept on the device, does not start the game).
- The `?debug=1` readout box moved from the bottom band to the upper-left of the top band.
- File versions raised to `?v=5`.

## 2026-12-14: Temporary sensitivity slider

Requested by the PM to find the best sensitivity on the iPad.

- Slider in the upper-left of the top band, 100% to 300% in 10% steps (`config.tuning`). It multiplies
  `physics.gravity`; the speed limit stays the same. The value is kept on the device across reloads. Using it
  does not start the game. `tuning.showSensitivitySlider: false` removes it.
- 26 new play-check tests: every setting from 100% to 300% finishes the route at 6 to 25 degrees of tilt, keeps
  the speed limit, and does not drift when held still (60 in all).
- File versions raised to `?v=4`. SCORM package rebuilt with the slider.

## 2026-12-14: iPad direction fix, SCORM package

The PM reported on an iPad: tilting bottom-right did not send the marble that way.

- Screen orientation cross-check (`tilt.js`): iPad Safari does not give `window.orientation`, and on an iPad
  older than iPadOS 16.4 `screen.orientation` is missing too, so the game read every tilt turned by 90°. At the
  start tap the game now also works out the screen angle from gravity (a tablet is held leaning back), and
  corrects the browser's report when it clearly disagrees. Not verified on a real iPad yet.
- 22 new unit tests for iPads whose browser reports the angle correctly, not at all, or as the other landscape
  (63 in all). With the correction switched off, 13 of them fail, so they catch the problem.
- Test overlay: the last line shows the screen angle used, and "(browser said ..., corrected)" when corrected.
- `game.js`: hooks for a host page, `AlefMaze.game.start()` (same as the board tap) and
  `AlefMaze.game.onClose` (run on X). The game itself behaves as before.
- File versions raised to `?v=3`.
- SCORM 1.2 package: `python tools/build_scorm.py` builds `dist/Alef-Marble-Maze-SCORM.zip` from `game/` and the
  company template (Part A of `SCORM Master/instructions.md`): white loader, Play starts the game and the
  sensors, X completes the activity, art as WebP, no test overlay. `dist/` is git-ignored.

## 2026-12-10: Diagonal-only controls

Confirmed by the PM: the controls are the four slanted tilts (up-left, up-right, down-left, down-right), with no
straight left, right, up or down control.

- Every tilt now counts as the nearest slanted direction, at its full strength (`physics.createDiagonalControl`).
  A straight sideways tilt keeps the upper or lower side it was last on, so it does not flicker. New settings
  `controls.diagonalOnly` and `controls.switchMargin` in `config.js`.
- The marble still follows the groove. Every corner can still be rounded, and the whole route takes 11.1 s at 15
  degrees (was 10.5 s).
- Test overlay: the blue arrow now shows the slanted control the marble responds to. The box shows
  "Control: ..." with the raw tilt in brackets, and the tilt dot has the four slanted directions marked.
- The game page's js and css links now carry a version number (`?v=2`), so a phone never mixes new and old files
  from its cache.
- Tests: 6 new unit tests (41 in all); the route check uses the same controls as the game.

## 2026-12-10: Checkered flag back on the green circle

- Restored the checkered flag on the green circle, as in the reference. Its earlier removal was a mistake. Same
  flag as the first implementation, scaled to the 21 px circle. The red marble stays plain. Movement unchanged.

## 2026-12-10: Test overlay for tilt and movement direction

- Added a test overlay (`game/js/debug.js`), shown only when the address ends in `?debug=1`:
  - blue arrow on the marble: the tilt, the way the board slopes downhill
  - yellow arrow: where the marble is actually rolling, longer when faster
  - dashed white line: the groove's direction at the marble, the only two ways it can roll
  - box in the bottom band: tilt dot (like a joystick) and the same information in words, with the tilt angle and
    sensor status
- Without `?debug=1` the game draws nothing extra. Movement mechanics unchanged.

## 2026-12-10: Audio button next to the X

- Moved the audio button from the upper-left to the upper-right of the top band, just left of the X button
  (12 px gap, same size and height). Nothing else changed.

## 2026-12-10: Bug check

- Fixed: "level" (set by the start tap) was stored relative to the device body. Turning the iPad round to the
  other landscape orientation mid-game read as an almost full tilt, and the marble raced off with no way to
  reset. It is now stored relative to the screen the player sees.
- Added physical-pose tests (`dev/tests/run-tests.js`): the tilt directions are right in both landscape
  orientations at any holding angle, as long as the device reports its sensors and screen orientation the
  standard way.
- Added `dev/tests/route-check.js`: every sharp corner on the real route can be rounded.
- The sensor check page (`dev/sensor-check.html`) now starts on its own and explains its status in plain words.

## 2026-12-10: The red circle is the marble

Confirmed after the first test on a phone: the red ball in the mockup is the marble, and its arrow was a
direction hint.

- Removed the blue marble and the separate red start marker. The red circle now rolls along the route from the
  start to the green circle. It looks the same as before: plain, with a cream rim, plus a soft shadow.
- Sizes stay enlarged: red marble and green circle both 21 px radius (`pieces.marbleRadius`,
  `pieces.targetRadius` in `config.js`; `pieces.markerRadius` was removed).
- Movement mechanics and tuning values unchanged.
- Added `dev/sensor-check.html` (dev only) to check the tilt directions on a real device.

## 2026-12-10: Plain markers, one tuning file

Requested in the review of the first implementation. Movement mechanics unchanged.

- Removed the checkered flag from the green circle. Both markers are now plain circles. Sizes unchanged
  (21 px radius).
- Moved every tunable value into `game/js/config.js`: physics, tilt smoothing, loop timing and piece sizes. The
  values are the same, so the iPad tuning only touches this one file. `physics.js` no longer holds its own
  defaults. The unit tests read `config.js`.
- Kept as they are, by decision: audio button upper-left, X upper-right, blue glass marble, groove width, Alef
  proportions.

## 2026-12-10: First implementation of the core mechanics

Built from the requirements approved in chat on 2026-12-10, which confirmed the centre-line SVG path approach.

- Added `game/` (the Storyline Web Object): wooden panel, engraved Alef groove, red and green circles, marble, X
  button and audio toggle.
- Traced the Alef route from `Alef Marble Maze.jpeg` with `tools/trace_centerline.py` and
  `tools/build_geometry.py`. The route is one open SVG path from the red centre to the green centre, fitted
  between the panel's bands at 0.77 of the reference size.
- Marble motion along the route, driven by tilt (`physics.js`). It can move forwards and backwards, has friction,
  damping, a speed cap and a speed loss at corners, cannot take a shortcut, and stops on green.
- iPad tilt input (`tilt.js`): permission requested on the start tap, neutral pose set by the start tap,
  landscape and portrait mapping, smoothing.
- The red start circle has no arrow (requirement change). Both circles are enlarged (21 px radius, previously
  about 15 px at this scale).
- X button: visual only, Storyline behaviour pending. Audio button: switches between the two images only.
- Added the dev-only tilt simulator (`dev/tilt-simulator.html`) and unit tests (`dev/tests/run-tests.js`).
