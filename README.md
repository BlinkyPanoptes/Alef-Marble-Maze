# Alef Marble Maze

The player tilts an iPad to roll the red marble along a groove shaped like the outline of the Hebrew letter Alef
(א), from its starting point to the green circle. This is an HTML/CSS/JS game for a Storyline 360 Web Object, with a
720 × 540 board (4:3, landscape).

> Note: `DOCUMENTATION_STANDARD.md` refers to a 14-section `README_TEMPLATE.md`, but that template is not in
> this folder. This README follows the standard's rules, but its sections are not yet aligned to the template.

## 1. Requirements status

Status words follow the standard: **Implemented**, **Not verified**, **Not built**, **Open**.

| Requirement (approved in chat, 2026-12-10) | Status |
|---|---|
| Wooden panel asset as the background, not modified | Implemented |
| Alef route traced from the reference, one open SVG path, used for both drawing and movement | Implemented |
| Alef fits between the panel's upper and lower bands, proportions kept | Implemented |
| Engraved-groove look | Implemented |
| The red circle is the marble; there is no separate marble | Implemented |
| Red marble plain (no arrow); green circle with the reference's checkered flag; both enlarged to 21 px radius, no overlap at the start | Implemented |
| Red marble starts at the route's start point and finishes on the green centre | Implemented |
| Marble and green circle drawn in code, separate from the board and the track | Implemented |
| Controls: only the four slanted tilts (up-left, up-right, down-left, down-right); no straight left, right, up or down control (confirmed by the PM, 2026-12-10) | Implemented, Not verified on iPad |
| Tilt moves the marble forwards and backwards along the route; corners need a change of tilt | Implemented (desktop simulator only), Not verified on iPad |
| Friction, damping and a speed limit | Implemented |
| All movement values adjustable in one file (`js/config.js`) for tuning on the iPad | Implemented, values not yet tuned on a device |
| No shortcut between red and green | Implemented |
| Marble stops on reaching green; nothing else happens | Implemented |
| Tap anywhere on the board starts the sensors and sets the neutral pose | Implemented, Not verified on iPad |
| Motion permission (iOS 13+) | Implemented, Not verified on iPad |
| Landscape direction mapping (both landscape orientations) | Implemented (unit-tested maths), Not verified on iPad |
| Sensor smoothing, frame-rate-independent movement | Implemented |
| Scales to the frame at 4:3 without distortion | Implemented |
| X button in the upper-right corner | Implemented (visual only) |
| X button Storyline exit behaviour | **Open**: waiting for the exit behaviour to be confirmed |
| Audio button toggles between the on and off images | Implemented |
| What the audio button controls | **Open**: decided later; no sound exists |
| Storyline variable on completion | Not built (not wanted at this stage) |

## 2. Running it

The game is the `game/` folder. `game/index.html` is the entry point.

- **Storyline:** insert `game/index.html` as a Web Object (Insert → Web Object → the `game` folder).
- **SCORM 1.2 package (temporary, for the platform):** `python tools/build_scorm.py` builds
  `dist/Alef-Marble-Maze-SCORM.zip` from `game/` and the company template, following
  `SCORM Master/instructions.md` (Part A, no scoring). See "SCORM package" below. `dist/` is git-ignored because
  it holds the company template; it is never published to GitHub Pages.
- **Desktop preview:** serve the project folder over http and open the game:
  ```
  python -m http.server 8000
  http://localhost:8000/game/index.html
  ```
  A desktop has no tilt sensor, so the marble will not move. Use the simulator below.
- **Device testing (iPad or Android):** phones and tablets only give motion data to pages served over **HTTPS**.
  This repository is published with GitHub Pages for testing:
  - Game: https://blinkypanoptes.github.io/Alef-Marble-Maze/game/
  - Game with the test overlay: https://blinkypanoptes.github.io/Alef-Marble-Maze/game/?debug=1
  - Simulator (desktop): https://blinkypanoptes.github.io/Alef-Marble-Maze/dev/tilt-simulator.html
  - Sensor check (phone or tablet): https://blinkypanoptes.github.io/Alef-Marble-Maze/dev/sensor-check.html

  **Test overlay (`?debug=1`):** a blue arrow on the marble shows the control the marble responds to (one of the
  four slanted directions; the box also names the raw tilt), a yellow
  arrow shows where the marble is actually rolling (longer = faster), and a dashed white line shows the groove's
  direction at the marble, the only two ways it can roll. The box in the bottom band repeats this in words, with
  the tilt angle and the sensor status. Without `?debug=1` none of it is drawn.

  Every js and css link in `game/index.html` carries `?v=N`. Raise N whenever one of those files changes, so a
  phone never runs new and old files together.

  A push to `main` updates the site within a minute or two. GitHub Pages lets browsers cache files for up to 10
  minutes, so a phone may show the old version until then. Clearing the browser's data for the site, or a
  private tab, avoids the wait. The site is public. The Storyline Web Object is still the `game/` folder.

## 3. Files

```
game/                      ← the Web Object. Only this folder ships.
  index.html               page structure: panel, track SVG, pieces SVG, two buttons
  js/config.js             ALL tunable values: movement sensitivity, friction, speed limit, smoothing, sizes
  css/game.css             layout (percentages of 720×540), groove, marble, green circle and button styles
  js/geometry.js           GENERATED Alef route (SVG path data) and the red and green centres
  js/tilt.js               sensor permission, neutral-pose calibration, orientation mapping
  js/track.js              arc-length lookup table built from the route's SVG path
  js/physics.js            marble motion along the route
  js/game.js               wiring: builds the groove and pieces, start tap, buttons, frame loop, scaling
  js/debug.js              test overlay, drawn only with ?debug=1 in the address
  assets/                  panel.png (unchanged copy), btn-close.png, btn-audio-on.png, btn-audio-off.png
dev/                       development only, never shipped
  tilt-simulator.html      desktop tilt simulator (loads the game in an iframe)
  sensor-check.html        on-device check: raw sensor values, the direction the game reads, a free-rolling dot
  tests/run-tests.js       unit tests: node dev/tests/run-tests.js
  tests/route-check.js     corner check on the real Alef route: node dev/tests/route-check.js
  tests/play-check.js      end-to-end play: device pose to marble on the real route: node dev/tests/play-check.js
scorm/scorm-start.js       SCORM package only: Play starts the game, X reports completion
tools/                     build scripts (Python 3 with numpy, scipy, Pillow)
  build_scorm.py           builds the SCORM package into dist/ (never edits the template)
  trace_centerline.py      finds the groove centre line in "Alef Marble Maze.jpeg"
  build_geometry.py        smooths it, fits it between the bands, writes game/js/geometry.js
Assets/                    original source assets (not used directly by the game)
```

The button images in `game/assets/` are the original assets with the transparent margin cropped and scaled down
to 160 px. The two audio images share one crop box, so the button does not shift when it toggles.

## 4. How it works

### Route geometry
- `tools/trace_centerline.py` separates the groove's pixels from the wood by colour and finds the red and green
  circles. It thins the groove to a 1-pixel skeleton and walks it from the end nearest red to the end nearest
  green.
- `tools/build_geometry.py` smooths that walk and adds a short straight run from each circle's centre to the
  groove end. It simplifies the points and turns them into cubic Bézier curves.
- The builder scales the route uniformly, which keeps its proportions. It picks the largest scale that keeps the
  route, the groove width and the enlarged circles at least 8 px inside the panel's light area. The band edges
  were measured from the panel image. Result: scale 0.77 of the reference, centred horizontally.
- The tool also writes an overlay of the traced line on the reference, to check alignment.
- To change the shape, re-run the tools. Do not edit `geometry.js` by hand.
  ```
  python -I tools/trace_centerline.py "Alef Marble Maze.jpeg" <workdir>
  python -I tools/build_geometry.py <workdir> "Alef Marble Maze.jpeg" game/js/geometry.js
  ```

### Groove drawing and movement use the same path
`game.js` draws the groove as five layers of the same path: highlight, rim, wall, floor and dotted centre. It
builds the movement table (`track.js`) from the rim layer's own `<path>` element. What is drawn and where the
marble can go cannot drift apart.

### Marble movement (`physics.js`)
- The marble's only position is `s`, its distance along the route. `s = 0` is the red marble's starting point and
  `s = length` is the green centre. It cannot leave the route, and it cannot cross the gap between red and green, because that
  gap is not part of the route.
- Acceleration = `gravity × (tilt · route direction at s)`. Tilting across the groove does nothing. At a sharp
  corner the marble settles in the corner until the tilt changes, as it would in a real groove.
- Rolling resistance (which also holds the marble still on tiny tilts), damping, a speed cap, and a small speed
  loss for each radian the route turns.
- The red end is closed: the marble stops there. When the marble reaches the green end, `finished` is set, the
  marble stays on the green centre and the frame loop stops.
- Physics runs in fixed 1/120 s steps with a frame-time accumulator, so behaviour does not depend on the display
  refresh rate.

### Diagonal-only controls (`physics.createDiagonalControl`)
- Confirmed by the PM on 2026-12-10: the controls are the four slanted tilts (up-left, up-right, down-left,
  down-right). There is no straight left, right, up or down control.
- Every tilt counts as the nearest slanted direction, at the tilt's full strength. A straight left tilt therefore
  becomes up-left or down-left: whichever side it was last on. It switches only once the tilt crosses the
  other way by more than `controls.switchMargin` (about 2°), so it does not flicker.
- The marble still rolls only along the groove. On a flat or upright stroke a slanted tilt pushes it with 71% of
  its strength, so every part of the route can still be travelled (`dev/tests/route-check.js` checks this).
- `controls.diagonalOnly: false` in `config.js` brings back the earlier any-direction controls.

### Tilt (`tilt.js`)
- Reads `deviceorientation` (`beta`, `gamma`) and turns it into a gravity direction in the device frame. A vector
  avoids the angle jumps of raw Euler angles when the iPad is held upright.
- **Neutral pose:** the first reading after the start tap is stored. Every later reading is measured relative to
  that pose, so a child holding the iPad tilted toward them starts at "level". The pose is stored relative to the
  screen the player sees, not the device body, so turning the iPad round to the other landscape orientation
  mid-game does not register as a tilt.
- **Orientation:** the device-frame vector is rotated into screen axes using `window.orientation` (iOS) or
  `screen.orientation.angle`. That covers both landscape orientations and portrait.
- **Orientation cross-check (added 2026-12-14 after the PM's iPad report):** iPad Safari has no
  `window.orientation`, and an iPad older than iPadOS 16.4 has no `screen.orientation` either, so the game would
  read the angle as 0 and turn every tilt by 90°. At the start tap the game also works out the angle from
  gravity: people hold a tablet leaning back toward them, so gravity along the screen points at its bottom edge.
  When that is clear (leaning back at least 20°, gravity clearly along one edge, matching the page's landscape or
  portrait layout) and differs from the browser's report, the difference is kept as a correction for the whole
  session. Held flat at the tap, the browser's report is used unchanged. Known limit: if the device is tipped
  away from the player by more than 20° at the tap, the check would misread it.
- **Smoothing:** `game.js` applies a low-pass filter (time constant 0.06 s). `physics.js` applies a small
  dead zone (about 2°).

### SCORM package
`tools/build_scorm.py` assembles `dist/scorm/` and zips it (imsmanifest.xml at the top level). It:
- copies `game/` without `js/debug.js` (the test overlay), with the four images converted to WebP (quality 90,
  transparency kept; 615 KB → 80 KB, visually the same);
- copies the template files byte for byte: `lms/`, `darkoi-scoring.js`, `non-game-ui.js`, `media-preload.js`,
  `play.png`, `imsmanifest.xml`, and the template's `setVar`/`ReportScore`/`RecordAndExit` and start-UI blocks
  verbatim into `index.html`; the template folder is never changed;
- adds `scorm-start.js`: white loader → Play once the board's images are loaded and painted → **the Play tap
  starts the tilt sensors** (and asks for motion permission on iPhone/iPad) and shows the game; the pose at that
  tap is "level". **X** calls `RecordAndExit()` and `DarkoiScoring.checkForVariableChanges()`, so the LMS marks
  the activity passed. No score is sent (no right or wrong in this game).
- checks every referenced file exists, no `.png` asset path is left, and the template copies are unchanged.

Completion trigger is the X button, as in the Color Mixing reference. Reaching green does nothing extra
(**Open**: confirm what should end the activity).

### Sensitivity slider
Requested by the PM on 2026-12-14 to find the best sensitivity on the iPad: 100% to 300% in 10% steps.
Redesigned to Sam's notes on 2026-12-17: a large slider centred in the bottom band with no text. A slow marble
(one short trail line) is on the left, a fast marble (three long trail lines) on the right, an arrow at each end
of the groove, and the thumb is a red marble. The `?debug=1` readout moved to the top band to make room. It multiplies `physics.gravity` (300% = the same tilt pushes three times as hard);
the speed limit stays at `physics.maxSpeed`. The chosen value is kept on the device (`localStorage`), so a reload
keeps it. Using the slider does not start the game. To set the starting value: `tuning.sensitivity` (for
example 1.8 for 180%). To remove the slider: `tuning.showSensitivitySlider: false`. Then raise `?v=` and rebuild
the SCORM package.

### Start tap and permission
Tapping anywhere on the board calls `DeviceOrientationEvent.requestPermission()` inside the tap, as iOS 13+
requires. Once it is granted, the game listens to the sensor. Later taps do nothing. If permission was refused,
the next tap asks again. iOS may keep answering "denied" until Safari is restarted or the setting is changed.
There is no on-screen message, because the spec allows no text or overlays.

### Tuning (`game/js/config.js`)
Every adjustable value is in `game/js/config.js`, with a comment on what each one does. These are starting values
chosen on desktop with simulated tilt. **They have not been tuned on an iPad.** Edit the file, reload, and test
again. No other file needs to change.

| Value | Current | Effect |
|---|---|---|
| `physics.gravity` | 1500 px/s² | sensitivity: acceleration at 90° of tilt; about 390 px/s² at 15° |
| `physics.deadzone` | 0.035 | tilt ignored around neutral (about 2°) |
| `physics.rollingResistance` | 45 px/s² | friction: constant slow-down; also the tilt needed to start rolling (about 2° on top of the dead zone) |
| `physics.damping` | 0.6 /s | speed-proportional drag: how much the marble coasts |
| `physics.maxSpeed` | 380 px/s | speed limit |
| `physics.cornerLoss` | 0.25 /rad | speed kept after a turn = e^(−0.25 × angle) |
| `tuning.showSensitivitySlider` | true | on-screen sensitivity slider, large, in the bottom band, icons only |
| `tuning.sensitivity` | 1 (100%) | how strongly the marble responds to tilt: multiplies `physics.gravity`; the speed limit stays |
| `tuning.sliderMin` / `sliderMax` / `sliderStep` | 100 / 300 / 10 | slider range in percent (requested by the PM) |
| `controls.diagonalOnly` | true | only the four slanted tilts are controls; false = any direction |
| `controls.switchMargin` | 0.03 | how far (about 2°) a tilt must cross before the diagonal switches sides |
| `tilt.smoothing` | 0.06 s | sensor low-pass: higher is smoother but laggier |
| `loop.fixedStep` | 1/120 s | physics step; leave as is |
| `pieces.marbleRadius` | 21 px | the red marble. Visual only; does not change the route |
| `pieces.targetRadius` | 21 px | the green circle. Visual only |

Suggested order when tuning on the iPad: `gravity` first (does a comfortable tilt feel right?), then `maxSpeed`
(is it controllable on the long diagonals?), then `rollingResistance` and `deadzone` (does it stay still when it
should?), then `cornerLoss` (do corners feel natural?).

## 5. Visual decisions

Confirmed on 2026-12-10 for the prototype. Kept as they are until the next visual review:
- **Red marble:** the red circle in the mockup is the marble (confirmed 2026-12-10). Its arrow was a direction
  hint and has been removed. The marble is a plain red circle with a cream rim and a soft shadow, 21 px radius.
  The earlier blue marble has been removed.
- **Green circle:** with the reference's checkered flag (restored 2026-12-10), 21 px radius, where the mockup has it. At the start the two circles are 49 px apart
  centre to centre, which leaves a 7 px gap. At the finish the red marble sits exactly on top of the green circle
  and covers it, because they are the same size.
- **Audio button:** upper-right of the top band, just left of the X (12 px gap). **X button:** upper-right.
- **Groove width and Alef proportions:** unchanged. The groove (16 px outer) is narrower than the 42 px marble, so
  the marble rides over the groove rather than inside it. The route shape is unchanged.

## 6. Testing

| Date | Environment | What | Result |
|---|---|---|---|
| 2026-12-10 | Node 26, `node dev/tests/run-tests.js` | 22 unit tests: tilt maths (Euler to gravity, neutral re-referencing, both landscape mappings), physics (dead zone, sideways tilt, start stop, speed cap, finish and stay, backwards, U-shaped "shortcut" route, V corner, 60 vs 240 Hz) | 22/22 pass |
| 2026-12-10 | Chrome desktop, Windows, served from localhost | Board renders, Alef inside the bands, circles enlarged and separate, marble on red centre | Pass |
| 2026-12-10 | Same | Synthetic sensor events: tilting toward green at the start does not move the marble; tilting along the route moves it; returning to neutral brings it to rest | Pass |
| 2026-12-10 | Same | Scripted tilt that follows the route at about 12°: full route (1846 px) completed in 13.6 s; marble stops exactly on the green centre and stays when tilted away | Pass |
| 2026-12-10 | Same | Audio button switches images and `aria-pressed`; X does nothing; neither button starts the game | Pass |
| 2026-12-10 | Same, 1536 × 791 window | Board scales to 1055 × 791 (4:3), centred, letterboxed | Pass |
| 2026-12-10 | Same, after the config move and flag removal | 22/22 unit tests; both markers plain; scripted full route still 13.6 s and stops on the green centre (movement unchanged) | Pass |
| 2026-12-10 | Same, red circle as the marble | 22/22 unit tests; red marble renders at the start, rolls along the route, no blue marble. Real route and physics code run at exact 1/120 s steps with a steady 12° tilt along the route: finishes in 12.6 s, exactly on the green centre. (The automated Chrome window gave only a few frames per second, so the live-page run was slowed down; that was the test environment.) | Pass |
| 2026-12-10 | Node 26, `node dev/tests/run-tests.js` | Physical-pose tests: the device modelled held sideways (both landscape orientations), leaning back 0 to 85 degrees; the sensor values a spec-following browser reports for each pose go through the game's tilt code. All four tilts (left, right, away, toward) read the right way. A deliberately wrong screen orientation makes the test fail, so it can catch a direction bug. | 35/35 pass |
| 2026-12-10 | Same | Bug found and fixed: turning the iPad to the other landscape orientation mid-game read as an almost full tilt (0.985), so the marble would race off with no way to reset. "Level" is now kept relative to the screen. A test covers it. | Fixed |
| 2026-12-10 | Node 26, `node dev/tests/route-check.js` | All 10 sharp corners of the real route (62 to 151 degrees): a player who tilts along the stroke and then toward the next stroke gets round every one, at 8, 15 and 25 degrees. Whole route at 15 degrees: 10.5 s. | Pass |
| 2026-12-10 | Node 26, both test scripts | Diagonal-only controls: 41/41 unit tests (every tilt becomes one of the four slanted directions at the same strength, no flicker on a straight sideways tilt, flat and upright strokes still move). Route check with the same controls: all 10 corners at 8, 15 and 25 degrees; whole route at 15 degrees in 11.1 s. | Pass |
| 2026-12-11 | Node 26, `node dev/tests/play-check.js` | End-to-end play, through the game's own code from device pose to marble: a player tipping toward the device's corners (0.2 s reaction, 1 degree sensor noise, uneven frames) reaches green in both landscape orientations, leaning back 20/50/75 degrees, tipping 10/15/25 degrees (9.6 to 17.7 s); a gentle 6 degree player with 0.4 s reaction and 2 degree noise also finishes (52.8 s). Same run at 20, 30, 120 and 144 fps within 10% of 60 fps. 2 s frames move the marble at most 20 px. Held still with sensor noise for 30 s: no drift. Back to red stops at the start; after green it stays on green; turning the device round does not move it. Page links all exist and share one version. | 34/34 pass |
| 2026-12-11 | Same | For information: a player who tips only straight (left, right, toward, away) stops at 14% of the route, on the long up-left stroke at about (396, 237): a straight left tilt counts as down-left there, which runs across the groove. Expected with diagonal-only controls. | Info |
| 2026-12-11 | Chrome desktop, live GitHub Pages site | Normal page: no overlay, no errors, 4:3 and fits the window, no movement before the tap, still at the neutral pose, moves when tipped, a second tap does not re-level. Audio toggles off and on, X does nothing, neither starts the sensors; audio sits at x 571 next to the X at 629, same size and height. Flag on the green circle. With `?debug=1`, a scripted player tipping only toward the corners reaches green in 11.4 s, using all four controls, no errors. | Pass |
| 2026-12-10 | Chrome desktop, localhost, `?debug=1` | Synthetic tilts: each corner tilt gives its own control; a straight left tilt after up-right reads as up-left; the marble follows the groove | Pass |
| 2026-12-14 | Node 26, `node dev/tests/run-tests.js` | iPad orientation: in both landscapes, leaning back 25/50/85 degrees, with the browser reporting the angle correctly, not at all (0) or as the other landscape, all tilts (left, right, up, down, down-right) read the right way. Flat at the tap keeps the browser's angle; rotation lock (page portrait) is not "corrected"; a correction lasts the session, also after turning round. With the correction switched off, 13 of these fail. | 63/63 pass |
| 2026-12-14 | Chrome desktop, `SCORM Master/mock-lms.html`, package from `tools/build_scorm.py` | Loader then Play; Play starts the game (sensors on, start screen gone); scripted corner-tilt player reaches green; X → `lesson_status` passed, 2 commits, `LMSFinish`, 0 LMS errors; X again does not complete twice; all 17 files load (no 404); no console errors, also without an LMS. (The automated window ran at 1–2 frames per second, so the play-through took 51 s of real time; the game caps each frame's step, so this is the test window, not the game.) | Pass |
| 2026-12-14 | Same, served with one shared 20 Mbps limit | All start files loaded by 1.54 s (Play image last, requested at DOMContentLoaded after the 1.1 MB `scormdriver.js`); Play shows two frames later, about 1.6 s on a device. Target 2–3 s. Local server, so real network latency comes on top. | Pass |
| 2026-12-14 | Node 26, `node dev/tests/play-check.js` | Sensitivity 100/150/200/250/300%: tipping 6, 10, 15 and 25 degrees toward the corners always reaches green (300%: 7.0 to 13.8 s; 100%: 9.7 to 36.6 s), speed limit kept; held still with sensor noise, no drift at any setting | 60/60 pass |
| 2026-12-14 | Chrome desktop, localhost | Slider drawn in the top band; dragging sets 210%, applied and stored, game not started by it; kept after a reload; 100% and 300% ends work; text scales with the board at a 740 × 360 phone size | Pass |

### Not tested yet (needs a real iPad and Storyline)
- **Everything with real sensors:** the permission prompt on tap, the direction mapping in both landscape
  orientations, the neutral pose, and how the tilt feels (speed, corners, dead zone). Desktop tests used
  synthetic events and cannot prove any of this.
- **Inside a Storyline 360 Web Object:** whether the permission request works inside its iframe. Same-origin
  iframes are expected to work; cross-origin ones may be blocked. Also scaling inside the player, and taps
  reaching the board.
- **Safari specifics:** that a tap on the board fires `click`, SVG rendering, and performance on older iPads.
- **Portrait orientation:** the mapping is handled, but the layout is designed only for landscape.
- **Storyline Preview and Review 360:** not tested.
- **The iPad orientation cross-check on a real iPad**, and the SCORM package on the real platform (upload, play,
  X, shows complete), including whether the platform's frame allows the motion permission on iPhone/iPad.

## 7. Known issues and open questions

- The X button has no exit behaviour in `game/` (Storyline). In the SCORM package it completes the activity.
- What ends the activity in the SCORM package: X for now (**Open**: confirm; reaching green could also do it).
- The audio button only switches state (**Open**).
- After the start tap the neutral pose cannot be reset without reloading. Re-calibrating on later taps would be a
  new mechanic, so it was not added.
- If the start tap's permission is refused, nothing on screen says so, because no text is allowed.
- The recording `Marble Trace.mp4` has narration that was not transcribed. Nothing was inferred from it.
