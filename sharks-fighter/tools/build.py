# Bundle sharks-fighter/src into one self-contained sharks-fighter/index.html.
# Plain python3, no dependencies. Run tools/build_sprites.py first if art changed.
import base64, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
S = lambda *p: os.path.join(ROOT, 'src', *p)
uri = lambda path, mime: f'data:{mime};base64,' + base64.b64encode(open(path, 'rb').read()).decode()

assets = ('const ASSETS = {\n'
          f'  atlas: "{uri(S("atlas.png"), "image/png")}",\n'
          f'  stage: "{uri(S("stage.jpg"), "image/jpeg")}",\n'
          # the real Guile's Theme, if it's been dropped into src/ (the game falls back to its synth track)
          f'  guile: "{uri(S("guile.mp3"), "audio/mpeg") if os.path.exists(S("guile.mp3")) else ""}",\n'
          # pre-recorded voice lines from tools/build_voices.mjs (the game falls back to browser speech without them)
          f'  vo: {open(S("voices.json")).read() if os.path.exists(S("voices.json")) else "{}"},\n'
          '};\n'
          f'const ATLAS = {open(S("atlas.json")).read()};')
html = open(S('shell.html')).read()
html = html.replace('/*@@ASSETS@@*/', assets)
html = html.replace('/*@@SIM@@*/', open(S('sim.js')).read())
html = html.replace('/*@@GAME@@*/', open(S('game.js')).read())
out = os.path.join(ROOT, 'index.html')
open(out, 'w').write(html)
print(f'wrote {out} ({os.path.getsize(out) // 1024} KB)')
