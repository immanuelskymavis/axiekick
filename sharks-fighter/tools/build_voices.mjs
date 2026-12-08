// Pre-record every spoken line with macOS `say`, so the game doesn't depend on the phone's speech engine
// (which is missing or blocked in some browsers and inside embedded frames such as a shared Claude artifact).
//   node tools/build_voices.mjs      -> src/voices.json   (macOS only; then run tools/build.py)
// Lines the game speaks that aren't in here fall back to the browser's speech at runtime.
import { createRequire } from 'module';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { DEFS } = require(join(ROOT, 'src/sim.js'));
const src = readFileSync(join(ROOT, 'src/game.js'), 'utf8');
const slice = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`can't find ${a}`); return src.slice(i, j); };

// pull the story script, ladder, accents and voice settings straight out of game.js so they never drift
const { LADDER, STORY, ACCENT, VOICE_CLIP } = new Function(
  slice('const LADDER = [', '// The opening crawl') +
  slice('const N_ =', '// ============================================================ story player') +
  slice('const ACCENT = {', 'function say(') +
  'return { LADDER, STORY, ACCENT, VOICE_CLIP };')();

const lines = new Map();   // key -> { who, text }
const add = (text, who = 'ann') => { if (text && who !== 'boneshaker') lines.set(`${who}|${text}`, { who, text }); };

// announcer
['LIGHTWEIGHT!', 'FIGHT!', 'BREAK IT!', 'EXCELLENT!', 'K. O.!', 'TIME!', 'PERFECT!', 'YOU WIN!', 'YOU LOSE!', 'Game over',
  'CONGRATULATIONS!', 'BONUS STAGE!', 'FINAL ROUND!', 'ROUND ONE!', 'ROUND TWO!', 'ROUND THREE!'].forEach(t => add(t));
LADDER.forEach((L, i) => { add(`Stage ${i + 1}. ${L.place}.`); add(`LIGHTWEIGHT... VERSUS... ${DEFS[L.id].name}!`);
  add(L.win.replace(/[()"]/g, ''), 'lightweight'); });
// Lightweight outside the story
['LIGHT WEIGHT, BABY!', 'Easy. Light weight, baby!', 'Hard. Yeah buddy!'].forEach(t => add(t, 'lightweight'));
add('SHUN GOKU SATSU', 'akuma');
// every move call-out
for (const [id, d] of Object.entries(DEFS)) for (const mv of Object.values(d.moves || {})) if (mv && mv.say) add(mv.say, id);
// story pages
for (const pg of [...STORY.intro, ...STORY.ending, ...STORY.pre.flat(), ...STORY.post.flat()])
  if (pg.who) add(pg.lines.join(' ').replace(/[()"]/g, ''), pg.who);

const tmp = mkdtempSync(join(tmpdir(), 'vo-'));
const out = {};
let n = 0, bytes = 0;
try {
  for (const [key, { who, text }] of lines) {
    const c = VOICE_CLIP[who] || VOICE_CLIP.ann;
    const spoken = ACCENT[who] ? ACCENT[who](text) : text;
    const aiff = join(tmp, `${n}.aiff`), m4a = join(tmp, `${n}.m4a`);
    execFileSync('say', ['-v', c.voice, '-r', String(c.wpm), '-o', aiff, spoken]);
    execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '40000', '-c', '1', aiff, m4a]);
    const b = readFileSync(m4a);
    out[key] = b.toString('base64'); bytes += b.length; n++;
  }
} finally { rmSync(tmp, { recursive: true, force: true }); }
writeFileSync(join(ROOT, 'src/voices.json'), JSON.stringify(out));
console.log(`recorded ${n} lines, ${(bytes / 1024).toFixed(0)} KB`);
