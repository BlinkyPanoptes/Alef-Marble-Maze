"""Build the SCORM 1.2 package of Alef Marble Maze.

Run from the project folder:  python tools/build_scorm.py
Needs Python 3 with Pillow (WebP support).

Follows "SCORM Master/instructions.md" (Part A, a game without scoring):
- copies game/ (without the dev-only test overlay), with the art converted to WebP;
- copies the company template files unchanged, and the template's helper
  functions (setVar, ReportScore, RecordAndExit) and start-UI block verbatim;
- adds scorm/scorm-start.js: white loader, Play, Play starts the game, X completes.
The template folder itself is never changed and never goes into the package.

Output (git-ignored, because it holds the company template):
  dist/scorm/                       the package folder
  dist/Alef-Marble-Maze-SCORM.zip   the upload; imsmanifest.xml at the top level
"""
import hashlib
import re
import shutil
import sys
import zipfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / 'game'
TEMPLATE = ROOT / 'SCORM TEMPLATE WITH PREPARATION HELP' / 'Scorm Template Most Updated'
GLUE = ROOT / 'scorm' / 'scorm-start.js'
DIST = ROOT / 'dist'
OUT = DIST / 'scorm'
ZIP = DIST / 'Alef-Marble-Maze-SCORM.zip'

TEMPLATE_FILES = ['lms/scormdriver.js', 'lms/blank.html', 'lms/goodbye.html', 'darkoi-scoring.js',
                  'non-game-ui.js', 'media-preload.js', 'play.png', 'imsmanifest.xml']
DEV_ONLY = ['js/debug.js']


def fail(msg):
    sys.exit('build_scorm: ' + msg)


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def template_blocks():
    """The helper <script> (setVar, ReportScore, RecordAndExit) and the start-UI block, verbatim."""
    html = (TEMPLATE / 'index.html').read_text(encoding='utf-8')
    scripts = re.findall(r'<script>.*?</script>', html, re.S)
    helpers = [s for s in scripts if 'function RecordAndExit' in s and 'function setVar' in s]
    start = [s for s in scripts if 'createStartUI();' in s and 'showStartUI(0);' in s]
    if len(helpers) != 1 or len(start) != 1:
        fail('could not find the helper and start-UI blocks in the template index.html')
    if '//AI DONT EDIT THIS' not in helpers[0]:
        fail('template helper block changed: no "//AI DONT EDIT THIS" marker')
    return helpers[0], start[0]


def main():
    for p in [GAME / 'index.html', GLUE] + [TEMPLATE / f for f in TEMPLATE_FILES]:
        if not p.exists():
            fail('missing ' + str(p))

    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    # 1. The game: css and js (no dev-only files), art as WebP.
    for sub in ['css', 'js']:
        for f in sorted((GAME / sub).iterdir()):
            rel = f'{sub}/{f.name}'
            if rel in DEV_ONLY:
                continue
            (OUT / sub).mkdir(exist_ok=True)
            shutil.copy2(f, OUT / rel)
    (OUT / 'assets').mkdir()
    webp = {}
    for f in sorted((GAME / 'assets').glob('*.png')):
        img = Image.open(f)
        img.load()
        dst = OUT / 'assets' / (f.stem + '.webp')
        img.save(dst, 'WEBP', quality=90, method=6)
        check = Image.open(dst)
        if check.size != img.size or ('A' in img.mode) != ('A' in check.mode):
            fail(f'WebP changed size or transparency: {f.name}')
        webp[f'assets/{f.name}'] = f'assets/{f.stem}.webp'

    def to_webp(text):
        for png, w in webp.items():
            text = text.replace(png, w)
        return text

    game_js = OUT / 'js' / 'game.js'
    game_js.write_text(to_webp(game_js.read_text(encoding='utf-8')), encoding='utf-8', newline='')

    # 2. Template files, unchanged.
    for f in TEMPLATE_FILES:
        (OUT / f).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(TEMPLATE / f, OUT / f)
    shutil.copy2(GLUE, OUT / 'scorm-start.js')

    # 3. index.html: the game page plus the template wiring.
    html = (GAME / 'index.html').read_text(encoding='utf-8')
    version = re.search(r'\.(?:js|css)\?v=(\w+)', html).group(1)
    html = re.sub(r'\s*<script src="js/debug\.js[^"]*"></script>', '', html)
    html = to_webp(html)
    helpers, start = template_blocks()
    head = f'''
  <!-- SCORM (company template): white from the first paint, no text selection. -->
  <style>html {{ background: #fff; }} *, *::before, *::after {{ -webkit-user-select: none !important; user-select: none !important; }}</style>
  <script src="lms/scormdriver.js"></script>
  <script src="darkoi-scoring.js" defer></script>
  <script src="non-game-ui.js" defer></script>
  <script src="media-preload.js" defer></script>
  {helpers}
  {start}
</head>'''
    html = html.replace('\n</head>', head, 1)
    html = html.replace('<body>\n', '<body>\n  <div id="boot-cover" style="position:fixed;inset:0;z-index:9999;background:#fff"></div>\n', 1)
    html = html.replace('</body>', f'  <script src="scorm-start.js?v={version}" defer></script>\n</body>', 1)
    if 'boot-cover' not in html or 'scorm-start.js' not in html or 'scormdriver.js' not in html:
        fail('index.html wiring did not apply')
    (OUT / 'index.html').write_text(html, encoding='utf-8', newline='')

    # 4. Checks.
    for f in TEMPLATE_FILES:
        if sha(TEMPLATE / f) != sha(OUT / f):
            fail('template file changed in the copy: ' + f)
    refs = re.findall(r'(?:src|href)="([^"#:]+)"', html)
    refs += re.findall(r"'((?:assets|js|css)/[^']+)'", (OUT / 'js' / 'game.js').read_text(encoding='utf-8'))
    refs += re.findall(r"'((?:assets/)?[\w-]+\.(?:png|webp))'", (OUT / 'scorm-start.js').read_text(encoding='utf-8'))
    missing = sorted({r.split('?')[0] for r in refs if not (OUT / r.split('?')[0]).exists()})
    if missing:
        fail('referenced files missing: ' + ', '.join(missing))
    for f in OUT.rglob('*'):
        if f.suffix in ('.html', '.js', '.css') and 'lms' not in f.parts:
            if re.search(r'assets/[\w-]+\.png', f.read_text(encoding='utf-8', errors='ignore')):
                fail('leftover .png asset path in ' + str(f.relative_to(OUT)))
    if (OUT / 'js' / 'debug.js').exists() or 'debug.js' in html:
        fail('dev-only overlay ended up in the package')

    # 5. Zip the contents (imsmanifest.xml at the top level).
    if ZIP.exists():
        ZIP.unlink()
    files = sorted(p for p in OUT.rglob('*') if p.is_file())
    with zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_DEFLATED) as z:
        for p in files:
            z.write(p, p.relative_to(OUT).as_posix())
    with zipfile.ZipFile(ZIP) as z:
        names = z.namelist()
        if 'imsmanifest.xml' not in names or 'index.html' not in names:
            fail('zip is missing imsmanifest.xml or index.html at the top level')

    total = sum(p.stat().st_size for p in files)
    print(f'Built {OUT.relative_to(ROOT)}: {len(files)} files, {total / 1024:.0f} KB')
    for p in files:
        print(f'  {p.relative_to(OUT).as_posix():28s} {p.stat().st_size / 1024:8.1f} KB')
    print(f'Zip: {ZIP.relative_to(ROOT)} ({ZIP.stat().st_size / 1024:.0f} KB)')


if __name__ == '__main__':
    main()
