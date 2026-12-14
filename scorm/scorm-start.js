/* Alef Marble Maze, SCORM package only (copied in by tools/build_scorm.py).
 *
 * Wires the game to the company SCORM template:
 * - startup: white loader, then Play once the board's images are loaded and
 *   painted (non-game-ui.js, media-preload.js);
 * - the Play tap starts the tilt sensors (on iPhone/iPad this is where the
 *   motion permission is asked, so it must run inside the tap) and reveals the
 *   game; the pose at that tap becomes "level";
 * - X reports completion to the LMS (RecordAndExit in index.html, then
 *   darkoi-scoring.js). No score is sent: this game has no right or wrong.
 */
(function () {
  'use strict';

  var ready = false;
  var preparing = null;

  // Everything visible at the start. The audio-off image is set from script.
  preloadAssets.priority.images = [
    'play.png',
    'assets/panel.webp',
    'assets/btn-audio-on.webp',
    'assets/btn-audio-off.webp',
    'assets/btn-close.webp'
  ];

  function nextFrame() {
    return new Promise(function (resolve) { requestAnimationFrame(function () { resolve(); }); });
  }

  /* The board's own <img> elements, decoded so nothing pops in after Play. */
  function decodeBoardImages() {
    return Promise.all(Array.prototype.slice.call(document.images).map(function (img) {
      return img.decode ? img.decode().catch(function () {}) : null;
    }));
  }

  function prepare() {
    if (preparing) return preparing;
    ready = false;
    showStartUI(0);
    preparing = preloadPriority()
      .then(decodeBoardImages)
      .then(nextFrame)
      .then(nextFrame)
      .then(function () { ready = true; })
      .catch(function (error) { console.error('Alef Marble Maze: start files not ready', error); })
      .then(function () {
        preparing = null;
        showStartUI(1); // if not ready, the next Play tap retries
      });
    return preparing;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var cover = document.getElementById('boot-cover');
    if (cover && cover.parentNode) cover.parentNode.removeChild(cover);

    var play = document.querySelector('#start-ui-play button');
    play.addEventListener('click', function () {
      if (!ready) { prepare(); return; }
      ready = false;                 // one start only
      window.AlefMaze.game.start();  // inside the tap: iOS motion permission
      clearStartUI();
    });

    window.AlefMaze.game.onClose = function () {
      try {
        RecordAndExit();                          // sets shouldExit = true
        DarkoiScoring.checkForVariableChanges();  // process it now, not at the next 500 ms poll
      } catch (_) {}
    };

    prepare();
  }, { once: true });
})();
