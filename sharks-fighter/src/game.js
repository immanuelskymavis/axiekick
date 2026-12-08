// SHARKS FIGHTER: Beermas 2026 Edition — rendering, audio, input, story.
// The fight rules live in sim.js (SIM). ASSETS / ATLAS are injected by tools/build.py.
'use strict';
(() => {
const { W, H, WORLD, FLOOR, TICK, METER_MAX, DEFS, SUPER_CINE } = SIM;
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const R = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DEG = Math.PI / 180;
const FONT = '"Arial Black", "Arial Bold", Impact, Haettenschweiler, sans-serif';

// ============================================================ assets
const IMG = {};
let loaded = 0;
for (const k of Object.keys(ASSETS)) {
  const im = new Image();
  im.onload = () => { loaded++; };
  im.src = ASSETS[k];
  IMG[k] = im;
}
function spr(name, x, y, s = 1, flip = false, rot = 0, alpha = 1, sx = 1, sy = 1) {
  const f = ATLAS[name];
  if (!f) return;
  const [ax0, ay0, w, h, ax, ay] = f;
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.scale((flip ? -s : s) * sx, s * sy);
  if (alpha < 1) ctx.globalAlpha *= alpha;
  ctx.drawImage(IMG.atlas, ax0, ay0, w, h, -ax, -ay, w, h);
  ctx.restore();
}

// ============================================================ audio
const AU = { ctx: null, master: null, music: null, sfx: null, noise: null, song: null, muted: false };
function audioWake() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const c = AU.ctx = new AC();
  AU.master = c.createGain(); AU.master.gain.value = 0.8; AU.master.connect(c.destination);
  const comp = c.createDynamicsCompressor(); comp.connect(AU.master);
  AU.music = c.createGain(); AU.music.gain.value = 0.32; AU.music.connect(comp);
  AU.sfx = c.createGain(); AU.sfx.gain.value = 0.75; AU.sfx.connect(comp);
  AU.voice = c.createGain(); AU.voice.gain.value = 1.1; AU.voice.connect(AU.master);
  const len = c.sampleRate;
  AU.noise = c.createBuffer(1, len, c.sampleRate);
  const d = AU.noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  // unlock iOS
  const b = c.createBufferSource(); b.buffer = c.createBuffer(1, 1, 22050); b.connect(c.destination); b.start(0);
  loadGuile();
  voWarm();
}
const mtof = n => 440 * Math.pow(2, (n - 69) / 12);
function tone(dest, type, f0, t, dur, vol, f1, opts = {}) {
  const c = AU.ctx; if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  if (opts.vib) {
    const l = c.createOscillator(), lg = c.createGain();
    l.frequency.value = 5.5; lg.gain.value = f0 * 0.012; l.connect(lg); lg.connect(o.frequency);
    l.start(t + 0.12); l.stop(t + dur + 0.05);
  }
  const a = opts.a || 0.005;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + a);
  if (opts.sus) g.gain.setValueAtTime(vol * opts.sus, t + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = o;
  if (opts.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.lp; o.connect(f); node = f; }
  node.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dest, t, dur, vol, type = 'highpass', freq = 1000, f1) {
  const c = AU.ctx; if (!c) return;
  const s = c.createBufferSource(); s.buffer = AU.noise;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function sfx(name) {
  const c = AU.ctx; if (!c || AU.muted) return;
  const t = c.currentTime, o = AU.sfx;
  switch (name) {
    case 'hitL': noise(o, t, 0.08, 0.5, 'lowpass', 2500); tone(o, 'sine', 180, t, 0.08, 0.6, 60); break;
    case 'hitM': noise(o, t, 0.12, 0.6, 'lowpass', 1800); tone(o, 'sine', 140, t, 0.14, 0.8, 45); tone(o, 'square', 90, t, 0.05, 0.15, 50); break;
    case 'hitH': noise(o, t, 0.22, 0.8, 'lowpass', 1400, 300); tone(o, 'sine', 120, t, 0.25, 1, 35); tone(o, 'sawtooth', 70, t, 0.12, 0.2, 40); break;
    case 'slam': noise(o, t, 0.5, 0.9, 'lowpass', 900, 100); tone(o, 'sine', 90, t, 0.5, 1, 28); break;
    case 'block': tone(o, 'square', 1400, t, 0.05, 0.18, 900); noise(o, t, 0.05, 0.3, 'highpass', 3000); break;
    case 'whiff': noise(o, t, 0.1, 0.18, 'bandpass', 900, 2400); break;
    case 'whoosh': noise(o, t, 0.22, 0.25, 'bandpass', 500, 2600); break;
    case 'fb': tone(o, 'sawtooth', 300, t, 0.35, 0.25, 90, { lp: 1800 }); noise(o, t, 0.35, 0.3, 'bandpass', 1500, 400); break;
    case 'grab': tone(o, 'square', 200, t, 0.08, 0.2, 400); break;
    case 'thud': noise(o, t, 0.2, 0.5, 'lowpass', 500); tone(o, 'sine', 80, t, 0.2, 0.6, 35); break;
    case 'bawk': for (let i = 0; i < 3; i++) tone(o, 'square', 700 + i * 80, t + i * 0.07, 0.06, 0.12, 1100, { lp: 2500 }); break;
    case 'chomp': noise(o, t, 0.08, 0.5, 'bandpass', 1200); tone(o, 'square', 120, t + 0.02, 0.08, 0.3, 60); break;
    case 'wave': noise(o, t, 0.6, 0.35, 'lowpass', 2000, 300); break;
    case 'clang': [523, 797, 1187, 1601].forEach((f, i) => tone(o, 'square', f, t, 0.35 - i * 0.05, 0.07, f * 0.97, { lp: 4000 })); noise(o, t, 0.1, 0.4, 'highpass', 2500); break;
    case 'fizz': noise(o, t, 0.9, 0.35, 'highpass', 4000, 1500); break;
    case 'splat': noise(o, t, 0.15, 0.4, 'lowpass', 1200); break;
    case 'select': tone(o, 'square', 880, t, 0.06, 0.15); tone(o, 'square', 1320, t + 0.06, 0.08, 0.15); break;
    case 'coin': tone(o, 'square', 988, t, 0.08, 0.15); tone(o, 'square', 1319, t + 0.08, 0.3, 0.15); break;
    case 'super':
      tone(o, 'sawtooth', 200, t, 0.6, 0.3, 1600, { lp: 3000 }); noise(o, t, 0.6, 0.3, 'bandpass', 800, 5000);
      tone(o, 'sine', 55, t, 1.4, 0.9, 30); noise(o, t, 1.2, 0.5, 'lowpass', 400, 60);
      [0, 4, 7, 12].forEach((n, i) => tone(o, 'square', mtof(57 + n), t + 0.35 + i * 0.06, 0.9, 0.07, 0, { lp: 2600, sus: 0.7 }));
      break;
    case 'fire': noise(o, t, 0.45, 0.7, 'bandpass', 600, 2800); tone(o, 'sawtooth', 90, t, 0.35, 0.5, 220, { lp: 900 }); noise(o, t, 0.2, 0.6, 'lowpass', 1400, 200); break;
    case 'robo': for (let i = 0; i < 4; i++) tone(o, 'square', [880, 660, 990, 440][i], t + i * 0.06, 0.05, 0.12, 0, { lp: 3500 }); break;
    case 'cluck': for (let i = 0; i < 4; i++) tone(o, 'square', i === 3 ? 1300 : 900 + i * 60, t + i * 0.09, i === 3 ? 0.16 : 0.05, 0.14, i === 3 ? 700 : 1400, { lp: 2800 }); break;
    case 'ko': tone(o, 'sawtooth', 300, t, 1.4, 0.35, 40, { lp: 1200 }); noise(o, t, 1.0, 0.5, 'lowpass', 1500, 100); break;
    case 'land': noise(o, t, 0.06, 0.2, 'lowpass', 600); break;
    case 'pop': tone(o, 'sine', 500, t, 0.12, 0.6, 1600); noise(o, t, 0.08, 0.7, 'highpass', 2000); noise(o, t + 0.05, 1.2, 0.45, 'highpass', 5000, 1800); break;
    case 'buzz': tone(o, 'square', 110, t, 0.28, 0.25, 90, { lp: 1400 }); tone(o, 'square', 116, t, 0.28, 0.2, 95, { lp: 1400 }); break;
    case 'rattle': tone(o, 'square', 300 + Math.random() * 80, t, 0.04, 0.06, 220, { lp: 2000 }); break;
  }
}

// --- the music: an original "air-force-base anthem" style loop (not a transcription)
// 16th-note step sequencer. Notes are MIDI numbers, '.' rest, '-' hold.
const bars = s => s.trim().split(/\s+/);
const SONG = {
  bpm: 150,
  chords: [[40, 52], [36, 48], [38, 50], [35, 47], [40, 52], [36, 48], [38, 50], [35, 47],
    [45, 57], [40, 52], [36, 48], [38, 50], [45, 57], [40, 52], [36, 48], [35, 47]],
  arps: [[64, 67, 71], [60, 64, 67], [62, 66, 69], [63, 66, 71], [64, 67, 71], [60, 64, 67], [62, 66, 69], [63, 66, 71],
    [57, 60, 64], [64, 67, 71], [60, 64, 67], [62, 66, 69], [57, 60, 64], [64, 67, 71], [60, 64, 67], [63, 66, 71]],
  // eighth notes, 8 per bar
  lead: bars(`
    76 . 76 74 71 . 67 69   72 . 71 72 74 . 72 71   74 . 74 76 78 . 76 74   75 - - 71 66 - 71 75
    76 . 76 74 71 . 67 69   72 . 71 72 74 . 79 78   76 - 74 - 72 - 71 -     76 - - - 71 . 74 .
    69 . 72 76 81 - 79 76   79 - 76 . 71 . 74 76   72 . 76 79 84 - 83 79   78 - 74 . 75 - 78 -
    81 . 81 79 76 . 72 74   79 - 76 . 71 . 74 76   72 . 76 79 84 - 83 81   78 - - 75 71 - 75 78`),
};
function loadGuile() {
  if (AU.guileLoading || !ASSETS.guile) return;
  AU.guileLoading = true;
  try {
    const bin = atob(ASSETS.guile.split(',')[1]);
    const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const done = b => {
      AU.guile = b;
      // swap the synth stand-in for the real thing if it's already playing
      if (AU.song && !AU.song.src) { const k = AU.song.kind; AU.song = null; songStart(k); }
    };
    const pr = AU.ctx.decodeAudioData(buf.buffer, done, () => {});
    if (pr && pr.then) pr.then(done).catch(() => {});
  } catch (e) { /* stay on the synth */ }
}
function songStart(kind = 'theme') {
  if (!AU.ctx) return;
  if (AU.song && AU.song.kind === kind) return;
  songStop();
  if (AU.guile) {
    const src = AU.ctx.createBufferSource(), g = AU.ctx.createGain();
    src.buffer = AU.guile; src.loop = true;
    src.playbackRate.value = kind === 'bonus' ? 1.06 : 1;
    g.gain.value = AU.muted ? 0 : 1.5;
    src.connect(g); g.connect(AU.music);
    src.start(0, kind === 'title' ? 0 : 0.2);
    AU.song = { kind, src, g };
    return;
  }
  const bpm = kind === 'bonus' ? 172 : kind === 'akuma' ? 138 : kind === 'title' ? 140 : SONG.bpm;
  AU.song = { kind, step: 0, next: AU.ctx.currentTime + 0.08, dt: 60 / bpm / 4, tr: kind === 'akuma' ? -2 : 0 };
  AU.song.timer = setInterval(songTick, 25);
}
function songStop() { if (AU.song) { if (AU.song.src) { try { AU.song.src.stop(); } catch (e) { /* already stopped */ } } else clearInterval(AU.song.timer); AU.song = null; } }
function songTick() {
  const S = AU.song, c = AU.ctx; if (!S || !c) return;
  while (S.next < c.currentTime + 0.12) {
    if (!AU.muted) playStep(S, S.step, S.next);
    S.step++; S.next += S.dt;
  }
}
function playStep(S, step, t) {
  const o = AU.music, tr = S.tr;
  const bar = Math.floor(step / 16) % 16, s = step % 16;
  const dark = S.kind === 'akuma';
  const intro = S.kind === 'title' && step < 64;
  // drums
  if (s === 0 || s === 8 || (s === 10 && bar % 2)) { tone(o, 'sine', 150, t, 0.16, 0.9, 40); }
  if ((s === 4 || s === 12) && !intro) { noise(o, t, 0.14, 0.45, 'bandpass', 1800); tone(o, 'triangle', 220, t, 0.07, 0.3, 120); }
  if (s % 2 === 0 && !intro) noise(o, t, 0.03, s % 4 ? 0.08 : 0.14, 'highpass', 7000);
  if (bar % 4 === 3 && s >= 12 && !intro) noise(o, t, 0.08, 0.3, 'bandpass', 1000 + s * 100);
  // bass: driving eighths, octave bounce
  const ch = SONG.chords[bar];
  if (s % 2 === 0) {
    const n = ch[(s / 2) % 2] + tr;
    tone(o, dark ? 'sawtooth' : 'square', mtof(n), t, S.dt * 1.8, 0.22, 0, { lp: dark ? 700 : 900 });
  }
  // arpeggio sparkle
  if (!intro && s % 2 === 1) {
    const a = SONG.arps[bar]; const n = a[((s - 1) / 2) % 3] + 12 + tr;
    tone(o, 'square', mtof(n), t, S.dt * 0.9, 0.035);
  }
  // lead (8ths)
  if (s % 2 === 0 && !intro) {
    const i = bar * 8 + s / 2;
    const n = SONG.lead[i];
    if (n !== '.' && n !== '-') {
      let len = 1; while (SONG.lead[(i + len) % SONG.lead.length] === '-') len++;
      const nn = +n + tr - (dark ? 12 : 0);
      const d = S.dt * 2 * len * 0.95;
      tone(o, 'sawtooth', mtof(nn), t, d, 0.12, 0, { lp: 2600, vib: len > 1, sus: 0.7 });
      tone(o, 'square', mtof(nn + 0.08), t, d, 0.06, 0, { lp: 3200, sus: 0.7 });
    }
  }
}
function jingle(kind) {
  const c = AU.ctx; if (!c || AU.muted) return;
  songStop();
  const t = c.currentTime + 0.05, o = AU.music;
  const seq = kind === 'win' ? [[64, 0, .15], [67, .15, .15], [71, .3, .15], [76, .45, .6], [74, 1.05, .15], [76, 1.2, .9]]
    : kind === 'lose' ? [[64, 0, .4], [63, .4, .4], [62, .8, .4], [59, 1.2, 1.2]]
      : [[72, 0, .12], [76, .12, .12], [79, .24, .12], [84, .36, .8]];
  for (const [n, d, l] of seq) { tone(o, 'square', mtof(n), t + d, l, 0.16, 0, { sus: 0.8 }); tone(o, 'sawtooth', mtof(n - 12), t + d, l, 0.08, 0, { lp: 1500 }); }
}
// Voices: the browser's own speech, steered to a deep male English voice and pushed
// fast and loud like an arcade announcer. Silent where a browser has none.
const VOICE = { pick: null };
const MALE = ['Google UK English Male', 'Daniel', 'Aaron', 'Arthur', 'Rocko', 'Fred', 'Alex', 'Ralph', 'Reed', 'Eddy',
  'Gordon', 'Lee', 'Oliver', 'Thomas', 'Microsoft Guy', 'Microsoft David', 'Microsoft Mark', 'Microsoft Christopher', 'Microsoft Eric'];
function pickVoice() {
  try {
    const vs = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
    const gb = vs.filter(v => /^en[-_]GB/i.test(v.lang));
    for (const n of MALE) { const v = gb.find(v => v.name.indexOf(n) === 0 || v.name.includes(n)); if (v) return (VOICE.pick = v); }
    const gbMale = gb.find(v => !/female|kate|serena|stephanie|martha|libby|sonia|hazel|susan/i.test(v.name));
    if (gbMale) return (VOICE.pick = gbMale);
    for (const n of MALE) { const v = vs.find(v => v.name.indexOf(n) === 0 || v.name.includes(n)); if (v) return (VOICE.pick = v); }
    VOICE.pick = vs.find(v => /male/i.test(v.name) && !/female/i.test(v.name)) || null;
  } catch (e) { /* no speech */ }
  return VOICE.pick;
}
if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
// who: 'ann' (announcer) or a fighter id. [pitch, rate]
const VOX = { ann: [0.55, 1.12], lightweight: [0.75, 1.18], zangief: [0.3, 0.86], chicken: [2, 1.55],
  sharks: [0.1, 0.78], akuma: [0.2, 0.82], boneshaker: [0.6, 1] };
// Some characters want a different voice than the announcer: a Russian one for Zangief (it reads English
// with a thick accent), a novelty robot for the Sharks sign, a squeaky one for the chicken.
const VOICE_PREF = {
  lightweight: { lang: /^en[-_]US/i, names: ['Aaron', 'Alex', 'Reed', 'Eddy', 'Rocko', 'Evan', 'Nathan', 'Tom', 'Microsoft Guy', 'Microsoft Christopher', 'Microsoft Eric', 'Microsoft David', 'Microsoft Mark', 'Fred'] },
  zangief: { lang: /^ru/i, names: ['Milena', 'Yuri', 'Katya', 'Google русский', 'Microsoft Pavel', 'Microsoft Irina'] },
  sharks: { names: ['Zarvox', 'Trinoids', 'Ralph', 'Fred', 'Microsoft David'] },
  chicken: { names: ['Junior', 'Bubbles', 'Boing', 'Princess', 'Google US English'] },
};
const VOICE_FOR = {};
function voiceFor(who) {
  const pref = VOICE_PREF[who];
  if (!pref) return VOICE.pick || pickVoice();
  if (VOICE_FOR[who]) return VOICE_FOR[who];
  try {
    const all = speechSynthesis.getVoices(), pool = pref.lang ? all.filter(x => pref.lang.test(x.lang)) : all;
    let v = null;
    for (const n of pref.names) { v = pool.find(x => x.name.indexOf(n) === 0); if (v) break; }
    if (!v && pref.lang) v = pool.find(x => !/female|samantha|kathy|flo|grandma|sandy|shelley|zira|aria|jenny/i.test(x.name)) || pool[0];
    if (v) VOICE_FOR[who] = v;
    return v || VOICE.pick || pickVoice();
  } catch (e) { return VOICE.pick; }
}
// accents done in the text itself, so they still work on a phone with only one voice
const ACCENT = {
  // Zangief: "the" -> "ze", w -> v, a hard rolled "rr", and a "da!" or "comrade" on the end
  zangief: t => t.replace(/\bth/gi, m => m[0] === 'T' ? 'Z' : 'z').replace(/th/gi, 'z')
    .replace(/\bw/gi, m => m === 'W' ? 'V' : 'v').replace(/r(?=[aeiou])/gi, m => m + 'r')
    .replace(/\bI am\b|\bI'm\b/gi, 'Zangief is').replace(/\s*([.!?]?)\s*$/, (m, p) => `${p || '!'} Da, comrade!`),
  // the chicken clucks between words and ends on a big BA-GAWK
  chicken: t => {
    if (/bawk/i.test(t) && t.length < 40) return t + ' buk buk buk, ba-GAWK!';
    const w = t.split(/\s+/), out = ['Bawk!'];
    w.forEach((x, i) => { out.push(x); if (i % 3 === 2 && i < w.length - 1) out.push('bok bok,'); });
    return out.join(' ') + ' Buk buk buk buk, ba-GAWK!';
  },
  // the sign talks like a machine: every word clipped, with beeps in between
  sharks: t => 'Beep. Boop. ' + t.toUpperCase().replace(/[.!?,]+/g, '').split(/\s+/).filter(Boolean).join('. ') + '. Bzzt.',
};
// Pre-recorded voice clips (tools/build_voices.mjs bakes these with macOS voices into ASSETS.vo).
// voice/wpm are used at build time; rate is playback speed at runtime (below 1 = deeper and slower).
const VOICE_CLIP = {
  ann: { voice: 'Daniel', wpm: 195, rate: 1 },
  lightweight: { voice: 'Reed (English (US))', wpm: 200, rate: 0.95 },
  zangief: { voice: 'Milena', wpm: 170, rate: 0.78 },
  chicken: { voice: 'Junior', wpm: 235, rate: 1.25 },
  sharks: { voice: 'Zarvox', wpm: 175, rate: 1 },
  akuma: { voice: 'Rocko (English (UK))', wpm: 150, rate: 0.8 },
};
const VO = { bufs: {}, src: null, want: null };
function voDecode(key, done) {
  const c = AU.ctx, b64 = typeof ASSETS !== 'undefined' && ASSETS.vo && ASSETS.vo[key];
  if (!c || !b64) return false;
  const have = VO.bufs[key];
  if (have instanceof AudioBuffer) { done && done(have); return true; }
  if (have) { if (done) have.push(done); return true; }
  const wait = VO.bufs[key] = done ? [done] : [];
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  c.decodeAudioData(u8.buffer, buf => { VO.bufs[key] = buf; wait.forEach(f => f(buf)); }, () => { VO.bufs[key] = null; });
  return true;
}
function voStop() { try { if (VO.src) VO.src.stop(); } catch (e) { /* already stopped */ } VO.src = null; VO.want = null; }
function voPlay(key, who) {
  if (!AU.ctx || !AU.voice || !(typeof ASSETS !== 'undefined' && ASSETS.vo && ASSETS.vo[key]) || VO.bufs[key] === null) return false;
  voStop(); VO.want = key;
  return voDecode(key, buf => {
    if (VO.want !== key || AU.muted) return;
    const s = AU.ctx.createBufferSource(); s.buffer = buf;
    s.playbackRate.value = (VOICE_CLIP[who] || VOICE_CLIP.ann).rate;
    s.connect(AU.voice); s.start(); VO.src = s;
  });
}
// decode the clips a few at a time in the background so the first line of each doesn't lag
function voWarm() {
  if (typeof ASSETS === 'undefined' || !ASSETS.vo) return;
  const keys = Object.keys(ASSETS.vo);
  const next = () => { for (let i = 0; i < 4 && keys.length; i++) voDecode(keys.shift()); if (keys.length) setTimeout(next, 60); };
  setTimeout(next, 200);
}
function say(text, who = 'ann') {
  if (AU.muted) return;
  if (who === 'sharks') sfx('robo');
  if (who === 'chicken') sfx('cluck');
  if (voPlay(`${who}|${text}`, who)) { try { speechSynthesis.cancel(); } catch (e) { /* none */ } return; }
  try {
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(ACCENT[who] ? ACCENT[who](text) : text);
    const [pitch, rate] = VOX[who] || VOX.ann;
    u.pitch = pitch; u.rate = rate; u.volume = 1;
    const v = voiceFor(who);
    if (v) u.voice = v;
    u.lang = (v && v.lang) || 'en-US';
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { /* no voice: fine */ }
}

// ============================================================ input
const keys = new Set();
const KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd',
  KeyJ: 'a', KeyZ: 'a', KeyK: 's', KeyX: 's', KeyL: 'x', KeyC: 'x', KeyH: 't', KeyV: 't', Space: 'a', Enter: 'start', Escape: 'pause', KeyP: 'pause' };
const queued = { a: 0, s: 0, x: 0, t: 0, start: 0, pause: 0, tap: 0, pos: null, nav: {} };
function toGame(x, y) { const s = Math.min(sw / W, sh / H); return [(x - (sw - W * s) / 2) / s, (y - (sh - H * s) / 2) / s]; }
addEventListener('keydown', e => {
  const k = KEYMAP[e.code];
  if (!k) { if (e.code === 'KeyM') { AU.muted = !AU.muted; voStop(); } if (e.code === 'KeyF') toggleFs(); if (e.code === 'Backquote' && DEBUG) queued.ko = 1; return; }
  e.preventDefault(); audioWake();
  if (!e.repeat) { if (k in queued) queued[k] = 1; queued.tap = 1; if ('lrud'.includes(k)) queued.nav[k] = 1; }
  keys.add(k);
});
addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys.delete(k); });

let touchMode = /touch/.test(location.search);
const touches = new Map(); // id -> {role, x, y, ox, oy}
let stick = { on: false, ox: 0, oy: 0, x: 0, y: 0 };
let layout = {};
function screenPt(t) { const r = cv.getBoundingClientRect(); return [t.clientX - r.left, t.clientY - r.top]; }
function btnAt(x, y) {
  for (const b of ['x', 'a', 's', 't']) {
    const B = layout[b]; if (!B || (b === 'x' && !layout.superOn)) continue;
    if (Math.hypot(x - B.x, y - B.y) < B.r * 1.3) return b;
  }
  return null;
}
cv.addEventListener('touchstart', e => {
  e.preventDefault(); audioWake(); touchMode = true;
  for (const t of e.changedTouches) {
    const [x, y] = screenPt(t);
    if (onFs(x, y)) { touches.set(t.identifier, { role: 'fs' }); continue; }
    queued.tap = 1;
    queued.pos = toGame(x, y);
    if (layout.pause && Math.hypot(x - layout.pause.x, y - layout.pause.y) < layout.pause.r * 1.6) { queued.pause = 1; continue; }
    const b = btnAt(x, y);
    if (b) { touches.set(t.identifier, { role: b }); queued[b] = 1; layout.pressed = layout.pressed || {}; layout.pressed[b] = 8; continue; }
    if (x < layout.sw * 0.5) {
      touches.set(t.identifier, { role: 'stick' });
      stick = { on: true, ox: x, oy: y, x, y };
    }
  }
}, { passive: false });
cv.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    const T = touches.get(t.identifier);
    if (T && T.role === 'stick') {
      const [x, y] = screenPt(t);
      stick.x = x; stick.y = y;
      // drag the base along so the stick never feels "stuck"
      const dx = x - stick.ox, dy = y - stick.oy, d = Math.hypot(dx, dy), max = layout.stickR * 1.25;
      if (d > max) { stick.ox = x - dx / d * max; stick.oy = y - dy / d * max; }
    }
  }
}, { passive: false });
const tend = e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    const T = touches.get(t.identifier);
    if (T && T.role === 'stick') stick.on = false;
    if (T && T.role === 'fs' && e.type === 'touchend') toggleFs();
    touches.delete(t.identifier);
  }
};
cv.addEventListener('touchend', tend, { passive: false });
cv.addEventListener('touchcancel', tend, { passive: false });
cv.addEventListener('mousedown', e => { audioWake();
  const r = cv.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
  if (onFs(x, y)) { toggleFs(); return; }
  queued.tap = 1;
  queued.pos = toGame(x, y);
  if (G.scene === 'fight') { const b = btnAt(x, y); if (b) { queued[b] = 1; layout.pressed = layout.pressed || {}; layout.pressed[b] = 8; } }
  if (layout.pause && Math.hypot(x - layout.pause.x, y - layout.pause.y) < layout.pause.r * 1.6) queued.pause = 1; });

function readInput() {
  const held = b => [...touches.values()].some(T => T.role === b);
  const inp = { l: keys.has('l'), r: keys.has('r'), u: keys.has('u'), d: keys.has('d'),
    a: queued.a, s: queued.s, x: queued.x, t: queued.t };
  if (stick.on) {
    const dx = stick.x - stick.ox, dy = stick.y - stick.oy, th = layout.stickR * 0.32;
    if (dx > th) inp.r = true; if (dx < -th) inp.l = true;
    if (dy < -th * 1.25) inp.u = true; if (dy > th * 1.1) inp.d = true;
  }
  inp.held = { a: held('a') || keys.has('a'), s: held('s') || keys.has('s') };
  const o = { tap: queued.tap, start: queued.start || queued.a || queued.s, pause: queued.pause, pos: queued.pos, nav: queued.nav };
  queued.pos = null; queued.nav = {};
  queued.a = queued.s = queued.x = queued.t = queued.start = queued.pause = queued.tap = 0;
  return [inp, o];
}

// ============================================================ effects
let parts = [];
function burst(x, y, lvl, color) {
  const n = 6 + lvl * 4;
  for (let i = 0; i < n; i++) {
    const a = R(0, Math.PI * 2), s = R(3, 6 + lvl * 3);
    parts.push({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: R(8, 14), max: 14, c: color });
  }
  parts.push({ k: 'ring', x, y, r: 8, vr: 4 + lvl * 2, life: 10, max: 10, c: color });
  parts.push({ k: 'star', x, y, r: 18 + lvl * 10, life: 6, max: 6, c: '#fff' });
}
function flames(x, y, n, s = 1) {
  for (let i = 0; i < n; i++) parts.push({ k: 'flame', x: x + R(-16, 16) * s, y: y + R(-20, 20) * s, vx: R(-1.5, 1.5) * s, vy: R(-5, -1.5) * s,
    life: R(12, 24), max: 24, r: R(6, 14) * s });
}
function puff(x, y, n, c, k = 'dust') {
  for (let i = 0; i < n; i++) parts.push({ k, x: x + R(-20, 20), y: y + R(-6, 2), vx: R(-2.5, 2.5), vy: R(-2.8, -0.4),
    life: R(16, 30), max: 30, c, r: R(4, 10) });
}
function popText(text, x, y, c = '#ffe14a', size = 30) {
  parts.push({ k: 'text', text, x, y, vy: -1.2, life: 50, max: 50, c, size });
}
function stepParts() {
  for (const p of parts) {
    p.life--;
    if (p.k === 'ring') p.r += p.vr;
    else if (p.k === 'text') p.y += p.vy;
    else { p.x += p.vx || 0; p.y += p.vy || 0; if (p.k === 'foam' || p.k === 'feather') p.vy += 0.25; else if (p.k === 'spark') { p.vx *= 0.85; p.vy *= 0.85; } }
  }
  parts = parts.filter(p => p.life > 0);
}
function drawParts(camX) {
  for (const p of parts) {
    const a = clamp(p.life / p.max, 0, 1), x = p.x - camX, y = p.y;
    ctx.globalAlpha = a;
    switch (p.k) {
      case 'spark':
        ctx.strokeStyle = p.c; ctx.lineWidth = 4; ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x - p.vx * 3, y - p.vy * 3); ctx.stroke(); break;
      case 'ring': ctx.strokeStyle = p.c; ctx.lineWidth = 5 * a; ctx.beginPath(); ctx.arc(x, y, p.r, 0, 7); ctx.stroke(); break;
      case 'star': {
        ctx.fillStyle = p.c; ctx.beginPath();
        for (let i = 0; i < 16; i++) { const r = i % 2 ? p.r * 0.35 : p.r; const t = i / 16 * Math.PI * 2; ctx.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); }
        ctx.fill(); break;
      }
      case 'dust': case 'foam': ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(x, y, p.r * (p.k === 'dust' ? 2 - a : 1), 0, 7); ctx.fill(); break;
      case 'feather':
        ctx.fillStyle = p.c; ctx.save(); ctx.translate(x, y); ctx.rotate(p.life * 0.3); ctx.beginPath(); ctx.ellipse(0, 0, 9, 3.5, 0, 0, 7); ctx.fill(); ctx.restore(); break;
      case 'text': outlineText(p.text, x, y, p.size, p.c, 'center'); break;
      case 'flame': {
        const rr = p.r * (0.4 + a * 0.8);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = a > 0.6 ? '#fff2a0' : a > 0.35 ? '#ffa020' : '#e0300a';
        ctx.beginPath(); ctx.moveTo(x, y - rr * 2.2); ctx.quadraticCurveTo(x + rr, y - rr * 0.4, x, y + rr);
        ctx.quadraticCurveTo(x - rr, y - rr * 0.4, x, y - rr * 2.2); ctx.fill(); ctx.restore(); break;
      }
    }
  }
  ctx.globalAlpha = 1;
}
function outlineText(t, x, y, size, fill, align = 'center', stroke = '#000', lw) {
  ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = lw || Math.max(3, size / 6); ctx.strokeStyle = stroke;
  ctx.strokeText(t, x, y);
  ctx.fillStyle = fill; ctx.fillText(t, x, y);
}
function sfText(t, x, y, size, top = '#fff6a0', bot = '#ff7a00') {
  ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size / 4; ctx.strokeStyle = '#000'; ctx.strokeText(t, x + 3, y + 4);
  ctx.lineWidth = size / 5; ctx.strokeStyle = '#2a0a00'; ctx.strokeText(t, x, y);
  const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
  g.addColorStop(0, top); g.addColorStop(0.55, bot); g.addColorStop(1, '#a01000');
  ctx.fillStyle = g; ctx.fillText(t, x, y);
}

// ============================================================ fighters
// --- Lightweight: a cut-out puppet made from the can art
const LWS = 1;   // parts are pre-scaled by the build
function lwPose(p, gt) {
  const P = { ux: 0, uy: 0, ur: 0, lb: 0, lf: 0, ls: 1, rot: 0, hat: 1, ghost: 0, flip: 1 };
  const t = p.t, a = p.anim, mvv = p.mv;
  const ph = mvv ? (t < mvv.st ? 0 : t < mvv.st + mvv.ac ? 1 : 2) : 0;
  switch (a) {
    case 'idle': P.uy = Math.sin(gt / 9) * 2.5; P.ur = Math.sin(gt / 18) * 1.5; P.lb = 4; P.lf = -4; break;
    case 'walk': case 'walkb': { const s = Math.sin(gt * 0.28) * 15; P.lb = s; P.lf = -s; P.uy = Math.abs(s) * 0.15; P.ur = a === 'walk' ? 3 : -3; break; }
    case 'crouch': case 'rise': P.ls = 0.62; P.lb = 14; P.lf = -14; P.ur = 4; break;
    case 'cblock': P.ls = 0.6; P.lb = 18; P.lf = -18; P.ur = -30; P.ux = -10; P.uy = 6; break;
    case 'jump': P.lb = 28; P.lf = -38; P.ls = 0.82; P.ur = p.vy > 0 ? -4 : 6; break;
    case 'jkick': P.lb = 30; P.lf = -82; P.ur = -12; break;
    // stand combo: every hit lunges, the body twists and stretches with it
    case 'jab': P.ur = ph === 1 ? 16 : ph === 0 ? -8 : 6; P.ux = ph === 1 ? 26 : -4; P.lb = 22; P.lf = -16; P.ls = 0.94; break;
    case 'jab2':   // spinning backfist: turns his back on the wind-up, whips round on the hit
      P.flip = ph === 0 ? -1 : 1; P.ur = ph === 1 ? 24 : 4; P.ux = ph === 1 ? 32 : 0; P.uy = -6; P.lb = 26; P.lf = -20; break;
    case 'strong':   // rising barbell uppercut, up on his toes
      P.ur = ph === 0 ? 18 : ph === 1 ? -34 : -10; P.ux = ph === 1 ? 18 : 8; P.uy = ph === 0 ? 10 : ph === 1 ? -30 : -8;
      P.ls = ph === 0 ? 0.72 : ph === 1 ? 1.08 : 1; P.lb = ph === 1 ? 4 : 20; P.lf = ph === 1 ? -6 : -20; break;
    case 'fin': {   // leaping barbell slam: tuck, front flip, crash down
      const k = mvv ? clamp((t - mvv.st) / (mvv.ac + 4), 0, 1) : 0;
      if (ph === 0) { P.ls = 0.66; P.lb = 24; P.lf = -24; P.ur = -20; P.uy = 6; }
      else if (ph === 1 || p.y > 2) { P.rot = k * 360; P.piv = 90; P.ls = 0.8; P.lb = 40; P.lf = -50; P.ur = 30; P.ux = 10; }
      else { P.ls = 0.62; P.lb = 30; P.lf = -40; P.ur = 40; P.ux = 24; P.uy = 10; }
      break;
    }
    // crouch combo
    case 'cjab': P.ls = 0.62; P.lb = 16; P.lf = -16; P.ur = ph === 1 ? 18 : 0; P.ux = ph === 1 ? 22 : 0; P.uy = 4; break;
    case 'cjab2': P.ls = 0.6; P.lb = 18; P.lf = -18; P.ur = ph === 1 ? 26 : -6; P.ux = ph === 1 ? 28 : -4; P.uy = 6; break;
    case 'clow': P.ls = 0.6; P.lb = 24; P.lf = ph === 1 ? -100 : -44; P.ur = -14; P.ux = -10; P.uy = 4; break;
    case 'tatsu': P.flip = Math.floor(gt / 4) % 2 ? -1 : 1; P.lb = 50; P.lf = -50; P.ls = 0.86; P.ur = 6; break;
    case 'throw': P.ur = 22; P.ux = 34; P.lb = 30; P.lf = -26; P.ls = 0.9; break;   // big lunge grab
    case 'throwing': {   // overhead press: squat, drive, lock out, two reps, then heave
      const tt = p.t;
      if (tt < 14) { P.ls = 0.7 + tt / 14 * 0.3; P.ur = -10; P.uy = 8 - tt; P.lb = 24; P.lf = -24; }
      else if (tt < 38) { const r = Math.abs(Math.sin((tt - 14) / 12 * Math.PI)); P.ls = 0.86 + r * 0.14; P.uy = -18 + r * 10; P.ur = -4; P.lb = 22; P.lf = -22; }
      else { P.ur = -38; P.ux = -14; P.uy = -10; P.lb = 30; P.lf = -12; }
      break;
    }
    case 'kick':   // roundhouse: the whole body leans back into it
      P.rot = ph === 1 ? -16 : 0; P.piv = 60; P.ur = ph === 1 ? -26 : -14; P.lb = 6; P.lf = ph === 0 ? -40 : ph === 1 ? -112 : -50; P.ux = -10; break;
    case 'sweep': P.ls = 0.56; P.lb = 24; P.lf = ph === 1 ? -104 : -40; P.ur = -12; P.ux = -6; P.flip = ph === 0 && t % 6 < 3 ? -1 : 1; break;
    case 'fb': P.ur = t < mvv.st ? -18 : 18; P.ux = t < mvv.st ? -8 : 12; P.lb = 14; P.lf = -10; break;
    case 'dp': P.ur = ph === 0 ? 6 : -10; P.lb = 30; P.lf = -40; P.ls = 0.86; P.ux = 4; break;
    case 'super': { const s = Math.sin(gt * 0.7) * 30; P.ur = 22; P.ux = 16; P.lb = s; P.lf = -s; P.ghost = ph === 1; break; }
    case 'hit': P.ur = -20; P.ux = -12; P.lb = -6; P.lf = 10; break;
    case 'block': P.ur = -30; P.ux = -12; P.uy = 4; P.lb = 20; P.lf = -18; P.ls = 0.92; break;
    case 'fall': P.rot = -55; P.lb = 20; P.lf = -20; break;
    case 'down': P.rot = -88; P.lb = 8; P.lf = -8; break;
    case 'thrown': P.rot = (gt * 30) % 360; break;
    case 'win': P.uy = -Math.abs(Math.sin(gt / 7)) * 10; P.ur = Math.sin(gt / 7) * 4; P.lb = 8; P.lf = -8; break;
  }
  return P;
}
const LW_SKIN = '#e3922a', LW_SHADE = '#a35a08';
function lwLeg(name, hx, hy, deg, ls, legLen, back) {
  ctx.save();
  ctx.translate(hx, hy); ctx.rotate(deg * DEG);
  spr(name, 0, 0, LWS, false, 0, 1, 1, ls);
  // ankle position along the leg; the foot stays level with the floor
  ctx.save(); ctx.translate(0, legLen * ls - 3); ctx.rotate(-deg * DEG); ctx.scale(0.7, 0.7);
  ctx.fillStyle = back ? LW_SHADE : LW_SKIN; ctx.strokeStyle = '#111'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-9, -7); ctx.quadraticCurveTo(-12, 4, -6, 5); ctx.lineTo(18, 5);
  ctx.quadraticCurveTo(26, 4, 24, -2); ctx.quadraticCurveTo(18, -7, 8, -8); ctx.lineTo(-9, -7); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.beginPath();                 // toes
  for (const tx of [13, 17, 21]) { ctx.moveTo(tx, 5); ctx.lineTo(tx - 1, 1); }
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}
const LW_TRAIL = new Set(['jab', 'jab2', 'strong', 'kick', 'fin', 'cjab', 'cjab2', 'clow', 'sweep', 'throw', 'dp', 'tatsu']);
function drawLW(p, x, y, gt, alpha = 1) {
  const v = p.mv, t = p.t;
  const act = p.st === 'move' && v && LW_TRAIL.has(p.anim) && t >= v.st - 2 && t < v.st + v.ac + 4;
  if (act) {
    // afterimages and speed lines behind every combo hit
    for (let i = 3; i >= 1; i--) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      drawLWBody(p, x - p.face * i * 20, y + i * 2, gt, alpha * 0.16 * (4 - i) / 3);
      ctx.restore();
    }
    ctx.save(); ctx.strokeStyle = 'rgba(255,240,180,0.55)'; ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const ly = y - 30 - ((i * 37 + gt * 11) % 170), lx = x - p.face * (40 + (i * 23) % 50);
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - p.face * (50 + i * 10), ly); ctx.stroke();
    }
    ctx.restore();
  }
  drawLWBody(p, x, y, gt, alpha);
  if (p.anim === 'block' || p.anim === 'cblock') drawGuard(p, x, y, gt, p.anim === 'cblock');
}
function drawGuard(p, x, y, gt, low) {
  const cx = x + p.face * 54, cy = y - (low ? 70 : 110), rh = low ? 62 : 96;
  const hit = p.st === 'block', pulse = hit ? 1 : 0.55 + Math.sin(gt / 4) * 0.15;
  ctx.save();
  ctx.globalAlpha = pulse;
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rh);
  g.addColorStop(0, 'rgba(120,220,255,0.15)'); g.addColorStop(0.7, 'rgba(80,200,255,0.5)'); g.addColorStop(1, 'rgba(220,250,255,0.95)');
  ctx.fillStyle = g; ctx.strokeStyle = hit ? '#fff' : '#7df'; ctx.lineWidth = hit ? 5 : 3;
  ctx.beginPath(); ctx.ellipse(cx, cy, 26, rh, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(220,250,255,0.6)';
  for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(cx - 22, cy + i * rh / 4); ctx.lineTo(cx + 22, cy + i * rh / 4); ctx.stroke(); }
  ctx.globalAlpha = 1;
  if (hit) outlineText('GUARD!', cx, cy - rh - 14, 20, '#9ef');
  ctx.restore();
}
function drawLWBody(p, x, y, gt, alpha = 1) {
  const P = lwPose(p, gt);
  const legLen = ATLAS.lw_legF[3] - ATLAS.lw_legF[5];
  const hipY = -legLen * P.ls;
  ctx.save();
  ctx.translate(x, y - 6);
  ctx.scale(p.face, 1);
  if (P.rot) { const pv = P.piv || 20; ctx.translate(0, -pv); ctx.rotate(P.rot * DEG); if (P.piv) ctx.translate(0, pv); }
  ctx.globalAlpha = alpha;
  const hipL = -17, hipR = 15;
  if (P.flip < 0) ctx.scale(-1, 1);
  lwLeg('lw_legB', hipL, hipY, P.lb, P.ls, legLen, true);
  lwLeg('lw_legF', hipR, hipY, P.lf, P.ls, legLen, false);
  ctx.translate(P.ux, hipY + P.uy + 6);
  ctx.rotate(P.ur * DEG);
  spr('lw_upper', 0, 0, LWS);
  // Beermas santa hat
  if (P.hat) {
    const f = ATLAS.lw_upper, hx = 0, hy = -f[5] + 4;
    ctx.fillStyle = '#d4202a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(hx - 17, hy + 6); ctx.quadraticCurveTo(hx - 2, hy - 30, hx + 26, hy - 18);
    ctx.lineTo(hx + 18, hy + 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(hx, hy + 6, 21, 6, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(hx + 27, hy - 18, 6, 0, 7); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// --- Zangief: drawn in code as a chunky pixel doll (the sprite sheet site blocks downloads)
const zg = document.createElement('canvas'); zg.width = 140; zg.height = 120;
const zx = zg.getContext('2d');
const ZS = 2.35; // Zangief upscale
const AS = 2.3;  // Akuma upscale
function zgPose(p, gt) {
  const t = p.t, a = p.anim, v = p.mv;
  const ph = v ? (t < v.st ? 0 : t < v.st + v.ac ? 1 : 2) : 0;
  const b = Math.sin(gt / 8);
  const P = { lean: 6, hip: 42, sh: 25, el: 105, sb: 15, eb: 115, hf: 12, kf: 8, hb: -14, kb: 6, rot: 0, flip: 1, dy: 0 };
  switch (a) {
    case 'idle': P.dy = b * 0.8; P.sh = 25 + b * 4; P.sb = 15 - b * 4; break;
    case 'walk': case 'walkb': { const s = Math.sin(gt * 0.2) * 22; P.hf = s; P.hb = -s; P.kf = 10 + Math.max(0, s); P.kb = 10 + Math.max(0, -s); break; }
    case 'crouch': case 'rise': case 'cblock': P.hip = 26; P.hf = 70; P.kf = 120; P.hb = 20; P.kb = 110; P.lean = 18;
      if (a === 'cblock') { P.sh = 50; P.el = 150; P.sb = 50; P.eb = 150; } break;
    case 'jump': P.hf = 70; P.kf = 120; P.hb = 40; P.kb = 110; P.sh = 120; P.sb = 140; P.el = 30; P.eb = 20; break;
    case 'jkick': P.rot = 70; P.sh = 160; P.sb = 140; P.el = 10; P.eb = 10; P.hf = -20; P.hb = -30; break;
    case 'jab': P.sh = ph === 1 ? 90 : 50; P.el = ph === 1 ? 0 : 60; P.lean = ph === 1 ? 14 : 6; break;
    case 'jab2': P.sb = ph === 1 ? 88 : 40; P.eb = ph === 1 ? 0 : 80; P.lean = ph === 1 ? 16 : 6; break;
    case 'strong': P.sb = ph === 1 ? 92 : 20; P.eb = ph === 1 ? 0 : 120; P.lean = ph === 1 ? 24 : -4; P.sh = 10; P.el = 120; break;
    case 'kick': P.hf = ph === 1 ? 95 : 45; P.kf = ph === 1 ? 4 : 70; P.lean = -16; break;
    case 'fin': if (ph === 0) { P.sh = 175; P.el = 20; P.sb = 175; P.eb = 20; P.lean = -10; }
      else { P.sh = 100; P.el = 0; P.sb = 96; P.eb = 4; P.lean = 34; } break;
    case 'tatsu': P.sh = 90; P.el = 0; P.sb = -90; P.eb = 0; P.flip = Math.floor(t / 5) % 2 ? -1 : 1; P.hf = 20; P.hb = -20; break;
    case 'sweep': P.hip = 24; P.hb = 20; P.kb = 110; P.hf = ph === 1 ? 92 : 50; P.kf = ph === 1 ? 0 : 60; P.lean = 26; break;
    case 'dp': P.sh = 90; P.el = 0; P.sb = -90; P.eb = 0; P.lean = 0; P.flip = Math.floor(t / 6) % 2 ? -1 : 1; break;
    case 'throw': P.sh = 70; P.el = 25; P.sb = 75; P.eb = 25; P.lean = 18; break;
    case 'throwing': P.sh = 170; P.el = 30; P.sb = 170; P.eb = 30; P.flip = p.spin ? -1 : 1; P.hf = 30; P.kf = 50; break;
    case 'hit': P.lean = -24; P.sh = -30; P.sb = -40; P.el = 40; P.eb = 30; break;
    case 'block': P.sh = 45; P.el = 150; P.sb = 50; P.eb = 150; P.lean = -4; break;
    case 'fall': P.rot = -60; P.sh = 140; P.sb = 120; break;
    case 'down': P.rot = -90; P.sh = 160; P.sb = 150; P.hf = 10; P.hb = -10; break;
    case 'thrown': P.rot = (gt * 30) % 360; break;
    case 'win': P.sh = 165 + b * 8; P.el = 50; P.sb = 165 - b * 8; P.eb = 50; break;
  }
  return P;
}
// One doll renderer, two costumes. Each fighter is drawn into a small offscreen
// canvas and blown up with nearest-neighbour so it reads as chunky pixel art.
const ZC = { kind: 'zg', skin: '#d88a5c', shade: '#a75f3c', hair: '#5b240f', red: '#cf1f2b', dred: '#7c0f16', gold: '#f0c23a', ol: '#1a0a05',
  L: { th: 19, sh: 19, ua: 17, fa: 16, torso: 36 }, W: { th: 15, sh: 12, ua: 13, fa: 12, sho: 15 } };
const AC = { kind: 'ak', skin: '#b56a3f', shade: '#7c4024', hair: '#d0121c', gi: '#4b4b55', dgi: '#2b2b32', bead: '#3a2412', rope: '#8a6a3a', ol: '#120808',
  L: { th: 19, sh: 20, ua: 16, fa: 16, torso: 34 }, W: { th: 13, sh: 11, ua: 10, fa: 9, sho: 12 } };
function limb(c, x1, y1, x2, y2, w, col, ol = '#1a0a05') {
  c.lineCap = 'round';
  c.strokeStyle = ol; c.lineWidth = w + 2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}
function drawDoll(P, K) {
  const c = zx, L = K.L, Wd = K.W, ak = K.kind === 'ak';
  c.clearRect(0, 0, zg.width, zg.height);
  c.save();
  c.translate(70, 110 + P.dy);
  const hipX = 0, hipY = -P.hip;
  const leg = (ha, ka, back) => {
    const ox = hipX + (back ? -5 : 5);
    const kx = ox + Math.sin(ha * DEG) * L.th, ky = hipY + Math.cos(ha * DEG) * L.th;
    const sa = (ha - ka) * DEG;
    const fx = kx + Math.sin(sa) * L.sh, fy = ky + Math.cos(sa) * L.sh;
    if (ak) {
      const col = back ? K.dgi : K.gi;
      limb(c, ox, hipY, kx, ky, Wd.th + 2, col, K.ol);
      limb(c, kx, ky, fx, fy - 3, Wd.sh + 3, col, K.ol);           // baggy gi trousers
      c.fillStyle = back ? K.shade : K.skin; c.fillRect(fx - 3, fy - 3, 10, 4);   // bare feet
    } else {
      const col = back ? K.shade : K.skin;
      limb(c, ox, hipY, kx, ky, Wd.th, col, K.ol);
      limb(c, kx, ky, fx, fy, Wd.sh, col, K.ol);
      limb(c, fx - 1, fy - 5, fx + 1, fy, 11, back ? K.dred : K.red, K.ol);   // boots
      c.fillStyle = back ? K.dred : K.red; c.fillRect(fx - 3, fy - 2, 11, 5);
    }
  };
  const lean = P.lean * DEG;
  const nx = hipX + Math.sin(lean) * L.torso, ny = hipY - Math.cos(lean) * L.torso;
  const arm = (sa, ea, back) => {
    const sx = nx + (back ? -Wd.sho : Wd.sho) * Math.cos(lean), sy = ny + 6;
    const a1 = sa * DEG;
    const ex = sx + Math.sin(a1) * L.ua, ey = sy + Math.cos(a1) * L.ua;
    const a2 = (sa + ea) * DEG;
    const hx = ex + Math.sin(a2) * L.fa, hy = ey + Math.cos(a2) * L.fa;
    const col = back ? K.shade : K.skin;
    limb(c, sx, sy, ex, ey, Wd.ua, col, K.ol);
    limb(c, ex, ey, hx, hy, Wd.fa, col, K.ol);
    if (!ak) { c.fillStyle = K.gold; c.beginPath(); c.arc(ex + (hx - ex) * 0.75, ey + (hy - ey) * 0.75, 5.4, 0, 7); c.fill(); }
    else { c.fillStyle = back ? K.dgi : K.gi; c.beginPath(); c.arc(sx, sy, 6, 0, 7); c.fill(); }   // torn sleeve stub
    c.fillStyle = col; c.strokeStyle = K.ol; c.lineWidth = 1; c.beginPath(); c.arc(hx, hy, ak ? 5 : 6.2, 0, 7); c.fill(); c.stroke();
    if (P.glow && !back) { c.fillStyle = 'rgba(255,60,90,0.7)'; c.beginPath(); c.arc(hx, hy, 8, 0, 7); c.fill(); }
  };
  arm(P.sb, P.eb, true);
  leg(P.hb, P.kb, true);
  c.save(); c.translate(hipX, hipY); c.rotate(lean);
  if (ak) {
    // gi top open to the chest, rope belt, prayer beads
    c.fillStyle = K.ol; c.beginPath(); c.moveTo(-12, 2); c.lineTo(-19, -32); c.quadraticCurveTo(0, -40, 19, -32); c.lineTo(12, 2); c.fill();
    c.fillStyle = K.gi; c.beginPath(); c.moveTo(-11, 1); c.lineTo(-18, -31); c.quadraticCurveTo(0, -38.5, 18, -31); c.lineTo(11, 1); c.fill();
    c.fillStyle = K.skin; c.beginPath(); c.moveTo(-9, -32); c.lineTo(9, -32); c.lineTo(1, -10); c.fill();
    c.fillStyle = K.shade; c.fillRect(-1, -28, 2, 14);
    c.fillStyle = K.dgi; c.fillRect(-12, -4, 24, 3);
    c.fillStyle = K.rope; c.fillRect(-12, -6, 24, 4); c.fillRect(6, -3, 3, 9); c.fillRect(10, -3, 3, 7);
  } else {
    c.fillStyle = K.ol; c.beginPath(); c.moveTo(-14, 0); c.lineTo(-24, -34); c.quadraticCurveTo(0, -46, 24, -34); c.lineTo(14, 0); c.fill();
    c.fillStyle = K.skin; c.beginPath(); c.moveTo(-12.5, -1); c.lineTo(-22.5, -33); c.quadraticCurveTo(0, -44, 22.5, -33); c.lineTo(12.5, -1); c.fill();
    c.fillStyle = K.shade; c.fillRect(-14, -22, 12, 2); c.fillRect(2, -22, 12, 2); c.fillRect(-1, -34, 2, 30);
    c.fillRect(-7, -14, 5, 2); c.fillRect(2, -14, 5, 2); c.fillRect(-7, -8, 5, 2); c.fillRect(2, -8, 5, 2);
    c.fillStyle = K.hair; // chest hair
    for (let i = 0; i < 40; i++) { const a = i * 2.4, r = (i % 8) * 1.6; c.fillRect(Math.cos(a) * r * 1.6 - 1, -26 + Math.sin(a) * r, 2, 2); }
    c.fillStyle = K.ol; c.fillRect(-16, -7, 32, 15);
    c.fillStyle = K.red; c.fillRect(-15, -6, 30, 13); // trunks
    c.fillStyle = K.gold; c.fillRect(-15, -7, 30, 3); // belt
  }
  c.restore();
  leg(P.hf, P.kf, false);
  // head
  c.save(); c.translate(nx, ny); c.rotate(lean * 0.5);
  if (ak) {
    c.fillStyle = K.bead;
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.1 + i * 0.1); c.beginPath(); c.arc(Math.cos(a) * 11, 2 + Math.sin(a) * 7, 2.6, 0, 7); c.fill(); }
    c.fillStyle = K.ol; c.fillRect(-6, -3, 12, 6); c.fillStyle = K.skin; c.fillRect(-5, -3, 10, 5);
    c.fillStyle = K.ol; c.beginPath(); c.ellipse(1, -11, 8.5, 10, 0, 0, 7); c.fill();
    c.fillStyle = K.skin; c.beginPath(); c.ellipse(1, -11, 7.3, 8.8, 0, 0, 7); c.fill();
    c.fillStyle = K.hair;   // wild red hair
    c.beginPath(); c.moveTo(-9, -12); c.lineTo(-14, -24); c.lineTo(-6, -21); c.lineTo(-7, -31); c.lineTo(0, -23); c.lineTo(4, -32);
    c.lineTo(7, -22); c.lineTo(14, -26); c.lineTo(10, -16); c.lineTo(9, -18); c.lineTo(-6, -18); c.closePath(); c.fill();
    c.fillRect(-9, -18, 5, 12);
    c.fillStyle = K.ol; c.fillRect(2, -15, 8, 2);                    // brow
    c.fillStyle = '#fff'; c.fillRect(5, -13, 4, 2);                  // glowing eye
    c.fillStyle = '#ff2030'; c.fillRect(7, -13, 2, 2);
    c.fillStyle = K.hair; c.fillRect(2, -5, 8, 3); c.fillRect(-2, -3, 6, 4);   // goatee
  } else {
    c.fillStyle = K.ol; c.fillRect(-9, -3, 18, 6);                 // thick neck
    c.fillStyle = K.skin; c.fillRect(-8, -3, 16, 6);
    c.fillStyle = K.ol; c.beginPath(); c.ellipse(1, -11, 10, 11.5, 0, 0, 7); c.fill();
    c.fillStyle = K.skin; c.beginPath(); c.ellipse(1, -11, 8.8, 10.3, 0, 0, 7); c.fill();
    c.fillStyle = K.hair; c.fillRect(-2, -26, 6, 10);              // mohawk
    c.fillRect(-5, -25, 4, 4); c.fillRect(-8, -12, 3, 7);          // sideburn
    c.beginPath(); c.moveTo(-7, -8); c.lineTo(11, -8); c.lineTo(6, 3); c.lineTo(-4, 3); c.fill();  // beard
    c.fillStyle = K.skin; c.fillRect(3, -6, 6, 2);                 // mouth gap
    c.fillStyle = K.hair; c.fillRect(3, -16, 7, 2);                // brow
    c.fillStyle = '#fff'; c.fillRect(5, -14, 4, 3);                // eye
    c.fillStyle = '#000'; c.fillRect(7, -14, 2, 3);
    c.fillStyle = K.shade; c.fillRect(-4, -16, 2, 7);              // scar
  }
  c.restore();
  arm(P.sh, P.el, false);
  c.restore();
}
function blitDoll(p, P, x, y, alpha, S = ZS) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(p.face * P.flip, 1);
  if (P.rot) { ctx.translate(0, -30); ctx.rotate(P.rot * DEG); ctx.translate(0, 30); }
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(zg, -70 * S, -110 * S, zg.width * S, zg.height * S);
  ctx.imageSmoothingEnabled = true;
  ctx.restore();
}
function drawZangief(p, x, y, gt, alpha = 1) {
  const P = zgPose(p, gt);
  drawDoll(P, ZC);
  blitDoll(p, P, x, y, alpha);
}

// --- Akuma: same doll, dark gi, Raging Demon attitude
function akPose(p, gt) {
  const t = p.t, a = p.anim, v = p.mv;
  const ph = v ? (t < v.st ? 0 : t < v.st + v.ac ? 1 : 2) : 0;
  const b = Math.sin(gt / 9);
  // fighting stance: lead fist forward, rear fist chambered, wide low base
  const P = { lean: 8, hip: 38, sh: 62, el: 75, sb: 25, eb: 120, hf: 28, kf: 14, hb: -30, kb: 6, rot: 0, flip: 1, dy: b * 0.7, glow: 0 };
  switch (a) {
    case 'walk': case 'walkb': { const s = Math.sin(gt * 0.22) * 16; P.hf = 20 + s; P.hb = -22 - s; P.kf = 12 + Math.max(0, s); P.kb = 8 + Math.max(0, -s); break; }
    case 'crouch': case 'rise': P.hip = 24; P.hf = 75; P.kf = 125; P.hb = 10; P.kb = 105; P.lean = 16; break;
    case 'cblock': P.hip = 24; P.hf = 75; P.kf = 125; P.hb = 10; P.kb = 105; P.lean = 6; P.sh = 40; P.el = 150; P.sb = 45; P.eb = 150; break;
    case 'jump': P.hf = 80; P.kf = 130; P.hb = 50; P.kb = 120; P.sh = 60; P.el = 100; break;
    case 'jkick': P.hf = 90; P.kf = 5; P.hb = 30; P.kb = 110; P.lean = -10; break;
    case 'jab': P.sh = ph === 1 ? 92 : 70; P.el = ph === 1 ? 0 : 50; P.lean = ph === 1 ? 12 : 8; break;
    case 'jab2': P.sb = ph === 1 ? 92 : 40; P.eb = ph === 1 ? 0 : 90; P.sh = 30; P.el = 100; P.lean = ph === 1 ? 14 : 6; break;
    case 'strong': P.sb = ph === 1 ? 92 : 20; P.eb = ph === 1 ? 0 : 120; P.lean = ph === 1 ? 24 : 0; P.sh = 20; P.el = 110; break;
    case 'fin': P.hf = ph === 1 ? 118 : 60; P.kf = ph === 1 ? 0 : 90; P.lean = ph === 1 ? -26 : -6; P.hb = -20; break;
    case 'tatsu': P.hf = 90; P.kf = 0; P.hb = 25; P.kb = 100; P.sh = 80; P.el = 10; P.sb = -60; P.eb = 10; P.lean = -10;
      P.flip = Math.floor(gt / 4) % 2 ? -1 : 1; break;
    case 'throw': P.sh = 70; P.el = 30; P.sb = 65; P.eb = 35; P.lean = 14; break;
    case 'throwing': P.sh = 160; P.el = 20; P.sb = 160; P.eb = 20; P.lean = -10; break;
    case 'kick': P.hf = ph === 1 ? 100 : 50; P.kf = ph === 1 ? 0 : 80; P.lean = -18; P.hb = -10; break;
    case 'sweep': P.hip = 20; P.hb = 10; P.kb = 115; P.hf = ph === 1 ? 88 : 50; P.kf = ph === 1 ? 0 : 60; P.lean = 30; break;
    case 'fb': if (t < v.st) { P.sh = -30; P.el = 70; P.sb = -30; P.eb = 70; P.lean = -6; P.glow = 1; }
      else { P.sh = 88; P.el = 0; P.sb = 84; P.eb = 4; P.lean = 12; } P.hf = 40; P.kf = 30; P.hb = -35; break;
    case 'dp': P.sh = ph === 0 ? 50 : 172; P.el = ph === 0 ? 90 : 0; P.hf = 60; P.kf = 95; P.hb = -5; P.kb = 10; P.lean = ph === 0 ? 14 : -8; P.glow = ph === 1; break;
    case 'tele': P.hip = 30; P.lean = 10; P.sh = 10; P.el = 20; P.sb = 10; P.eb = 20; P.hf = 5; P.hb = -5; break;
    case 'super': P.lean = 26; P.sh = 120; P.el = 20; P.sb = -60; P.eb = 30; P.hf = 50; P.kf = 50; P.hb = -40; break;
    case 'hit': P.lean = -24; P.sh = -20; P.sb = -30; P.el = 40; P.eb = 30; break;
    case 'block': P.sh = 40; P.el = 150; P.sb = 45; P.eb = 150; P.lean = -6; break;
    case 'fall': P.rot = -60; P.sh = 140; P.sb = 120; break;
    case 'down': P.rot = -90; P.sh = 160; P.sb = 150; P.hf = 10; P.hb = -10; break;
    case 'thrown': P.rot = (gt * 30) % 360; break;
    case 'win': case 'shunEnd': P.sh = 8; P.el = 10; P.sb = 6; P.eb = 10; P.hf = 8; P.hb = -8; P.kf = 0; P.kb = 0; P.lean = 0; P.flip = -1; break;
  }
  return P;
}
function drawAkuma(p, x, y, gt, alpha = 1) {
  const P = akPose(p, gt);
  drawDoll(P, AC);
  let al = alpha;
  if (p.anim === 'tele') {
    al *= 0.3 + 0.3 * Math.sin(gt);
    for (let i = 1; i < 4; i++) { ctx.save(); ctx.globalAlpha = 0.12; blitDoll(p, P, x - p.face * i * 30, y, 0.15, AS); ctx.restore(); }
  }
  // dark aura
  ctx.save(); ctx.globalAlpha = 0.25 + 0.1 * Math.sin(gt / 5);
  const g = ctx.createRadialGradient(x, y - 110, 20, x, y - 110, 140); g.addColorStop(0, 'rgba(160,0,40,0.8)'); g.addColorStop(1, 'rgba(60,0,60,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 150, y - 260, 300, 270); ctx.restore();
  blitDoll(p, P, x, y, al, AS);
  if (p.anim === 'shunEnd' || p.anim === 'win') {
    ctx.save(); ctx.globalAlpha = p.anim === 'win' ? 1 : Math.min(1, p.t / 20);
    outlineText('天', x, y - 140, 64, '#e0101a', 'center', '#000', 6);
    ctx.restore();
  }
}
function drawAkFireball(x, y, dir, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  for (let i = 4; i >= 1; i--) { ctx.globalAlpha = 0.18; ctx.fillStyle = '#b01060'; ctx.beginPath(); ctx.arc(-i * 14, Math.sin(t / 2 + i) * 4, 22 - i * 3, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  const g = ctx.createRadialGradient(6, 0, 2, 0, 0, 30);
  g.addColorStop(0, '#fff'); g.addColorStop(0.3, '#ff8aa0'); g.addColorStop(0.7, '#d0103a'); g.addColorStop(1, 'rgba(90,0,90,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 34 + Math.sin(t) * 3, 24, 0, 0, 7); ctx.fill();
  ctx.restore();
}

// --- Chicken: the attached sprite sheet
const CHS = 1.4;   // drawn big: Wing Night is easy to see and easy to hit
function drawChicken(p, x, y, gt, alpha = 1) {
  const t = p.t, v = p.mv, a = p.anim;
  const ph = v ? (t < v.st ? 0 : t < v.st + v.ac ? 1 : 2) : 0;
  let f = 'ch_idle_side', rot = 0, dx = 0, dy = 0, sx = 1, sy = 1;
  switch (a) {
    case 'idle': dy = -Math.abs(Math.sin(gt / 6)) * 3; break;
    case 'walk': case 'walkb': f = Math.floor(gt / 5) % 2 ? 'ch_walk_side' : 'ch_idle_side'; dy = -Math.abs(Math.sin(gt / 3)) * 5; break;
    case 'crouch': case 'rise': case 'cblock': f = 'ch_sit_side'; break;
    case 'block': f = 'ch_sit_front'; break;
    case 'jump': f = 'ch_walk_front'; sy = 1 + Math.sin(gt) * 0.06; break;
    case 'jkick': rot = 40; break;
    case 'jab': rot = ph === 1 ? 28 : -6; dx = ph === 1 ? 16 : 0; break;
    case 'jab2': rot = ph === 1 ? 36 : 0; dx = ph === 1 ? 22 : 4; dy = -6; break;
    case 'strong': f = 'ch_walk_front'; dx = ph === 1 ? 18 : 0; sx = ph === 1 ? 1.15 : 1; break;
    case 'fin': f = 'ch_walk_front'; dx = ph === 1 ? 26 : -4; sx = ph === 1 ? 1.25 : 0.95; sy = ph === 1 ? 1.1 : 0.9; break;
    case 'tatsu': f = 'ch_walk_front'; rot = gt * 35; dy = -20; break;
    case 'throw': rot = 12; dx = 14; break;
    case 'throwing': f = 'ch_walk_front'; dy = -24 - Math.abs(Math.sin(gt / 3)) * 10; break;
    case 'kick': case 'sweep': f = 'ch_sit_side'; dx = ph === 1 ? 10 : 0; break;
    case 'fb': rot = t < v.st ? -18 : 14; break;
    case 'dp': f = Math.floor(gt / 3) % 2 ? 'ch_walk_front' : 'ch_idle_front'; break;
    case 'super': f = Math.floor(gt / 2) % 2 ? 'ch_walk_side' : 'ch_idle_side'; rot = 20; break;
    case 'hit': f = 'ch_idle_front'; sx = 1.12; sy = 0.88; break;
    case 'fall': f = 'ch_idle_side'; rot = -60; break;
    case 'down': f = 'ch_idle_side'; rot = -90; dy = -10; break;
    case 'thrown': rot = gt * 30; break;
    case 'win': f = 'ch_walk_front'; dy = -Math.abs(Math.sin(gt / 5)) * 18; break;
  }
  const fl = p.face < 0;
  ctx.imageSmoothingEnabled = false;
  if (a === 'super') for (let i = 1; i <= 3; i++) spr(f, x - p.face * i * 26, y + dy, CHS, fl, rot * DEG * p.face, alpha * 0.25 / i, sx, sy);
  spr(f, x + dx * p.face, y + dy, CHS, f.endsWith('side') ? fl : false, rot * DEG * p.face, alpha, sx, sy);
  ctx.imageSmoothingEnabled = true;
}

// --- Sharks logo: the bar's own sign, come to life
function drawSharks(p, x, y, gt, alpha = 1) {
  const t = p.t, v = p.mv, a = p.anim;
  const ph = v ? (t < v.st ? 0 : t < v.st + v.ac ? 1 : 2) : 0;
  let rot = Math.sin(gt / 14) * 0.05, dx = 0, dy = -86 - Math.sin(gt / 10) * 6, s = 0.66, sx = 1, ghost = 0;
  switch (a) {
    case 'jab': dx = ph === 1 ? 30 : -6; rot = p.face * (ph === 1 ? 0.18 : -0.05); break;
    case 'jab2': dx = ph === 1 ? 36 : -4; rot = p.face * (ph === 1 ? -0.15 : 0.05); break;
    case 'strong': dx = ph === 1 ? 40 : -10; s = ph === 1 ? 0.74 : 0.66; break;
    case 'fin': dx = ph === 1 ? 50 : -14; s = ph === 1 ? 0.8 : 0.64; rot = p.face * (ph === 1 ? 0.3 : -0.2); break;
    case 'tatsu': rot = p.face * gt * 0.5; dy -= 10; break;
    case 'throw': dx = 24; break;
    case 'throwing': rot = gt * 0.4; dy -= 20; break;
    case 'kick': case 'sweep': rot = ph === 1 ? p.face * (t - v.st) / v.ac * Math.PI * 2 : 0; dy = a === 'sweep' ? -60 : dy; break;
    case 'fb': rot = p.face * (t < v.st ? -0.2 : 0.15); break;
    case 'dp': rot = -p.face * 0.4; s = 0.72; break;
    case 'super': rot = p.face * gt * 0.4; ghost = 1; break;
    case 'crouch': case 'cblock': dy = -64; sx = 1.1; break;
    case 'hit': rot = -p.face * 0.25; dx = -8; break;
    case 'block': rot = -p.face * 0.1; s = 0.62; break;
    case 'fall': rot = -p.face * 1.0; break;
    case 'down': rot = -p.face * Math.PI / 2; dy = -60; break;
    case 'thrown': rot = gt * 0.5; break;
    case 'win': rot = Math.sin(gt / 6) * 0.25; dy -= Math.abs(Math.sin(gt / 6)) * 14; break;
    case 'jump': case 'jkick': rot = p.face * (a === 'jkick' ? 0.5 : 0.1); break;
  }
  if (ghost) for (let i = 1; i <= 3; i++) spr('sh_logo', x - p.face * i * 30, y + dy, s, false, rot - i * 0.3, alpha * 0.2);
  spr('sh_logo', x + dx * p.face, y + dy, s, false, rot, alpha, sx, 1);
}

// --- Boneshaker: the bonus-stage can
function drawCan(p, x, y, gt) {
  const dmg = 1 - p.hp / p.def.hp;
  const shake = p.st === 'hit' ? Math.sin(gt * 2.3) * 6 : 0;
  const sy = 1 - dmg * 0.42, sx = 1 + dmg * 0.2;
  const tilt = (dmg > 0.5 ? (dmg - 0.5) * 0.4 : 0) * (p.dents && p.dents.length % 2 ? 1 : -1);
  spr('bs_can', x + shake, y, 1, false, tilt, 1, sx, sy);
  // dents and cracks
  const f = ATLAS.bs_can, h = f[3] * sy, w = f[2] * sx;
  ctx.save(); ctx.translate(x + shake, y); ctx.rotate(tilt);
  for (const d of (p.dents || [])) {
    ctx.fillStyle = 'rgba(20,8,0,0.55)';
    ctx.beginPath(); ctx.ellipse(d[0] * w, -d[1] * h, 10 + d[2] * 8, 6 + d[2] * 5, d[2] * 3, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,170,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(d[0] * w - 2, -d[1] * h - 2, 9 + d[2] * 6, 4 + d[2] * 4, d[2] * 3, Math.PI, Math.PI * 1.8); ctx.stroke();
  }
  ctx.restore();
}

const DRAW = { lightweight: drawLW, zangief: drawZangief, akuma: drawAkuma, chicken: drawChicken, sharks: drawSharks, boneshaker: drawCan };

function drawProj(q, camX, gt) {
  const x = q.x - camX, y = FLOOR - q.y - q.h / 2;
  const dir = Math.sign(q.vx);
  switch (q.def.spr) {
    case 'plate':
      spr('lw_plate', x, y, 1.15, false, q.t * 0.35 * dir, 1, Math.cos(q.t * 0.3) * 0.5 + 0.8, 1);
      ctx.globalAlpha = 0.3; for (let i = 1; i < 4; i++) spr('lw_plate', x - dir * i * 16, y, 1.1, false, (q.t - i) * 0.35 * dir, 0.6 / i); ctx.globalAlpha = 1;
      break;
    case 'egg':
      ctx.save(); ctx.translate(x, y); ctx.rotate(q.t * 0.25 * dir);
      ctx.fillStyle = '#fff7e6'; ctx.strokeStyle = '#2a1a0a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 0, 12, 16, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.ellipse(4, 5, 4, 6, 0, 0, 7); ctx.fill();
      ctx.restore(); break;
    case 'wave': {
      ctx.save(); ctx.translate(x, FLOOR);
      ctx.scale(dir, 1);
      const g = ctx.createLinearGradient(0, -70, 0, 0); g.addColorStop(0, '#e6dc8a'); g.addColorStop(0.5, '#9a8a2a'); g.addColorStop(1, '#4a3a10');
      ctx.fillStyle = g; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-50, 0);
      ctx.quadraticCurveTo(-30, -40 - Math.sin(gt / 3) * 6, 10, -62); ctx.quadraticCurveTo(40, -66, 36, -40);
      ctx.quadraticCurveTo(20, -46, 22, -26); ctx.quadraticCurveTo(30, -8, 50, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1d2a4a'; ctx.beginPath(); ctx.moveTo(-14, -40); ctx.lineTo(2, -78); ctx.lineTo(12, -44); ctx.fill(); // fin
      ctx.restore();
      if (gt % 3 === 0) parts.push({ k: 'foam', x: q.x + R(-30, 10) * dir, y: FLOOR - R(0, 40), vx: -dir * R(0, 2), vy: R(-3, -1), life: 18, max: 18, c: '#e8e2a8', r: R(3, 6) });
      break;
    }
    case 'akfb':
      drawAkFireball(x, y, dir, q.t);
      break;
  }
}

// ============================================================ stage
let granite = null, stagePat = null;
function makeGranite() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#4a3c3a'; g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 2600; i++) {
    const v = Math.random();
    g.fillStyle = v < 0.4 ? '#2a201f' : v < 0.7 ? '#6d5a55' : v < 0.9 ? '#8a7470' : '#c9b8a8';
    g.fillRect(Math.random() * 256, Math.random() * 64, R(1, 2.5), R(1, 2));
  }
  granite = ctx.createPattern(c, 'repeat');
}
function drawStage(camX, gt, dim = 0) {
  const bg = IMG.stage;
  if (bg && bg.complete) {
    const sc = 1.0, bw = bg.width * sc, bh = bg.height * sc;
    const par = (bw - W) / (WORLD - W);
    ctx.drawImage(bg, -camX * par, -70, bw, bh);
  } else { ctx.fillStyle = '#2b1c18'; ctx.fillRect(0, 0, W, H); }
  // warm bar haze, darker at the bottom
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(10,5,20,0.15)'); g.addColorStop(0.6, 'rgba(20,8,4,0.15)'); g.addColorStop(1, 'rgba(0,0,0,0.65)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Beermas lights strung across the bar
  for (let row = 0; row < 1; row++) {
    ctx.strokeStyle = '#123'; ctx.lineWidth = 2; ctx.beginPath();
    const off = -camX * 0.7;
    for (let x = -40; x <= W + 40; x += 8) { const wx = x - (off % 160); ctx.lineTo(wx, 24 + Math.abs(Math.sin((x - off) / 160 * Math.PI)) * 34); }
    ctx.stroke();
    const cols = ['#ff3040', '#40ff70', '#ffd030', '#40a0ff', '#ff70ff'];
    for (let i = -2; i < 40; i++) {
      const wx = i * 32 + (off % 160);
      const y = 24 + Math.abs(Math.sin((wx - off) / 160 * Math.PI)) * 34 + 6;
      const on = (Math.floor(gt / 20) + i) % 3 !== 0;
      ctx.fillStyle = cols[(i + 50) % 5];
      ctx.globalAlpha = on ? 1 : 0.35;
      ctx.beginPath(); ctx.ellipse(wx, y, 4, 6, 0, 0, 7); ctx.fill();
      if (on) { ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(wx, y, 12, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
  }
  // the table they fight on
  if (!granite) makeGranite();
  const tx = -camX - 200, tw = WORLD + 400;
  ctx.save();
  ctx.fillStyle = granite;
  ctx.translate(-camX % 256, 0);
  ctx.beginPath(); ctx.moveTo(tx + camX % 256 - 60, FLOOR + 4); ctx.lineTo(tx + tw, FLOOR + 4); ctx.lineTo(tx + tw, FLOOR - 26); ctx.lineTo(tx - 60, FLOOR - 26); ctx.fill();
  ctx.restore();
  const sh = ctx.createLinearGradient(0, FLOOR - 26, 0, FLOOR + 4);
  sh.addColorStop(0, 'rgba(255,240,220,0.18)'); sh.addColorStop(0.4, 'rgba(255,255,255,0.04)'); sh.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = sh; ctx.fillRect(0, FLOOR - 26, W, 30);
  // reflections of the TVs on the polished top
  ctx.globalAlpha = 0.12; ctx.fillStyle = '#9ad'; for (let i = 0; i < 4; i++) ctx.fillRect(((i * 330 - camX * 0.9) % (W + 300) + W + 300) % (W + 300) - 150, FLOOR - 22, 120, 6);
  ctx.globalAlpha = 1;
  // bevelled black edge
  ctx.fillStyle = '#0d0a0a'; ctx.fillRect(0, FLOOR + 4, W, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(0, FLOOR + 5, W, 2);
  // below the table: the chairs and the dark
  const fg = ctx.createLinearGradient(0, FLOOR + 20, 0, H);
  fg.addColorStop(0, '#1a0e0a'); fg.addColorStop(1, '#070303');
  ctx.fillStyle = fg; ctx.fillRect(0, FLOOR + 20, W, H - FLOOR - 20);
  for (let i = -1; i < 8; i++) {
    const x = ((i * 220 - camX * 1.25) % 1540 + 1540) % 1540 - 200;
    ctx.fillStyle = '#4a1d10';
    ctx.fillRect(x, FLOOR + 30, 14, 60); ctx.fillRect(x + 80, FLOOR + 30, 14, 60);
    ctx.fillStyle = '#5e2614'; ctx.fillRect(x - 6, FLOOR + 28, 106, 12);
    for (let s = 0; s < 4; s++) { ctx.fillStyle = '#3d170c'; ctx.fillRect(x + 18 + s * 16, FLOOR + 40, 9, 50); }
  }
  // pint glasses on the table ends
  for (const wx of [70, WORLD - 70]) {
    const x = wx - camX; if (x < -40 || x > W + 40) continue;
    ctx.fillStyle = 'rgba(230,170,40,0.85)'; ctx.fillRect(x - 16, FLOOR - 70, 32, 58);
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(x - 17, FLOOR - 82, 34, 14);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.strokeRect(x - 18, FLOOR - 84, 36, 74);
  }
  if (dim) { ctx.fillStyle = `rgba(0,0,0,${dim})`; ctx.fillRect(0, 0, W, H); }
}

// ============================================================ HUD
function drawHUD(m, gt) {
  const [a, b] = m.p;
  const bar = (p, x, w, rtl) => {
    ctx.fillStyle = '#000'; ctx.fillRect(x - 3, 28, w + 6, 28);
    ctx.fillStyle = '#b00010'; ctx.fillRect(x, 31, w, 22);
    const f = clamp(p.hp / p.def.hp, 0, 1), d = clamp(p.dhp / p.def.hp, 0, 1);
    ctx.fillStyle = '#fff'; rtl ? ctx.fillRect(x, 31, w * d, 22) : ctx.fillRect(x + w * (1 - d), 31, w * d, 22);
    const g = ctx.createLinearGradient(0, 31, 0, 53); g.addColorStop(0, '#fff7a0'); g.addColorStop(0.5, '#ffd000'); g.addColorStop(1, '#d08000');
    ctx.fillStyle = f < 0.25 && gt % 20 < 10 ? '#ff6a00' : g;
    rtl ? ctx.fillRect(x, 31, w * f, 22) : ctx.fillRect(x + w * (1 - f), 31, w * f, 22);
    ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 2; ctx.strokeRect(x, 31, w, 22);
  };
  bar(a, 40, 370, false);
  bar(b, 550, 370, true);
  outlineText(a.def.name, 44, 72, 20, '#fff', 'left');
  outlineText(b.def.name, 916, 72, 20, '#fff', 'right');
  for (let i = 0; i < a.wins; i++) drawWinMark(390 - i * 30, 74);
  for (let i = 0; i < b.wins; i++) drawWinMark(570 + i * 30, 74);
  // KO badge + timer
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(480, 42, 44, 20, 0, 0, 7); ctx.fill();
  outlineText('K.O.', 480, 42, 26, m.p.some(p => p.hp < p.def.hp * 0.25) && gt % 30 < 15 ? '#ff2020' : '#ffcc00');
  const secs = Math.ceil(m.timer / TICK);
  sfText(String(Math.max(0, secs)).padStart(2, '0'), 480, 92, 50, '#ffffff', secs <= 10 ? '#ff3030' : '#ffd000');
  outlineText(`1P ${String(G.score).padStart(7, '0')}`, 44, 14, 16, '#7ef', 'left');
  if (G.diff) outlineText(DIFF[G.diff].name + (G.diff === 'hard' ? ' ×2' : ''), 190, 14, 14, G.diff === 'hard' ? '#ff6060' : '#80ff80', 'left');
  if (m.bonus) outlineText('BONUS STAGE', 916, 14, 16, '#ffd000', 'right');
  // super meter
  const p = a, f = p.meter / METER_MAX;
  ctx.fillStyle = '#000'; ctx.fillRect(38, H - 34, 224, 20);
  ctx.fillStyle = '#123'; ctx.fillRect(40, H - 32, 220, 16);
  ctx.fillStyle = f >= 1 ? `hsl(${(gt * 8) % 360},100%,60%)` : '#2ad0ff'; ctx.fillRect(40, H - 32, 220 * f, 16);
  outlineText(f >= 1 ? 'SUPER READY!' : 'SUPER', 150, H - 24, 14, '#fff');
  if (!m.bonus) {
    const q = b, g2 = q.meter / METER_MAX;
    if (q.def.moves.super) { ctx.fillStyle = '#000'; ctx.fillRect(W - 262, H - 34, 224, 20); ctx.fillStyle = '#123'; ctx.fillRect(W - 260, H - 32, 220, 16);
      ctx.fillStyle = g2 >= 1 ? '#ff3060' : '#ff9030'; ctx.fillRect(W - 40 - 220 * g2, H - 32, 220 * g2, 16); }
  }
}
function drawWinMark(x, y) {
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd000'; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 9; const t = i / 10 * Math.PI * 2 - Math.PI / 2; ctx.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); }
  ctx.fill();
}

// ============================================================ story
const LADDER = [
  { id: 'zangief', place: 'THE POOL TABLE CORNER',
    intro: ['Last place in the Fellowship fantasy league.', 'Desperate for one win.'],
    quote: '"Light beer?! In my country we LIFT the keg, then we DRINK the keg!"',
    win: '"Ain\'t nothin\' but a peanut. LIGHT WEIGHT, BABY!"' },
  { id: 'chicken', place: 'THE KITCHEN PASS',
    intro: ['Wing Night special: PINEAPPLE CURRY.', 'One wing got away. And got big.'],
    quote: '"BAWK. BAWK BAWK. BA-GAWK."',
    win: '"Should have stayed in the fryer. Wings go great with a light lager."' },
  { id: 'sharks', place: 'BENEATH THE NEON SIGN',
    intro: ['The draught lines gurgle.', 'Nobody has cleaned them since 1967.'],
    quote: '"Drink from my taps, small one. You will not make it to work Monday."',
    win: '"Respect the house. Now somebody clean those lines."' },
  { id: 'boneshaker', place: 'THE LOADING DOCK', bonus: true,
    intro: ['An Amsterdam Boneshaker. 7.1%. Unfiltered.', 'One of the fourteen. Smug about it.'],
    quote: 'BREAK THE CAN BEFORE TIME RUNS OUT!',
    win: '"Strong beer. Weak can."' },
  { id: 'akuma', place: 'LAST CALL',
    intro: ['As the Beermas bell tolls, the lights go out.', 'The Master of the Fist drinks alone.'],
    quote: '"Your four percent is an insult to the Raging Demon."',
    win: '"Light weight... heavy hands. Happy Beermas."' },
];
const ENDING_TEXT = [
  'His tap handle hangs above the bar forever,',
  'right next to the swordfish.',
  'It is not connected to anything.',
  'That is the point.',
  '',
  'LIGHT WEIGHT, BABY!',
];

// The opening cinematic: arcade-style scenes with typed narration. Edit freely: lines wrap at draw time.
// A scene: { k: what to draw, text: narration typed in the box, hit: impact frame on entry }
const INTRO = [
  { k: 'pub',    text: 'SHARKS CLUB & GRILL. THE FOURTH BEERMAS. Somewhere a Leafs game is going badly.' },
  { k: 'crowd',  text: 'Every year the FELLOWSHIP OF THE WINGS gathers to crown the BEST BEER IN SHARKS PUB HISTORY.' },
  { k: 'lineup', text: 'Fourteen champions answer the call. Triple IPAs. Barrel-aged monsters. Cans too cool to read.' },
  { k: 'taps',   text: 'And behind the bar, the darkest threat of all: draught lines nobody has cleaned since the Leafs last won the Cup.' },
  { k: 'hero',   text: 'Only one light lager dares to step into the ring. Four percent. Zero fear.', hit: true },
  { k: 'logo',   text: '' },
];
const INTRO_CPS = 0.9, INTRO_HOLD = 110;   // characters typed per frame; frames a finished line stays up

function drawPortrait(id, x, y, s, gt, face = 1) {
  const fake = { id, def: DEFS[id], face, t: 0, anim: 'idle', mv: null, vy: 0, hp: DEFS[id].hp, st: 'idle', dents: [] };
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  DRAW[id](fake, 0, 0, gt);
  ctx.restore();
}

// ============================================================ game state & scenes
const DEBUG = /debug/.test(location.search);
const G = { scene: 'boot', t: 0, gt: 0, stage: 0, score: 0, match: null, banner: null, cont: 0, paused: false, scroll: 0 };
function go(scene) { G.scene = scene; G.t = 0; }
// ============================================================ story script
// A page: { who: fighter id or null (narration), bg: 'black'|'bar'|'dark'|'cooler'|'snow'|'gold', lines: [...] }
const N_ = (bg, ...lines) => ({ who: null, bg, lines });
const T_ = (who, bg, ...lines) => ({ who, bg, lines });
const STORY = {
  intro: [   // plays after the opening cinematic
    N_('cooler', 'Meanwhile, at the back of the walk-in cooler,', 'behind the lemons, under a flickering bulb...', 'one 473 mL can has been training since Beermas III.'),
    N_('cooler', 'Curls with bottle caps. Squats with lime wedges.', 'He will not go near the draught lines.', 'He saw what they did to the Fellowship last year.'),
    T_('lightweight', 'cooler', 'Fourteen strong beers. Fourteen cool beers.', 'Everybody wants the crown, but don\'t nobody wanna lift no heavy weight.', '...Good thing it\'s all LIGHT WEIGHT, baby.'),
  ],
  pre: [
    [ // Zangief
      N_('bar', '8:00 PM. THE POOL TABLE CORNER.', 'The Leafs are up 3-1 on the big screen.', 'Nobody at the pool table believes it will last.'),
      T_('zangief', 'bar', 'You! Little green can!', 'Zangief is in LAST place in the Fellowship fantasy league.', 'Zangief needs a WIN tonight.'),
      T_('lightweight', 'bar', 'Bench your goalie, big man.', 'This one\'s mine.'),
      T_('zangief', 'bar', 'HA! In my country we do not drink the keg.', 'We LIFT the keg. Then we drink the keg.', 'Come! Show Zangief your muscles!'),
    ],
    [ // Chicken
      N_('bar', '9:00 PM. THE KITCHEN PASS.', 'Wing Night. The Fellowship ordered the special:', 'PINEAPPLE CURRY. Four hundred wings went into the fryer.'),
      N_('dark', 'Three hundred and ninety-nine came out.', 'The last one has been hiding behind the hot sauce,', 'eating its own curry glaze. It got BIG.'),
      T_('chicken', 'dark', 'BAWK. BA-GAWK. BAWK BAWK.', '(Pineapple does NOT go on a wing. Somebody has to pay.)'),
      T_('lightweight', 'dark', 'Little buddy, you got huge.', 'I\'ve got nothing against you. Except that sauce.'),
    ],
    [ // Sharks
      N_('dark', '10:30 PM. BENEATH THE NEON SIGN.', 'The sign above the door starts to flicker.', 'Behind the bar, the draught lines begin to gurgle.'),
      N_('dark', 'The Fellowship knows that sound.', 'Those taps have not been cleaned since the Leafs last won the Cup.', 'Three members called in sick after Beermas III.'),
      T_('sharks', 'dark', 'Many beers have wanted my taps, small one.', 'They all came out cloudy.', 'Drink from my lines and you will NOT make it to work Monday.'),
      T_('lightweight', 'dark', 'That\'s why I come in a CAN, big fish.', 'Sealed. Clean. Light weight.'),
    ],
    [ // Boneshaker (bonus)
      N_('bar', '11:15 PM. THE LOADING DOCK.', 'A crate of Amsterdam Boneshaker rolls in off the truck.', '7.1%. Unfiltered. Very proud of that.'),
      N_('bar', 'One of the fourteen. The cool kids of the cooler.', 'Their can has a skeleton riding a bicycle.', 'They think that is a personality.'),
      T_('boneshaker', 'bar', '...'),
      T_('lightweight', 'bar', 'It\'s a can.', 'I\'m gonna punch the can.'),
    ],
    [ // Akuma
      { ...N_('black', '11:59 PM. LAST CALL.'), music: 'stop' },
      N_('dark', 'The lights cut out. The TVs show only static.', 'Somewhere, a single bell tolls for Beermas.'),
      N_('dark', 'A man in a dark gi sits at the end of the bar.', 'He ordered a draught. He has finished it.', 'He feels nothing. He is the only one who ever has.'),
      T_('akuma', 'dark', 'Light beer.', 'You are the weakest thing on this menu.'),
      T_('akuma', 'dark', 'I have come to drink the crown alone.', 'Show me... the Raging Lager.'),
      T_('lightweight', 'dark', 'Ain\'t nothin\' to it but to do it.', 'LIGHT WEIGHT!'),
    ],
  ],
  post: [
    [ // after Zangief
      N_('bar', 'Zangief hits the felt so hard', 'the jukebox skips to Mariah Carey.', 'On the big screen, the Leafs blow the 3-1 lead.'),
      T_('zangief', 'bar', 'HAHAHA! You are strong for a diet drink!', 'Zangief drafts you first overall next season!'),
      T_('lightweight', 'bar', 'Appreciate you, big man.', 'But I don\'t play for the Leafs. I finish what I start.'),
    ],
    [ // after Chicken
      N_('bar', 'The wing retreats to the kitchen in a cloud', 'of feathers and pineapple curry.', 'A cook swears she saw it put on its own apron.'),
      T_('chicken', 'bar', 'bawk...', '(This is not over. There is always next Wing Night.)'),
      T_('lightweight', 'bar', 'Should\'ve stayed in the fryer, little buddy.'),
    ],
    [ // after Sharks
      N_('dark', 'The sign drifts back to its hook above the door.', 'Somebody finally runs line cleaner through the taps.', 'It comes out green. Then brown. Then it screams.'),
      T_('sharks', 'dark', 'You may pour, small one.', 'But one more test waits for you at Last Call.', 'And whatever you do... do NOT order a pint.'),
      T_('lightweight', 'dark', 'Never do.'),
    ],
    [ // after Boneshaker
      N_('bar', 'The Boneshaker foams out its last breath across the dock.', 'The bartender hoses it down without comment.', 'She has seen worse on a Wing Night.'),
      T_('lightweight', 'bar', 'Strong beer. Weak can.'),
      { ...N_('black', 'Then the lights go out.'), music: 'stop' },
    ],
    [ // after Akuma
      N_('dark', 'The bar lights snap back on.', 'The stool at the end of the bar is empty.'),
      N_('dark', 'On it sits one coaster,', 'burned through with a single character: 天', 'Nobody touches it. Nobody ever will.'),
    ],
  ],
  ending: [
    N_('gold', 'MIDNIGHT. BEERMAS DAY.', 'The Fellowship of the Wings raises their cans. Not pints. CANS.', 'Wings forgiven. Taps quarantined. Zangief is crying a little.'),
    N_('gold', 'For the first time in four Beermases,', 'fourteen strong, cool beers bow to a LIGHT BEER.', 'MASCOT LIGHT LAGER. 473 mL. 4% ALC./VOL.'),
    T_('lightweight', 'gold', 'BEST BEER IN SHARKS PUB HISTORY.', 'Yeah buddy!'),
    T_('zangief', 'bar', 'Zangief finally wins a week in the fantasy league.', 'The Leafs do not win anything.'),
    T_('chicken', 'bar', 'Pineapple curry is taken off the menu.', 'The Wing considers this a personal victory.'),
    T_('sharks', 'bar', 'The Sharks taps get cleaned for the first time since 1967.', 'Monday attendance at work rises 300%.'),
    T_('boneshaker', 'bar', 'The Boneshaker is recycled.', 'It is happier now.'),
    T_('akuma', 'dark', 'Every Beermas Eve, a man in a dark gi', 'orders a single light lager at the end of the bar.', 'He never drinks it. He just... respects it.'),
    T_('lightweight', 'gold', 'See you at Beermas V.', 'Stay light. Stay canned.', 'LIGHT WEIGHT, BABY!'),
  ],
};
for (const p of [...STORY.intro, ...STORY.ending, ...STORY.pre.flat(), ...STORY.post.flat()]) if (p.who) p.lines = p.lines.map(l => l);

// ============================================================ story player
function story(pages, then) {
  G.story = { pages, i: 0, then };
  go('story');
  storyEnter();
}
function storyEnter() {
  const pg = G.story.pages[G.story.i];
  if (pg.music === 'stop') songStop(); else if (!AU.song) songStart('title');
  if (pg.who && pg.who !== 'boneshaker') say(pg.lines.join(' ').replace(/[()"]/g, ''), pg.who);
  else { voStop(); if (window.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) { /* none */ } }
}
function preFight() { story(STORY.pre[G.stage], () => go('vs')); }
const STORY_CPS = 3.5;   // characters revealed per frame
const storyChars = pg => pg.lines.reduce((n, l) => n + l.length, 0);
function updateStory(ui, tap) {
  const S = G.story, pg = S.pages[S.i];
  const shown = G.t * STORY_CPS, total = storyChars(pg);
  const P = ui.pos;
  if (ui.pause || (P && P[0] > W - 160 && P[1] < 60)) { sfx('select'); S.then(); return; }   // SKIP
  if (tap && G.t > 4) {
    if (shown < total) { G.t = Math.ceil(total / STORY_CPS) + 1; return; }
    sfx('select');
    S.i++;
    if (S.i >= S.pages.length) S.then();
    else { G.t = 0; storyEnter(); }
  }
}
const PORTRAIT = { lightweight: [220, 500, 1.6], zangief: [760, 510, 1.45], chicken: [760, 470, 1.6], sharks: [760, 400, 1.6],
  boneshaker: [760, 500, 1.35], akuma: [760, 510, 1.55] };
function drawStory(gt) {
  const S = G.story, pg = S.pages[S.i];
  switch (pg.bg) {
    case 'black': ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); break;
    case 'snow':
      ctx.fillStyle = '#06081a'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 90; i++) { const x = (i * 97 + gt * (0.4 + (i % 5) * 0.15)) % W, y = (i * 53 + gt * (0.8 + (i % 4) * 0.3)) % H; ctx.globalAlpha = 0.4 + (i % 3) * 0.2; ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 3)); }
      ctx.globalAlpha = 1;
      spr('sh_title', W / 2, 390, 0.32);
      break;
    case 'cooler':
      drawStage(500, gt, 0.55);
      ctx.fillStyle = 'rgba(40,120,200,0.35)'; ctx.fillRect(0, 0, W, H);
      if (gt % 90 < 6) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, H); }   // flickering bulb
      break;
    case 'dark':
      drawStage(300 + Math.sin(gt / 90) * 60, gt, 0.78);
      { const g = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 600); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(90,0,10,0.6)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      break;
    case 'gold':
      drawStage(300, gt, 0.45);
      ctx.fillStyle = 'rgba(255,190,40,0.18)'; ctx.fillRect(0, 0, W, H);
      if (gt % 3 === 0) parts.push({ k: 'foam', x: R(0, W), y: -10, vx: R(-1, 1), vy: R(1, 3), life: 200, max: 200, c: ['#ffd000', '#ff3040', '#40ff70', '#fff'][gt % 4], r: R(3, 6) });
      stepParts(); drawParts(0);
      break;
    default: drawStage(200 + Math.sin(gt / 120) * 80, gt, 0.6);
  }
  let shown = G.t * STORY_CPS;
  if (pg.who) {
    const [px, py, ps] = PORTRAIT[pg.who];
    const slide = clamp(G.t / 10, 0, 1), left = pg.who === 'lightweight';
    ctx.save(); ctx.globalAlpha = slide;
    drawPortrait(pg.who, px + (left ? -1 : 1) * (1 - slide) * 80, py, ps, gt, left ? 1 : -1);
    if (pg.who === 'lightweight' && S.pages === STORY.ending && pg.bg === 'gold') {
      ctx.fillStyle = '#ffd000'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; const cy = 150 - Math.abs(Math.sin(gt / 7)) * 10, cx = px;
      ctx.beginPath(); ctx.moveTo(cx - 32, cy); ctx.lineTo(cx - 26, cy - 32); ctx.lineTo(cx - 12, cy - 13); ctx.lineTo(cx, cy - 38); ctx.lineTo(cx + 12, cy - 13); ctx.lineTo(cx + 26, cy - 32); ctx.lineTo(cx + 32, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    // dialogue box
    const bx = left ? 400 : 40, bw = 520;
    ctx.fillStyle = 'rgba(0,0,20,0.86)'; ctx.fillRect(bx, 300, bw, 190);
    ctx.strokeStyle = '#ffd000'; ctx.lineWidth = 3; ctx.strokeRect(bx, 300, bw, 190);
    ctx.fillStyle = '#ffd000'; ctx.fillRect(bx, 280, 220, 30);
    outlineText(DEFS[pg.who].name, bx + 110, 295, 18, '#000', 'center', '#ffd000', 1);
    let y = 336;
    for (const l of pg.lines) {
      const vis = l.slice(0, Math.max(0, Math.floor(shown))); shown -= l.length;
      y = wrapLeft(vis, bx + 20, y, bw - 40, 21, '#fff') + 30;
    }
  } else {
    let y = H / 2 - pg.lines.length * 22;
    pg.lines.forEach((l, i) => {
      const vis = l.slice(0, Math.max(0, Math.floor(shown))); shown -= l.length;
      const big = l === l.toUpperCase() && /[A-Z]/.test(l);
      outlineText(vis, W / 2, y + i * 44, big ? 30 : 23, big ? '#ffd000' : '#fff');
    });
  }
  const done = G.t * STORY_CPS >= storyChars(pg);
  if (done && gt % 50 < 34) outlineText('▶ TAP', W - 60, H - 24, 18, '#fff');
  outlineText('SKIP ▶▶', W - 70, 26, 16, '#aaa');
  outlineText(`${S.i + 1}/${S.pages.length}`, 40, 26, 14, '#777');
}
function wrapLeft(text, x, y, maxW, size, color) {
  ctx.font = `900 ${size}px ${FONT}`;
  const words = text.split(' '); let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { outlineText(line, x, y, size, color, 'left'); line = w; y += size * 1.3; }
    else line = t;
  }
  if (line) outlineText(line, x, y, size, color, 'left');
  return y;
}

function startFight() {
  const L = LADDER[G.stage];
  const D = DIFF[G.diff || 'easy'], lvl = D.lvl[G.stage];
  G.match = SIM.newMatch('lightweight', L.id, { seed: (Date.now() & 0xffff) + G.stage, hurt: D.hurt, winsNeeded: D.wins });
  G.ms = { rounds: [], sick: 0 }; G.lastP1 = null;
  G.lvl = lvl;
  G.banner = null; parts = [];
  G.match.p[1].dents = [];
  go('fight');
  G.songKind = L.id === 'akuma' ? 'akuma' : L.bonus ? 'bonus' : 'theme';
  songStart(G.songKind);
}
function banner(text, frames, color, size = 90, sub) { G.banner = { text, t: frames, max: frames, color, size, sub }; }

function handleEvents(m) {
  for (const e of m.ev) {
    const pl = e.who === 0;
    switch (e.type) {
      case 'hit': {
        const y = FLOOR - e.y;
        burst(e.x, y, e.lvl, e.lvl >= 3 ? '#ffe14a' : '#fff');
        sfx(e.sfx);
        { const att = m.p[1 - e.who];
          if (att.mv && att.mv.fire) { burst(e.x, y, 4, '#ff7a10'); burst(e.x, y - 20, 3, '#ffd040'); flames(e.x, y, 26, 1.6); m.shake = 14; } }
        const vic = m.p[e.who];
        if (vic.id === 'chicken') for (let i = 0; i < 6; i++) parts.push({ k: 'feather', x: vic.x, y: FLOOR - 50, vx: R(-3, 3), vy: R(-6, -2), life: 40, max: 40, c: i % 2 ? '#c47a32' : '#f3e3c8' });
        if (vic.id === 'boneshaker') {
          sfx('clang'); sfx('fizz');
          vic.dents.push([R(-0.35, 0.35), R(0.15, 0.85), Math.random()]);
          for (let i = 0; i < 10; i++) parts.push({ k: 'foam', x: vic.x + R(-20, 20), y: FLOOR - R(60, 200), vx: R(-4, 4), vy: R(-7, -2), life: 34, max: 34, c: '#fff8e0', r: R(4, 9) });
        }
        if (e.who === 1) {
          addScore(e.dmg * 10);
          const S = G.st; S.hits++; S.dealt += e.dmg; S.maxCombo = Math.max(S.maxCombo, e.combo);
          if (e.combo >= 5) unlock('combo5');
          if (e.combo >= 8) unlock('combo8');
          if (e.mv === 'super') { S.superHits++; unlock('super'); }
          if (e.mv === 'throw') { S.presses++; unlock('press'); if (S.presses >= 3) unlock('press3'); }
          if (e.mv === 'sweep' && G.lastP1 === 'clow') unlock('lowkd');
          G.lastP1 = e.mv;
        } else {
          G.st.taken += e.dmg;
          if (e.mv === 'proj' && m.p[1].id === 'sharks') {
            G.ms.sick++; G.st.sick++;
            popText(['SICK DAY!', 'CLOUDY!', 'BAD LINES!', 'CALL IN SICK!'][G.st.sick % 4], m.p[0].x, FLOOR - 250, '#b8ff60', 34);
            if (G.st.sick >= 3) unlock('sick');
          }
        }
        if (e.combo >= 2) popText(`${e.combo} HITS`, e.who === 1 ? 760 + m.camX : 200 + m.camX, 170, '#ffe14a', 34);
        break;
      }
      case 'block':
        burst(e.x, FLOOR - e.y, 2, '#6cf'); sfx('block');
        if (e.who === 0) { G.st.blocks++; if (G.st.blocks >= 10) unlock('block'); }
        break;
      case 'rep': {
        const p = m.p[e.who];
        popText(e.n === 1 ? 'ONE!' : 'TWO!', p.x, FLOOR - 320, '#fff', 46); sfx('grab'); sfx('whoosh'); m.shake = 5;
        break;
      }
      case 'slamfx':
        burst(e.x, FLOOR - 30, 4, '#ffe14a'); burst(e.x, FLOOR - 60, 3, '#ff7030');
        parts.push({ k: 'ring', x: e.x, y: FLOOR - 10, r: 20, vr: 14, life: 16, max: 16, c: '#fff' });
        puff(e.x, FLOOR, 24, 'rgba(220,200,170,0.75)');
        popText('SLAM!', e.x, FLOOR - 170, '#ff5030', 72);
        break;
      case 'clash': burst(e.x, FLOOR - e.y, 2, '#fff'); sfx('hitM'); break;
      case 'splat': puff(e.x, FLOOR - 6, 6, '#fff3c0'); sfx('splat'); break;
      case 'sfx': sfx(e.name); break;
      case 'land': puff(m.p[e.who].x, FLOOR, 4, 'rgba(200,180,160,0.5)'); sfx('land'); break;
      case 'thud': puff(m.p[e.who].x, FLOOR, 10, 'rgba(200,180,160,0.6)'); sfx('thud'); m.shake = 8; break;
      case 'say': say(e.text, m.p[e.who].id); break;
      case 'canshake': break;
      case 'canpop': {
        sfx('pop'); sfx('fizz'); m.shake = 10;
        for (let i = 0; i < 40; i++) parts.push({ k: 'foam', x: e.x + R(-18, 18), y: FLOOR - 250, vx: R(-5, 5), vy: R(-12, -3), life: R(30, 55), max: 55, c: i % 3 ? '#fffbea' : '#ffe08a', r: R(4, 10) });
        say('LIGHT WEIGHT, BABY!', 'lightweight');
        break;
      }
      case 'special':
        popText(e.name, (pl ? 200 : 760) + m.camX, 140, pl ? '#7ef' : '#f88', e.name === 'OVERHEAD PRESS' ? 40 : 26);
        if (pl && e.name === 'PLATE TOSS') { G.st.plates++; if (G.st.plates >= 20) unlock('plates'); }
        break;
      case 'super': {
        sfx('super'); m.shake = 14;
        const p = m.p[e.who];
        parts.push({ k: 'ring', x: p.x, y: FLOOR - p.y - 110, r: 20, vr: 22, life: 18, max: 18, c: '#fff' });
        break;
      }
      case 'round':
        banner(m.bonus ? 'BONUS STAGE' : e.final ? 'FINAL ROUND' : `ROUND ${e.n}`, 66, null, 80);
        say(m.bonus ? 'BONUS STAGE!' : e.final ? 'FINAL ROUND!' : `ROUND ${['ZERO', 'ONE', 'TWO', 'THREE'][e.n] || e.n}!`);
        songStart(G.songKind);
        break;
      case 'fight': banner(m.bonus ? 'BREAK IT!' : 'FIGHT!', 40, null, 110); say(m.bonus ? 'BREAK IT!' : 'FIGHT!'); sfx('hitH'); break;
      case 'ko':
        if (m.bonus) { banner('DESTROYED!', 90, null, 90); say('EXCELLENT!'); sfx('fizz'); sfx('slam'); addScore(20000); }
        else {
          banner('K.O.', 90, '#ff2020', 150); say('K. O.!'); sfx('ko');
          if (m.p[1].hp <= 0) { if (G.lastP1 === 'super') unlock('superko'); if (G.lastP1 === 'dp') unlock('upko'); }
        }
        break;
      case 'timeup': banner(m.bonus ? 'TIME!' : 'TIME OVER', 80, null, 90); say('TIME!'); break;
      case 'roundWin':
        if (m.bonus) break;
        G.ms.rounds.push(e.who);
        if (e.who === 0) {
          addScore(Math.ceil(m.timer / TICK) * 100 + m.p[0].hp * 10); G.st.roundsWon++;
          if (m.p[0].hp > 0 && m.p[0].hp < m.p[0].def.hp * 0.15) unlock('lastsip');
        } else G.st.roundsLost++;
        if (e.perfect) { banner('PERFECT', 90, null, 100); say('PERFECT!'); if (e.who === 0) { addScore(50000); G.st.perfects++; unlock('perfect'); } }
        else banner(e.who === 0 ? 'YOU WIN' : 'YOU LOSE', 90, null, 90);
        if (!e.perfect) say(e.who === 0 ? 'YOU WIN!' : 'YOU LOSE!');
        break;
      case 'matchOver': {
        const foe = m.p[1].id;
        if (e.winner === 0) {
          if (foe === 'chicken') unlock('curry');
          if (foe === 'sharks') { unlock('taps'); if (!G.ms.sick) unlock('stomach'); }
          if (foe === 'boneshaker' && m.p[1].hp <= 0) { unlock('can'); if (m.timer / TICK >= 15) unlock('speedcan'); }
          if (foe === 'akuma') unlock('akuma');
        } else {
          if (G.ms.rounds[0] === 0) unlock('leafs');
          if (G.stage === 0) unlock('draft');
        }
        break;
      }
      case 'shun': sfx('super'); say('SHUN GOKU SATSU', 'akuma'); break;
      case 'shunEnd': sfx('slam'); m.shake = 20; break;
    }
  }
}

// Round 1: Lightweight waits inside his can, it shakes, the tab pops, and he flies out.
function drawCanIntro(m, p, x, y, gt) {
  const POP = SIM.CAN_POP, pt = m.pt;
  if (pt < POP) {
    const a = Math.min(7, pt / 5);
    spr('lw_can', x + Math.sin(pt * 1.9) * a, y + 4, 1, false, Math.sin(pt * 2.3) * a * 0.012);
    if (pt > POP - 18) { ctx.fillStyle = '#fff8e0'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + R(-14, 14), y - ATLAS.lw_can[3] + R(-6, 4), R(3, 6), 0, 7); ctx.fill(); } }
    return;
  }
  const kc = pt - POP;
  // the empty can flies off behind him, spinning
  const cy = y + 4 - (kc * 10 - 0.42 * kc * kc);
  if (cy < H + 300) spr('lw_can', x - p.face * kc * 7, cy, 1, false, -p.face * kc * 0.22);
  const k = clamp(kc / 38, 0, 1);
  if (k < 1) {
    const lift = (1 - k) * 230 + Math.sin(Math.PI * k) * 150;
    ctx.save(); ctx.translate(x, y - lift - 100); ctx.rotate(p.face * (1 - k) * Math.PI * 2); ctx.translate(0, 100);
    drawLW(Object.assign({}, p, { anim: 'jump', vy: k < 0.5 ? 5 : -5 }), 0, 0, gt);
    ctx.restore();
  } else {
    drawLW(Object.assign({}, p, { anim: pt < POP + 70 ? 'win' : 'idle' }), x, y, gt);
    if (pt < POP + 70) outlineText('LIGHT WEIGHT BABY!', x, y - 260, 26, '#ffe14a');
  }
}

const easeOut = k => 1 - (1 - k) * (1 - k) * (1 - k);
const SUPER_COL = [['#ffe14a', '#ff7a00', '#2ad0ff'], ['#ff6080', '#a00020', '#ff3060']];
function drawSuperCut(m, F, k, gt) {
  const p = m.p[F.who], left = p.idx === 0, col = SUPER_COL[p.idx];
  const out = k > 0.8 ? easeOut((k - 0.8) / 0.2) : 0;
  // letterbox
  const bar = 70 * easeOut(Math.min(1, k / 0.12)) * (1 - out);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
  // slanted portrait band slides in, holds, then whips out the other way
  const kin = easeOut(clamp((k - 0.1) / 0.16, 0, 1));
  if (kin > 0 && out < 1) {
    const top = 180, bot = 360, sl = 60;
    const slide = (1 - kin) * (left ? -W : W) + out * (left ? W : -W);
    ctx.save(); ctx.translate(slide, 0);
    ctx.beginPath(); ctx.moveTo(-40 + sl, top); ctx.lineTo(W + 40 + sl, top); ctx.lineTo(W + 40 - sl, bot); ctx.lineTo(-40 - sl, bot); ctx.closePath();
    const bg = ctx.createLinearGradient(0, top, 0, bot);
    bg.addColorStop(0, col[1]); bg.addColorStop(0.5, '#120400'); bg.addColorStop(1, col[1]);
    ctx.fillStyle = bg; ctx.fill();
    ctx.save(); ctx.clip();
    // streaks racing across the band
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 14; i++) {
      const yy = top + ((i * 29) % (bot - top)), xx = ((i * 211 + gt * (left ? 40 : -40)) % (W + 400) + W + 400) % (W + 400) - 200;
      ctx.fillStyle = i % 2 ? col[0] : '#fff'; ctx.fillRect(xx, yy, 140 + (i % 4) * 60, 3);
    }
    ctx.globalAlpha = 1;
    // the fighter, big, chest-up
    const px = left ? 230 : W - 230;
    ctx.save(); ctx.translate(px, 520); ctx.scale(1.65, 1.65);
    DRAW[p.id](Object.assign({}, p, { face: left ? 1 : -1 }), 0, 0, gt);
    ctx.restore();
    ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-40 + sl, top); ctx.lineTo(W + 40 + sl, top); ctx.moveTo(-40 - sl, bot); ctx.lineTo(W + 40 - sl, bot); ctx.stroke();
    ctx.restore();
    // the move name slams in
    const kt = clamp((k - 0.24) / 0.1, 0, 1);
    if (kt > 0 && out < 1) {
      ctx.font = `900 60px ${FONT}`;
      const fit = Math.min(60, 60 * 500 / ctx.measureText(F.name).width);
      const size = fit * (1 + (1 - easeOut(kt)) * 1.4);
      ctx.save(); ctx.globalAlpha = kt * (1 - out);
      const tx = left ? 680 : 280;
      sfText(F.name, tx, 285, size, '#ffffff', col[2]);
      ctx.restore();
    }
  }
  // white flash on activation, and again as the cut-in leaves
  const fl = k < 0.07 ? 1 - k / 0.07 : (k > 0.8 && k < 0.86 ? 0.6 * (1 - (k - 0.8) / 0.06) : 0);
  if (fl > 0) { ctx.fillStyle = `rgba(255,255,255,${fl})`; ctx.fillRect(0, 0, W, H); }
}
function drawFight(m, gt) {
  const shx = m.shake ? R(-m.shake, m.shake) * 0.6 : 0, shy = m.shake ? R(-m.shake, m.shake) * 0.6 : 0;
  ctx.save(); ctx.translate(shx, shy);
  const camX = m.camX;
  const F = m.flash, FK = F ? 1 - F.t / SUPER_CINE : 0;
  // super: push the camera in on whoever threw it, then ease back out as the move starts
  if (F) {
    const p = m.p[F.who], fx = p.x - camX, fy = FLOOR - p.y - 110;
    const zin = easeOut(Math.min(1, FK / 0.2)), zout = FK > 0.82 ? easeOut((FK - 0.82) / 0.18) : 0, z = zin * (1 - zout);
    ctx.translate(fx + (W / 2 - fx) * z * 0.5, fy + (H / 2 - fy) * z * 0.25); ctx.scale(1 + 0.5 * z, 1 + 0.5 * z); ctx.translate(-fx, -fy);
  }
  drawStage(camX, gt, F ? 0.82 : 0);
  if (F) {
    const p = m.p[F.who], col = SUPER_COL[p.idx];
    const x = p.x - camX, y = FLOOR - p.y - 110;
    ctx.save();
    // speed lines bursting out of the fighter
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 36; i++) {
      const ang = i / 36 * Math.PI * 2 + gt * 0.02, r0 = 60 + ((i * 53 + gt * 18) % 120), len = 300 + (i * 37) % 260;
      ctx.strokeStyle = i % 3 ? col[0] : '#fff'; ctx.globalAlpha = 0.25 + (i % 4) * 0.08; ctx.lineWidth = 2 + (i % 3) * 2;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0);
      ctx.lineTo(x + Math.cos(ang) * (r0 + len), y + Math.sin(ang) * (r0 + len)); ctx.stroke();
    }
    ctx.globalAlpha = 0.9;
    const g = ctx.createRadialGradient(x, y, 10, x, y, 280);
    g.addColorStop(0, col[0]); g.addColorStop(0.35, col[1] + 'aa'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 300, y - 300, 600, 600);
    ctx.restore();
  }
  // shadows
  for (const p of m.p) {
    const x = p.x - camX, s = clamp(1 - p.y / 300, 0.4, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x, FLOOR - 8, p.def.w * 0.7 * s, 9 * s, 0, 0, 7); ctx.fill();
  }
  // holding back against an incoming attack: show the guard before it lands
  { const me = m.p[0], foe = m.p[1];
    if (me.id === 'lightweight' && me.blockHold && m.phase === 'fight' && (me.st === 'walk' || me.st === 'idle' || me.st === 'crouch')) {
      const near = Math.abs(foe.x - me.x);
      const threat = (foe.st === 'move' && foe.mv && near < 330) || (foe.st === 'air' && near < 260) ||
        m.proj.some(q => q.owner === 1 && Math.abs(q.x - me.x) < 340);
      if (threat) me.anim = me.crouch ? 'cblock' : 'block';
    } }
  // draw the attacker in front
  const order = m.p[0].st === 'move' ? [m.p[1], m.p[0]] : [m.p[0], m.p[1]];
  const canIntro = m.phase === 'intro' && m.round === 1;
  for (const p of order) {
    const x = p.x - camX, y = FLOOR - p.y - 8;
    if (p.inv > 0 && p.st === 'rise' && gt % 4 < 2) continue;
    if (canIntro && p.idx === 0) { drawCanIntro(m, p, x, y, gt); continue; }
    if (p.st === 'move' && p.mv && p.mv.fire && p.t >= p.mv.st - 1 && p.t < p.mv.st + p.mv.ac + 4) {
      flames(p.x + p.face * 30, FLOOR - p.y - 120, 3, 1.1); flames(p.x + p.face * 40, FLOOR - p.y - 200, 2, 0.9);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5;
      const g = ctx.createRadialGradient(x + p.face * 30, y - 150, 8, x + p.face * 30, y - 150, 120);
      g.addColorStop(0, '#ffd040'); g.addColorStop(1, 'rgba(255,60,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - 120, y - 290, 300, 300); ctx.restore();
    }
    DRAW[p.id](p, x, y, gt);
    if (p.flash > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = p.flash / 10;
      DRAW[p.id](p, x, y, gt); ctx.restore();
    }
  }
  for (const q of m.proj) drawProj(q, camX, gt);
  drawParts(camX);
  ctx.restore();
  if (F) drawSuperCut(m, F, FK, gt);
  if (m.cine) {
    const c = m.cine.t;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    if (c % 12 < 3 && c < 96) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
    for (let i = 0; i < 5; i++) {
      if ((c + i * 7) % 12 < 4) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); const x = 200 + ((c * 37 + i * 140) % 560), y = 140 + ((c * 53 + i * 90) % 260); ctx.moveTo(x - 50, y - 30); ctx.lineTo(x + 50, y + 30); ctx.stroke(); }
    }
    if (c > 30) outlineText('SHUN GOKU SATSU', W / 2, H / 2, 46, '#e0101a', 'center', '#000', 6);
  }
  drawHUD(m, gt);
  if (G.banner) {
    const B = G.banner, k = B.t / B.max;
    const s = B.size * (k > 0.85 ? 1 + (k - 0.85) * 4 : 1);
    ctx.save(); ctx.globalAlpha = Math.min(1, k * 4);
    if (B.color) outlineText(B.text, W / 2, H / 2 - 30, s, B.color, 'center', '#000', s / 8);
    else sfText(B.text, W / 2, H / 2 - 30, s);
    ctx.restore();
  }
}

// ============================================================ run: difficulty, stats, achievements
const DIFF = {
  easy: { name: 'EASY', sub: 'LIGHT LAGER', lvl: [0.5, 0.58, 0.66, 0.7, 0.78], hurt: 0.7, mult: 1, wins: 1, col: '#2a9a3a',
    desc: ['The CPU takes it easy. One round per fight.', 'You take 30% less damage.', 'Good for your first Beermas.'] },
  // HARD: the CPU level is doubled (twice as fast to react, blocks and anti-airs twice as often)
  hard: { name: 'HARD', sub: 'TRIPLE IPA', lvl: [1.9, 2.1, 2.3, 2.4, 2.7], hurt: 1.5, mult: 2, wins: 2, col: '#c41a1a',
    desc: ['The CPU blocks, anti-airs, punishes.', 'You take 50% more damage.', 'DOUBLE SCORE.'] },
};
const addScore = n => { G.score += Math.round(n * DIFF[G.diff || 'easy'].mult); };
const ACH = [
  ['combo5', 'COMBO BREWER', 'Land a 5-hit combo'],
  ['combo8', 'KEG STAND', 'Land an 8-hit combo'],
  ['super', 'LIGHT WEIGHT BABY!', 'Land your super'],
  ['superko', 'SUPER FINISH', 'KO someone with the super'],
  ['press', 'OVERHEAD PRESS', 'Land the overhead press throw'],
  ['press3', 'NEVER SKIP ARM DAY', 'Land 3 overhead presses in one run'],
  ['upko', 'SHORYUKEN!', 'KO someone with the Shoryuken'],
  ['lowkd', 'LOW BLOW', 'Finish the crouch combo with the sweep'],
  ['plates', 'PLATE DAY', 'Throw 20 plates in one run'],
  ['perfect', 'FLAWLESS POUR', 'Win a round without getting hit'],
  ['lastsip', 'LAST SIP', 'Win a round on under 15% health'],
  ['block', 'BLOCK PARTY', 'Block 10 attacks'],
  ['curry', 'PINEAPPLE CURRY', 'Beat Wing Night'],
  ['taps', 'CLEANED THE TAPS', 'Beat Sharks'],
  ['stomach', 'IRON STOMACH', 'Beat Sharks without a Dirty Draught'],
  ['sick', 'CALLED IN SICK MONDAY', 'Swallow 3 Dirty Draughts'],
  ['can', 'CAN CRUSHER', 'Break the Boneshaker'],
  ['speedcan', 'SPEED CRUSH', 'Break it with 15+ seconds left'],
  ['akuma', 'RAGING LAGER', 'Beat Akuma'],
  ['champ', 'BEERMAS IV CHAMPION', 'Finish the game'],
  ['hard', 'TRIPLE IPA', 'Finish the game on HARD'],
  ['onecan', 'ONE CAN, NO REFILLS', 'Finish without a continue'],
  ['leafs', 'CLASSIC LEAFS', 'Lose a match after winning round 1'],
  ['draft', 'FIRST-ROUND EXIT', 'Lose to the very first opponent'],
  ['refill', 'BACK FOR SECONDS', 'Use a continue'],
].map(([id, name, desc]) => ({ id, name, desc }));
function newRun(diff) {
  Object.assign(G, { diff, score: 0, stage: 0, ach: [], toasts: [] });
  G.st = { hits: 0, maxCombo: 0, dealt: 0, taken: 0, presses: 0, plates: 0, superHits: 0, perfects: 0, blocks: 0, sick: 0,
    continues: 0, roundsWon: 0, roundsLost: 0, frames: 0 };
}
function unlock(id) {
  if (!G.ach || G.ach.includes(id)) return;
  G.ach.push(id);
  const a = ACH.find(x => x.id === id);
  G.toasts.push({ a, t: 150 });
  sfx('coin');
}
const HI_KEY = 'sharksfighter.beermas4.hi';
function loadHi() { try { return +localStorage.getItem(HI_KEY) || 0; } catch (e) { return 0; } }
function saveHi(v) { try { localStorage.setItem(HI_KEY, String(v)); } catch (e) { /* private mode: no high score */ } }
function enterSummary(mode) {
  const hi = loadHi();
  G.sum = { mode, hi: Math.max(hi, G.score), newHi: G.score > hi && G.score > 0, sel: 0 };
  if (G.sum.newHi) saveHi(G.score);
  go('summary');
}
function drawToasts() {
  const T = G.toasts && G.toasts[0];
  if (!T) return;
  const k = T.t > 130 ? (150 - T.t) / 20 : T.t < 20 ? T.t / 20 : 1;
  const y = -40 + k * 175;
  ctx.save();
  ctx.fillStyle = 'rgba(20,10,0,0.88)'; ctx.fillRect(W / 2 - 230, y - 26, 460, 52);
  ctx.strokeStyle = '#ffd000'; ctx.lineWidth = 3; ctx.strokeRect(W / 2 - 230, y - 26, 460, 52);
  trophy(W / 2 - 200, y, 16);
  outlineText('ACHIEVEMENT UNLOCKED', W / 2 + 14, y - 11, 13, '#ffd000');
  outlineText(T.a.name, W / 2 + 14, y + 10, 20, '#fff');
  ctx.restore();
}
function stepToasts() { const T = G.toasts && G.toasts[0]; if (T && --T.t <= 0) G.toasts.shift(); }
function trophy(x, y, r, on = true) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = on ? '#ffd000' : '#444'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.8); ctx.lineTo(r * 0.7, -r * 0.8); ctx.quadraticCurveTo(r * 0.7, r * 0.2, 0, r * 0.3);
  ctx.quadraticCurveTo(-r * 0.7, r * 0.2, -r * 0.7, -r * 0.8); ctx.fill(); ctx.stroke();
  ctx.fillRect(-r * 0.12, r * 0.3, r * 0.24, r * 0.35); ctx.fillRect(-r * 0.45, r * 0.62, r * 0.9, r * 0.22); ctx.strokeRect(-r * 0.45, r * 0.62, r * 0.9, r * 0.22);
  ctx.beginPath(); ctx.arc(-r * 0.75, -r * 0.4, r * 0.3, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(r * 0.75, -r * 0.4, r * 0.3, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
  ctx.restore();
}

// ============================================================ difficulty
const DIFF_BOX = { easy: [70, 140, 380, 300], hard: [510, 140, 380, 300] };
function updateDifficulty(nav, ui) {
  if (G.dsel == null) G.dsel = 0;
  if (nav.l || nav.r || nav.u || nav.d) { G.dsel = 1 - G.dsel; sfx('select'); }
  let pick = null;
  const P = ui.pos;
  if (P && G.t > 10) for (const [i, k] of ['easy', 'hard'].entries()) {
    const [x, y, w, h] = DIFF_BOX[k];
    if (P[0] > x && P[0] < x + w && P[1] > y && P[1] < y + h) { G.dsel = i; pick = k; }
  }
  if (!P && ui.start && G.t > 10) pick = G.dsel ? 'hard' : 'easy';
  if (pick) {
    newRun(pick); sfx('coin');
    say(pick === 'easy' ? 'Easy. Light weight, baby!' : 'Hard. Yeah buddy!', 'lightweight');
    G.crawl = null; go('crawl');
  }
}
function drawDifficulty(gt) {
  drawStage(200 + Math.sin(gt / 150) * 80, gt, 0.7);
  sfText('CHOOSE YOUR STRENGTH', W / 2, 70, 52);
  ['easy', 'hard'].forEach((k, i) => {
    const D = DIFF[k], [x, y, w, h] = DIFF_BOX[k], on = (G.dsel || 0) === i;
    const bob = on ? Math.sin(gt / 6) * 4 : 0;
    ctx.save(); ctx.translate(0, bob);
    ctx.fillStyle = on ? D.col : 'rgba(40,30,30,0.9)'; ctx.globalAlpha = on ? 0.95 : 0.75; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1;
    ctx.strokeStyle = on ? '#ffd000' : '#777'; ctx.lineWidth = on ? 6 : 3; ctx.strokeRect(x, y, w, h);
    sfText(D.name, x + w / 2, y + 62, 72, '#ffffff', on ? '#ffd000' : '#aaa');
    outlineText(D.sub, x + w / 2, y + 118, 24, '#fff');
    D.desc.forEach((l, j) => outlineText(l, x + w / 2, y + 170 + j * 32, 19, j === 2 && k === 'hard' ? '#ffd000' : '#fff'));
    if (on) outlineText('▶', x - 22, y + h / 2, 34, '#ffd000');
    ctx.restore();
  });
  if (gt % 60 < 40) outlineText('TAP ONE · or ◀ ▶ and ENTER', W / 2, 490, 22, '#fff');
}

// ============================================================ the opening cinematic
function introDone() { G.crawl = null; story(STORY.intro, () => { G.csel = 7; G.selDone = 0; go('select'); }); }
function introEnter(C) {
  C.t = 0; const sc = INTRO[C.i];
  if (sc.hit) { sfx('slam'); C.flash = 10; C.shake = 14; }
  else if (sc.k === 'logo') { sfx('ko'); C.flash = 16; C.shake = 22; }
  else sfx('whoosh');
}
function updateCrawl(ui, tap) {
  const C = G.crawl || (G.crawl = { i: 0, t: 0, flash: 0, shake: 0 });
  if (!C.entered) { C.entered = 1; introEnter(C); }
  const P = ui.pos, sc = INTRO[C.i];
  if (ui.pause || (P && P[0] > W - 160 && P[1] < 60)) { sfx('select'); introDone(); return; }
  C.t++; if (C.flash) C.flash--; if (C.shake) C.shake--;
  const typed = C.t * INTRO_CPS, len = sc.text.length;
  if (sc.text && typed < len && Math.floor(typed) !== Math.floor(typed - INTRO_CPS) && sc.text[Math.floor(typed)] !== ' ' && Math.floor(typed) % 2 === 0) sfx('rattle');
  const hold = sc.k === 'logo' ? 150 : INTRO_HOLD, ready = typed >= len;
  const next = () => { if (++C.i >= INTRO.length) introDone(); else introEnter(C); };
  if (tap && C.t > 4) { if (!ready) C.t = Math.ceil(len / INTRO_CPS); else next(); }
  else if (ready && C.t * INTRO_CPS - len > hold * INTRO_CPS) next();
}
// letterboxed panel; each scene slowly pushes in like an arcade attract loop
function introScene(sc, t, gt) {
  const push = 1 + t / 1400;
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(push, push); ctx.translate(-W / 2, -H / 2);
  switch (sc.k) {
    case 'pub': {   // night outside: city lights, then the bar fades up behind the sign
      ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, W, H);
      drawStage(80 + t * 0.6, gt, clamp(1 - t / 90, 0.35, 1));
      ctx.fillStyle = 'rgba(10,20,70,0.45)'; ctx.fillRect(0, 0, W, H);
      const on = gt % 140 > 6;
      outlineText('SHARKS', W / 2, 190, 74, on ? '#ff3040' : '#501018', 'center', '#000', 8);
      outlineText('CLUB & GRILL', W / 2, 252, 34, on ? '#4bd5ee' : '#10303a', 'center', '#000', 6);
      break;
    }
    case 'crowd': {   // the Fellowship, silhouetted, fists in the air
      drawStage(400 - t * 0.5, gt, 0.25);
      ctx.fillStyle = 'rgba(120,20,0,0.25)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#000';
      for (let i = 0; i < 16; i++) {
        const x = i * 64 + (i % 2) * 18, bob = Math.abs(Math.sin(gt / 7 + i)) * 12, hy = 330 - (i % 3) * 16 - bob;
        ctx.beginPath(); ctx.arc(x, hy, 26, 0, 7); ctx.fill();
        ctx.fillRect(x - 36, hy + 20, 72, H);
        if (i % 3 !== 1) { ctx.save(); ctx.translate(x + 24, hy + 30); ctx.rotate(-0.5 + Math.sin(gt / 7 + i) * 0.25); ctx.fillRect(-8, -90, 16, 90); ctx.beginPath(); ctx.arc(0, -92, 12, 0, 7); ctx.fill(); ctx.restore(); }
      }
      break;
    }
    case 'lineup': {   // the fourteen, red-lit, one at a time
      ctx.fillStyle = '#120204'; ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W / 2, 420, 40, W / 2, 420, 620); g.addColorStop(0, 'rgba(255,40,30,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const cans = ROSTER.filter(Boolean);
      cans.forEach((b, i) => {
        const appear = clamp((t - i * 5) / 10, 0, 1); if (!appear) return;
        const row = i < 7 ? 0 : 1, col = row ? i - 7 : i, cx = W / 2 + (col - 3) * 118 + (row ? 30 : -30), by = row ? 440 : 330;
        ctx.save(); ctx.globalAlpha = appear; ctx.translate(0, (1 - appear) * -40);
        drawBeerCan(b, cx, by, row ? 150 : 130, false, gt);
        ctx.restore();
      });
      break;
    }
    case 'taps': {   // the Sharks draught lines, murky green, dripping
      drawStage(900, gt, 0.55);
      ctx.fillStyle = 'rgba(40,90,20,0.45)'; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 5; i++) {
        const x = 260 + i * 110;
        ctx.fillStyle = '#9a9a9a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
        ctx.fillRect(x - 10, 120, 20, 110); ctx.strokeRect(x - 10, 120, 20, 110);
        ctx.fillStyle = ['#3a2a10', '#5a1010', '#10304a', '#3a3a3a', '#2a4a10'][i]; ctx.fillRect(x - 14, 60, 28, 70); ctx.strokeRect(x - 14, 60, 28, 70);
        const d = (gt * 2.2 + i * 37) % 200;
        ctx.fillStyle = '#9ab040'; ctx.beginPath(); ctx.arc(x, 236 + d, 6, 0, 7); ctx.fill();
      }
      const b = ROSTER.find(r => r && r.name === 'HOUSE DRAUGHT');
      if (b) { ctx.save(); ctx.globalAlpha = clamp(t / 40, 0, 1); drawBeerCan(b, W / 2, 470, 190, false, gt); ctx.restore(); }
      break;
    }
    case 'hero': {   // Lightweight steps in; speed lines; name drops in
      ctx.fillStyle = '#ffd000'; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(300, 300);
      for (let i = 0; i < 40; i++) {
        const a = i / 40 * Math.PI * 2 + gt * 0.01; ctx.fillStyle = i % 2 ? '#ff7a00' : '#ffb000';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 1200, Math.sin(a) * 1200); ctx.lineTo(Math.cos(a + 0.08) * 1200, Math.sin(a + 0.08) * 1200); ctx.fill();
      }
      ctx.restore();
      const slide = clamp(t / 12, 0, 1);
      drawPortrait('lightweight', 250 - (1 - slide) * 400, 530, 1.75, gt, 1);
      if (t > 22) {
        const k = clamp((t - 22) / 8, 0, 1), s = 1 + (1 - k) * 2.5;
        ctx.save(); ctx.globalAlpha = k; ctx.translate(650, 180); ctx.scale(s, s);
        sfText(DEFS.lightweight.name, 0, 0, 64); ctx.restore();
        if (t === 23) sfx('slam');
      }
      if (t > 40) outlineText(DEFS.lightweight.title, 650, 245, 30, '#fff', 'center', '#000', 6);
      break;
    }
    case 'logo': {
      drawStage(300 + Math.sin(gt / 90) * 60, gt, 0.6);
      const k = clamp(t / 14, 0, 1), s = 1 + (1 - k) * 3;
      ctx.save(); ctx.translate(W / 2, H / 2 - 30); ctx.scale(s, s); ctx.globalAlpha = k;
      sfText('SHARKS', 0, -55, 110); sfText('FIGHTER', 0, 60, 110, '#ffffff', '#ffd000');
      ctx.restore();
      if (t > 40 && gt % 60 < 40) outlineText('BEERMAS IV · LAST CALL IS COMING', W / 2, 400, 22, '#fff');
      break;
    }
  }
  ctx.restore();
}
function drawCrawl(gt) {
  const C = G.crawl || { i: 0, t: 0, flash: 0, shake: 0 }, sc = INTRO[C.i];
  ctx.save();
  if (C.shake) ctx.translate(R(-1, 1) * C.shake, R(-1, 1) * C.shake * 0.6);
  introScene(sc, C.t, gt);
  ctx.restore();
  if (C.flash) { ctx.fillStyle = `rgba(255,255,255,${C.flash / 16})`; ctx.fillRect(0, 0, W, H); }
  // scene fades in from black
  if (C.t < 10) { ctx.fillStyle = `rgba(0,0,0,${1 - C.t / 10})`; ctx.fillRect(0, 0, W, H); }
  // cinema bars + the narration box in the bottom bar
  const BAR = 42, BOX = 108;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, BAR); ctx.fillRect(0, H - BOX, W, BOX);
  if (sc.text) {
    const shown = sc.text.slice(0, Math.floor(C.t * INTRO_CPS));
    ctx.font = `900 22px ${FONT}`;
    const words = shown.split(' '); let line = '', y = H - BOX + 30; const maxW = W - 120;
    for (const w of words) {
      const tt = line ? line + ' ' + w : w;
      if (ctx.measureText(tt).width > maxW && line) { outlineText(line, 60, y, 22, '#fff', 'left'); line = w; y += 32; }
      else line = tt;
    }
    if (line) outlineText(line, 60, y, 22, '#fff', 'left');
    if (C.t * INTRO_CPS >= sc.text.length && gt % 40 < 26) outlineText('▼', W - 50, H - 24, 18, '#ffd000');
  }
  outlineText('SKIP ▶▶', W - 70, BAR / 2, 16, '#aaa');
}

// ============================================================ character select
// The other fourteen champions of the Fellowship of the Wings. Rename them to the real ones!
const ROSTER = [
  { name: 'QUICK ONE LAGER', short: ['QUICK', 'ONE'], abv: '4.5%', style: 'LAGER', col: ['#f2c230', '#ffffff', '#2a1a00'], line: 'Just the one, he said. Four hours ago.' },
  { name: 'LEFT FIELD TRIPLE CROWN LAGER', short: ['TRIPLE', 'CROWN'], abv: '4.8%', style: 'LAGER', col: ['#0e3b6e', '#f0d080', '#0e3b6e'], line: 'Bats leadoff. Steals second. Never buys a round.' },
  { name: 'CRAZY UNCLE HARD ROOT BEER', short: ['CRAZY', 'UNCLE'], abv: '5%', style: 'HARD ROOT BEER', col: ['#5a2410', '#f6e0b0', '#1a0800'], line: 'Shows up to every family party. Leaves with the TV.' },
  { name: 'DONNYBROOK EASY IPA', short: ['DONNY', 'BROOK'], abv: '4.5%', style: 'EASY IPA', col: ['#2e7d32', '#ffe08a', '#0a2a0a'], line: 'Easy drinking. Not an easy fight.' },
  { name: 'KOSTRITZER SCHWARZBIER', short: ['KOSTRITZER', 'SCHWARZ'], abv: '4.8%', style: 'SCHWARZBIER', col: ['#111111', '#d4af37', '#111111'], line: 'Black as night. German as a tax form.' },
  { name: 'SERPENT TEARS OATMEAL STOUT', short: ['SERPENT', 'TEARS'], abv: '5.5%', style: 'OATMEAL STOUT', col: ['#1b2a1b', '#7ad07a', '#0a1a0a'], line: 'Cold-blooded. Smooth. Cries when you pour it too fast.' },
  { name: 'ROMAN CANDLE IPA', short: ['ROMAN', 'CANDLE'], abv: '6.5%', style: 'IPA', col: ['#c4241a', '#ffd23a', '#2a0000'], line: 'Lit at both ends. Do not hold it in your hand.' },
  null,   // ← Lightweight sits in the middle
  { name: 'OCTOPUS WANTS TO FIGHT IPA', short: ['OCTOPUS', 'WANTS FIGHT'], abv: '6.2%', style: 'IPA', col: ['#5a2a7a', '#ff8a3a', '#2a0a3a'], line: 'Eight arms. Eight fists. Already wants to fight.' },
  { name: 'HOUSE DRAUGHT', short: ['HOUSE', 'DRAUGHT'], abv: '5%?', style: 'STRAIGHT FROM THE SHARKS TAPS', col: ['#8a8a3a', '#5a3a12', '#e8f0a0'], line: 'Poured from the Sharks lines. Cloudy. Warm. Do NOT.' },
  { name: 'COLD SNAP', short: ['COLD', 'SNAP'], abv: '5.5%', style: 'COLD IPA', col: ['#e8f4ff', '#3a8ad9', '#0a2440'], line: 'Cool. Crisp. Has a podcast about being cool.' },
  { name: 'DEAD GOALIE', short: ['DEAD', 'GOALIE'], abv: '9.9%', style: 'DOUBLE IPA', col: ['#3a3a3a', '#e33', '#fff'], line: 'Let in seven goals. Still thinks he\'s the starter.' },
  { name: 'HIGH STICK', short: ['HIGH', 'STICK'], abv: '11%', style: 'BARLEYWINE', col: ['#5a2a10', '#e8a040', '#fff4e0'], line: 'Two minutes for roughing. Ten for misconduct.' },
  { name: 'VELVET HAMMER', short: ['VELVET', 'HAMMER'], abv: '12%', style: 'BELGIAN QUAD', col: ['#4a1060', '#d8a8f0', '#fff'], line: 'Smooth. Then you can\'t feel your legs.' },
  { name: 'BONESHAKER', short: ['BONE', 'SHAKER'], abv: '7.1%', style: 'UNFILTERED IPA', col: ['#1a1a1a', '#f0f0f0', '#e33'], line: 'Smug about being unfiltered. You\'ll meet him later.' },
];
const SEL = { x0: 432, y0: 96, cw: 100, ch: 136, cols: 5 };
const selCell = i => [SEL.x0 + (i % SEL.cols) * SEL.cw + SEL.cw / 2, SEL.y0 + Math.floor(i / SEL.cols) * SEL.ch + SEL.ch - 16];
function drawBeerCan(b, cx, by, h, locked, gt) {
  const w = h * 0.5, x = cx - w / 2, y = by - h;
  ctx.save();
  ctx.fillStyle = b.col[0]; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, w * 0.12) : ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
  ctx.fillStyle = b.col[1]; ctx.fillRect(x + 1, y + h * 0.3, w - 2, h * 0.42);
  ctx.fillStyle = '#c8c8c8'; ctx.fillRect(x + 1, y + 1, w - 2, h * 0.06); ctx.fillRect(x + 1, by - h * 0.05, w - 2, h * 0.05 - 1);
  ctx.font = `900 ${h * 0.105}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = b.col[2];
  const fit = (t, yy) => { const s = Math.min(1, (w - 6) / ctx.measureText(t).width); ctx.save(); ctx.translate(cx, yy); ctx.scale(s, 1); ctx.fillText(t, 0, 0); ctx.restore(); };
  fit(b.short[0], y + h * 0.43); fit(b.short[1], y + h * 0.58);
  ctx.font = `900 ${h * 0.085}px ${FONT}`; ctx.fillStyle = b.col[1]; fit(b.abv, y + h * 0.84);
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(0.3, 'rgba(255,255,255,0.28)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.4)');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  if (locked) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x, y, w, h);
    const lx = cx, ly = y + h * 0.15, r = h * 0.07;     // padlock, up top so the name still reads
    ctx.strokeStyle = '#ddd'; ctx.lineWidth = r * 0.45; ctx.beginPath(); ctx.arc(lx, ly - r * 0.4, r * 0.8, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#e8b830'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.fillRect(lx - r * 1.2, ly - r * 0.4, r * 2.4, r * 1.9); ctx.strokeRect(lx - r * 1.2, ly - r * 0.4, r * 2.4, r * 1.9);
    ctx.fillStyle = '#000'; ctx.fillRect(lx - r * 0.15, ly + r * 0.1, r * 0.3, r * 0.8);
  }
  ctx.restore();
}
function updateSelect(nav, ui) {
  const LW = 7;
  if (G.selDone) {
    if (G.t - G.selDone > 80) { G.selDone = 0; G.mapT = 0; go('map'); }
    return;
  }
  const n = ROSTER.length, c = SEL.cols;
  let i = G.csel;
  if (nav.l) i = (i + n - 1) % n; if (nav.r) i = (i + 1) % n;
  if (nav.u) i = (i + n - c) % n; if (nav.d) i = (i + c) % n;
  if (i !== G.csel) { G.csel = i; sfx('select'); G.selMsg = 0; }
  let choose = !ui.pos && ui.start && G.t > 10;
  const P = ui.pos;
  if (P && G.t > 10) for (let k = 0; k < n; k++) {
    const [cx, by] = selCell(k);
    if (Math.abs(P[0] - cx) < SEL.cw / 2 && P[1] < by + 14 && P[1] > by - SEL.ch + 14) { G.csel = k; choose = true; }
  }
  const left = 30 * 60 - G.t;
  if (left <= 0) { G.csel = LW; choose = true; }
  if (!choose) return;
  if (G.csel === LW) {
    G.selDone = G.t; sfx('coin'); say('LIGHTWEIGHT!');
  } else {
    sfx('buzz'); G.selMsg = 70; G.selShake = 14;
  }
}
function drawSelect(gt) {
  drawStage(500, gt, 0.82);
  ctx.fillStyle = 'rgba(10,20,60,0.45)'; ctx.fillRect(0, 0, W, H);
  sfText('SELECT YOUR BEER', W / 2, 44, 46);
  const left = Math.max(0, Math.ceil((30 * 60 - G.t) / 60));
  if (!G.selDone) outlineText(String(left), W - 40, 44, 34, left <= 5 ? '#ff4040' : '#fff');
  // grid
  ROSTER.forEach((b, i) => {
    const [cx, by] = selCell(i), on = i === G.csel;
    const sh = on && G.selShake > 0 ? Math.sin(G.selShake * 2) * 5 : 0;
    ctx.fillStyle = on ? 'rgba(255,208,0,0.25)' : 'rgba(0,0,0,0.45)';
    ctx.fillRect(cx - SEL.cw / 2 + 3, by - SEL.ch + 18, SEL.cw - 6, SEL.ch - 6);
    if (b) drawBeerCan(b, cx + sh, by, 104, true, gt);
    else spr('lw_can', cx, by, 0.42, false, G.selDone ? Math.sin(gt / 3) * 0.1 : 0);
    if (on) {
      ctx.strokeStyle = gt % 16 < 8 ? '#ffd000' : '#ff3030'; ctx.lineWidth = 4;
      ctx.strokeRect(cx - SEL.cw / 2 + 3, by - SEL.ch + 18, SEL.cw - 6, SEL.ch - 6);
      outlineText('1P', cx - SEL.cw / 2 + 18, by - SEL.ch + 30, 14, '#ff4040');
    }
  });
  if (G.selShake > 0) G.selShake--;
  // preview
  const b = ROSTER[G.csel];
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(24, 84, 384, 420);
  ctx.strokeStyle = b ? '#555' : '#ffd000'; ctx.lineWidth = 3; ctx.strokeRect(24, 84, 384, 420);
  if (!b) {
    ctx.save(); ctx.translate(216, 380); ctx.scale(1.05, 1.05);
    drawLW({ face: 1, t: 0, anim: G.selDone ? 'win' : 'idle', mv: null, vy: 0 }, 0, 0, gt); ctx.restore();
    outlineText('LIGHTWEIGHT', 216, 412, 32, '#ffd000');
    outlineText('MASCOT LIGHT LAGER · 4%', 216, 444, 18, '#fff');
    outlineText('Sealed. Clean. Light weight.', 216, 476, 16, '#7ef');
    if (G.selDone && gt % 10 < 6) sfText('SELECTED!', 216, 140, 44, '#ffffff', '#2ad0ff');
  } else {
    drawBeerCan(b, 216, 340, 220, false, gt);
    outlineText(b.name, 216, 372, b.name.length > 24 ? 17 : b.name.length > 16 ? 22 : 30, '#fff');
    outlineText(`${b.style} · ${b.abv}`, 216, 402, 15, '#ffd000');
    wrap(b.line, 216, 432, 350, 15, '#ccc');
    ctx.save(); ctx.translate(216, 210); ctx.rotate(-0.22);
    ctx.strokeStyle = '#e02020'; ctx.lineWidth = 5; ctx.strokeRect(-150, -26, 300, 52);
    outlineText('LOCKED', 0, -6, 30, '#ff3030'); outlineText('ANOTHER FELLOW\'S CHAMPION', 0, 16, 12, '#ff9090');
    ctx.restore();
  }
  if (G.selMsg > 0) {
    G.selMsg--;
    ctx.fillStyle = 'rgba(120,0,0,0.9)'; ctx.fillRect(W / 2 - 300, 470, 600, 44);
    outlineText('That beer belongs to another member of the Fellowship!', W / 2, 492, 17, '#fff');
  } else if (!G.selDone && gt % 60 < 42) outlineText('15 BEERS · ONLY ONE IS YOURS · TAP OR ENTER', 670, 516, 15, '#fff');
}

// ============================================================ the map: Sharks Club & Grill from above
const MAP_START = [135, 138];
const MAP_SPOTS = [[772, 382], [212, 360], [872, 130], [70, 262], [728, 236]];   // ladder order
const STANDING = [15, 12, 8, 5, 2];
function drawPubMap(gt) {
  ctx.fillStyle = '#120a06'; ctx.fillRect(0, 0, W, H);
  // floor planks
  ctx.save(); ctx.beginPath(); ctx.rect(40, 74, 880, 390); ctx.clip();
  ctx.fillStyle = '#4a2e1a'; ctx.fillRect(40, 74, 880, 390);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
  for (let y = 74; y < 470; y += 18) { ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(920, y); ctx.stroke();
    for (let x = 40 + ((y / 18) % 3) * 60; x < 920; x += 180) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 18); ctx.stroke(); } }
  ctx.restore();
  const lab = (t, x, y, s = 12, c = '#f0e0c0') => outlineText(t, x, y, s, c);
  // walk-in cooler
  ctx.fillStyle = '#1d4a6e'; ctx.fillRect(40, 74, 190, 126); ctx.strokeStyle = '#9cd'; ctx.lineWidth = 3; ctx.strokeRect(40, 74, 190, 126);
  lab('WALK-IN COOLER', 135, 186, 12, '#bfe6ff');
  // kitchen
  ctx.save(); ctx.beginPath(); ctx.rect(40, 330, 290, 134); ctx.clip();
  for (let y = 330; y < 464; y += 16) for (let x = 40; x < 330; x += 16) { ctx.fillStyle = ((x + y) / 16) % 2 ? '#8a8a8a' : '#b8b8b8'; ctx.fillRect(x, y, 16, 16); }
  ctx.restore();
  ctx.strokeStyle = '#ddd'; ctx.lineWidth = 3; ctx.strokeRect(40, 330, 290, 134);
  ctx.fillStyle = '#ffd000'; ctx.fillRect(170, 326, 84, 8); lab('THE PASS', 212, 318, 11, '#ffd000');
  ctx.fillStyle = '#333'; ctx.fillRect(60, 400, 70, 50); lab('FRYER', 95, 425, 11, '#f88');
  lab('KITCHEN', 290, 346, 12, '#222');
  // loading dock
  ctx.fillStyle = '#120a06'; ctx.fillRect(34, 228, 12, 70);
  ctx.fillStyle = '#777'; ctx.fillRect(-20, 232, 50, 62); ctx.fillStyle = '#555'; ctx.fillRect(-20, 232, 50, 10);
  lab('LOADING DOCK', 80, 214, 11);
  // back bar + bar counter (L-shape) + the cursed taps
  ctx.fillStyle = '#2a1a10'; ctx.fillRect(300, 112, 420, 22);
  for (let i = 0; i < 26; i++) { ctx.fillStyle = ['#3a8a3a', '#a33', '#ddc', '#a70'][i % 4]; ctx.fillRect(306 + i * 16, 116, 6, 12); }
  ctx.fillStyle = '#7a4a24'; ctx.fillRect(300, 170, 420, 30); ctx.fillRect(690, 170, 30, 90);
  ctx.strokeStyle = '#2a1408'; ctx.lineWidth = 3; ctx.strokeRect(300, 170, 420, 30); ctx.strokeRect(690, 170, 30, 90);
  for (let i = 0; i < 10; i++) {
    const tx = 330 + i * 34, glow = 0.4 + 0.3 * Math.sin(gt / 8 + i);
    ctx.fillStyle = `rgba(120,200,40,${glow})`; ctx.beginPath(); ctx.arc(tx, 164, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#ccc'; ctx.beginPath(); ctx.arc(tx, 164, 4, 0, 7); ctx.fill();
  }
  lab('THE TAPS (DO NOT)', 470, 150, 12, '#b0ff60');
  for (let i = 0; i < 11; i++) { ctx.fillStyle = '#a33'; ctx.beginPath(); ctx.arc(320 + i * 36, 214, 7, 0, 7); ctx.fill(); }
  lab('THE BAR', 500, 186, 12, '#ffe8c0');
  // TVs
  [[330, 78], [480, 78], [630, 78]].forEach(([x, y], i) => {
    ctx.fillStyle = '#000'; ctx.fillRect(x, y, 100, 26); ctx.fillStyle = '#123a7a'; ctx.fillRect(x + 3, y + 3, 94, 20);
    outlineText(i === 1 ? 'FANTASY STANDINGS' : (gt % 120 < 60 ? 'TOR 3 - 1' : 'TOR 3 - 4'), x + 50, y + 13, i === 1 ? 9 : 12, '#fff');
  });
  // swordfish
  ctx.save(); ctx.translate(800, 88); ctx.fillStyle = '#5a7aa0';
  ctx.beginPath(); ctx.ellipse(0, 0, 34, 8, 0, 0, 7); ctx.fill(); ctx.fillRect(-64, -1, 34, 2);
  ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(44, -10); ctx.lineTo(44, 10); ctx.fill(); ctx.restore();
  // front door + neon sign
  ctx.fillStyle = '#120a06'; ctx.fillRect(914, 100, 12, 60);
  ctx.save(); ctx.shadowColor = '#ff40a0'; ctx.shadowBlur = 14 + Math.sin(gt / 5) * 6;
  outlineText('SHARKS', 860, 96, 18, gt % 140 < 6 ? '#555' : '#ff70c0', 'center', '#300');
  ctx.restore(); lab('FRONT DOOR', 860, 160, 11);
  // tables, including Table 6 and its missing wings
  for (const [x, y, n] of [[430, 290, 4], [560, 290, 5], [430, 400, 6], [560, 400, 7]]) {
    ctx.fillStyle = '#6a3a1c'; ctx.beginPath(); ctx.arc(x, y, 30, 0, 7); ctx.fill(); ctx.strokeStyle = '#2a1408'; ctx.stroke();
    lab(`TABLE ${n}`, x, y - 40, 10);
    if (n === 6) { ctx.fillStyle = '#e8a020'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(x - 12 + i * 6, y + (i % 2) * 6, 5, 3, i, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#fff'; ctx.fillRect(x - 14, y - 12, 28, 6); lab('PINEAPPLE CURRY', x, y + 22, 9, '#ffd23a'); }
  }
  // pool table
  ctx.fillStyle = '#3a1a08'; ctx.fillRect(700, 336, 144, 86); ctx.fillStyle = '#1a7a3a'; ctx.fillRect(708, 344, 128, 70);
  ctx.fillStyle = '#000'; for (const [px, py] of [[708, 344], [772, 344], [836, 344], [708, 414], [772, 414], [836, 414]]) { ctx.beginPath(); ctx.arc(px, py, 5, 0, 7); ctx.fill(); }
  lab('POOL TABLE', 772, 438, 11);
  // washroom
  ctx.fillStyle = '#2a3a4a'; ctx.fillRect(350, 440, 120, 24); lab('WC · OCCUPIED SINCE BEERMAS III', 410, 452, 8, '#bdf');
  // walls
  ctx.strokeStyle = '#e8d8b0'; ctx.lineWidth = 6; ctx.strokeRect(40, 74, 880, 390);
  ctx.fillStyle = '#4a2e1a'; ctx.fillRect(37, 230, 9, 66); ctx.fillRect(914, 102, 9, 56);
}
function mapPos(k) {
  const from = G.stage === 0 ? MAP_START : MAP_SPOTS[G.stage - 1], to = MAP_SPOTS[G.stage];
  const mx = (from[0] + to[0]) / 2, my = Math.max(100, Math.min(from[1], to[1]) - 150);
  const u = 1 - k;
  return [u * u * from[0] + 2 * u * k * mx + k * k * to[0], u * u * from[1] + 2 * u * k * my + k * k * to[1]];
}
const MAP_FLY = [30, 140];
function updateMap(tap) {
  if (G.t === MAP_FLY[0]) sfx('whoosh');
  if (G.t === MAP_FLY[1]) { sfx('select'); say(`Stage ${G.stage + 1}. ${LADDER[G.stage].place}.`); }
  if (tap && G.t > 10) { if (G.t < MAP_FLY[1]) G.t = MAP_FLY[1] - 1; else { preFight(); return; } }
  if (G.t > MAP_FLY[1] + 300) preFight();
}
function drawMap(gt) {
  drawPubMap(gt);
  const k = clamp((G.t - MAP_FLY[0]) / (MAP_FLY[1] - MAP_FLY[0]), 0, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  // markers
  MAP_SPOTS.forEach(([x, y], i) => {
    if (i < G.stage) {
      ctx.strokeStyle = '#ff2020'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x - 14, y - 14); ctx.lineTo(x + 14, y + 14); ctx.moveTo(x + 14, y - 14); ctx.lineTo(x - 14, y + 14); ctx.stroke();
      outlineText('KO', x, y + 26, 14, '#ff4040');
    } else if (i === G.stage) {
      const r = 18 + (gt % 30) * 0.8;
      ctx.strokeStyle = `rgba(255,208,0,${1 - (gt % 30) / 30})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ffd000'; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill();
      if (k >= 1) {
        const id = LADDER[i].id, sc = { zangief: 0.36, chicken: 0.42, sharks: 0.4, boneshaker: 0.32, akuma: 0.38 }[id];
        const bx = clamp(x, 70, W - 70), by = y < 200 ? y + 130 : y - 22;
        ctx.save(); ctx.globalAlpha = clamp((G.t - MAP_FLY[1]) / 15, 0, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(bx, by - 40, 46, 0, 7); ctx.fill();
        ctx.strokeStyle = '#ffd000'; ctx.lineWidth = 3; ctx.stroke();
        ctx.beginPath(); ctx.arc(bx, by - 40, 46, 0, 7); ctx.clip();
        drawPortrait(id, bx, by + (id === 'sharks' ? 24 : 0), sc, gt, -1);
        ctx.restore();
      }
    } else { ctx.fillStyle = '#666'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); outlineText('?', x, y - 16, 14, '#aaa'); }
  });
  if (G.stage === 0) outlineText('START', MAP_START[0], MAP_START[1] - 24, 14, '#7ef');
  // the flight path
  ctx.save(); ctx.setLineDash([8, 8]); ctx.strokeStyle = '#ff3030'; ctx.lineWidth = 4; ctx.beginPath();
  for (let i = 0; i <= 30; i++) { const [px, py] = mapPos(e * i / 30); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.stroke(); ctx.restore();
  const [px, py] = mapPos(e), [qx, qy] = mapPos(Math.min(1, e + 0.02));
  const ang = k < 1 ? Math.atan2(qy - py, qx - px) + Math.PI / 2 : Math.sin(gt / 6) * 0.15;
  if (k > 0 && k < 1 && gt % 2 === 0) parts.push({ k: 'foam', x: px, y: py, vx: R(-1, 1), vy: R(-0.5, 0.5), life: 26, max: 26, c: '#fffbe0', r: R(2, 5) });
  stepParts(); drawParts(0);
  spr('lw_can', px, py + 50 * 0.3, 0.3, false, ang);
  // header / footer
  ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, 0, W, 66); ctx.fillRect(0, 472, W, 68);
  sfText('SHARKS CLUB & GRILL', W / 2, 26, 32);
  outlineText(`BEERS STILL STANDING: ${STANDING[G.stage]} / 15`, W / 2, 54, 15, '#7ef');
  if (k >= 1) {
    outlineText(`STAGE ${G.stage + 1}/5 · ${LADDER[G.stage].place}`, W / 2, 492, 24, '#ffd000');
    outlineText(`NEXT: ${DEFS[LADDER[G.stage].id].name} — ${DEFS[LADDER[G.stage].id].title}`, W / 2, 520, 16, '#fff');
    if (gt % 60 < 40) outlineText('TAP ▶', W - 50, 520, 16, '#fff');
  } else outlineText('LIGHTWEIGHT IS ON THE MOVE...', W / 2, 505, 20, '#fff');
}

// ============================================================ the run summary (screenshot me)
const SUM_BTN = { cont: [250, 498, 250, 36], end: [520, 498, 190, 36], again: [355, 498, 250, 36] };
function updateSummary(nav, ui) {
  const S = G.sum, dead = S.mode === 'dead';
  if (G.t < 45) return;
  if (dead && (nav.l || nav.r)) { S.sel = 1 - S.sel; sfx('select'); }
  let act = null;
  const P = ui.pos;
  const inBtn = b => P && P[0] > b[0] && P[0] < b[0] + b[2] && P[1] > b[1] - 6 && P[1] < b[1] + b[3] + 6;
  if (P) { if (dead && inBtn(SUM_BTN.cont)) act = 'cont'; else if (dead && inBtn(SUM_BTN.end)) act = 'end'; else if (!dead && inBtn(SUM_BTN.again)) act = 'again'; }
  else if (ui.start) act = dead ? (S.sel ? 'end' : 'cont') : 'again';
  if (act === 'cont') { G.st.continues++; unlock('refill'); G.score = 0; sfx('coin'); go('vs'); }
  else if (act === 'end') { go('gameover'); say('Game over'); }
  else if (act === 'again') { sfx('coin'); go('title'); }
}
function drawSummary(gt) {
  const S = G.sum, T = G.st, dead = S.mode === 'dead';
  drawStage(300, gt, 0.84);
  if (!dead && gt % 3 === 0) parts.push({ k: 'foam', x: R(0, W), y: -10, vx: R(-1, 1), vy: R(1, 3), life: 200, max: 200, c: ['#ffd000', '#ff3040', '#40ff70', '#fff'][gt % 4], r: R(3, 6) });
  if (!dead) { stepParts(); drawParts(0); }
  sfText(dead ? 'LAST CALL' : 'BEERMAS IV CHAMPION', W / 2, 34, 40, '#ffffff', dead ? '#ff3030' : '#ffd000');
  outlineText(`FELLOWSHIP OF THE WINGS · ${DIFF[G.diff].name} MODE`, W / 2, 66, 14, '#7ef');
  // left: score + stats
  ctx.fillStyle = 'rgba(0,0,20,0.8)'; ctx.fillRect(20, 82, 420, 400); ctx.strokeStyle = '#ffd000'; ctx.lineWidth = 2; ctx.strokeRect(20, 82, 420, 400);
  outlineText('SCORE', 230, 102, 16, '#ffd000');
  sfText(String(G.score), 230, 138, 46, '#ffffff', '#ffd000');
  if (S.newHi) { if (gt % 30 < 20) outlineText('NEW HIGH SCORE!', 230, 174, 20, '#ff4040'); }
  else outlineText(`HIGH SCORE ${S.hi}`, 230, 174, 16, '#ccc');
  const reached = dead ? `STAGE ${G.stage + 1}/5 · ${DEFS[LADDER[Math.min(G.stage, 4)].id].name}` : 'ALL 5 · CHAMPION';
  const mins = Math.floor(T.frames / 3600), secs = String(Math.floor(T.frames / 60) % 60).padStart(2, '0');
  const rows = [
    ['REACHED', reached], ['HITS LANDED', T.hits], ['BEST COMBO', `${T.maxCombo} HITS`], ['DAMAGE DEALT', T.dealt],
    ['OVERHEAD PRESSES', T.presses], ['PLATES THROWN', T.plates], ['SUPERS LANDED', T.superHits], ['PERFECT ROUNDS', T.perfects],
    ['ATTACKS BLOCKED', T.blocks], ['DIRTY DRAUGHTS SWALLOWED', T.sick], ['CONTINUES', T.continues], ['FIGHT TIME', `${mins}:${secs}`],
  ];
  rows.forEach(([a, b], i) => { const y = 204 + i * 23; outlineText(a, 40, y, 14, '#ffd000', 'left'); outlineText(String(b), 420, y, 14, '#fff', 'right'); });
  // right: achievements, the ones you got first
  ctx.fillStyle = 'rgba(0,0,20,0.8)'; ctx.fillRect(456, 82, 484, 400); ctx.strokeRect(456, 82, 484, 400);
  outlineText(`ACHIEVEMENTS  ${G.ach.length}/${ACH.length}`, 698, 102, 18, '#ffd000');
  const got = G.ach.map(id => ACH.find(a => a.id === id)), rest = ACH.filter(a => !G.ach.includes(a.id));
  const list = [...got, ...rest].slice(0, 20);
  list.forEach((a, i) => {
    const on = i < got.length, x = 466 + (i % 2) * 236, y = 124 + Math.floor(i / 2) * 35;
    ctx.fillStyle = on ? 'rgba(255,208,0,0.2)' : 'rgba(255,255,255,0.04)'; ctx.fillRect(x, y, 228, 31);
    if (on) { ctx.strokeStyle = '#ffd000'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, 228, 31); }
    trophy(x + 15, y + 15, 10, on);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, 226, 31); ctx.clip();
    outlineText(on ? a.name : a.name, x + 30, y + 10, 12, on ? '#fff' : '#666', 'left', '#000', 3);
    outlineText(a.desc, x + 30, y + 23, 9, on ? '#ffe9a0' : '#555', 'left', '#000', 2);
    ctx.restore();
  });
  if (ACH.length > 20 && rest.length > 0 && got.length < 20) outlineText(`+${ACH.length - Math.max(20, got.length)} MORE LOCKED`, 698, 474, 11, '#777');
  // footer
  if (gt % 50 < 38) {
    ctx.font = `20px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('📸', 212, 489);
    outlineText('SCREENSHOT THIS & POST YOUR SCORE IN THE FELLOWSHIP GROUP CHAT!', 500, 489, 15, '#ffd000');
  }
  if (G.t > 45) {
    const btn = (b, label, on) => {
      ctx.fillStyle = on ? '#c41a1a' : '#333'; ctx.fillRect(b[0], b[1] + 8, b[2], b[3] - 6);
      ctx.strokeStyle = on ? '#ffd000' : '#888'; ctx.lineWidth = 2; ctx.strokeRect(b[0], b[1] + 8, b[2], b[3] - 6);
      outlineText(label, b[0] + b[2] / 2, b[1] + b[3] / 2 + 5, 15, '#fff');
    };
    if (dead) { btn(SUM_BTN.cont, 'CONTINUE (SCORE RESETS)', S.sel === 0); btn(SUM_BTN.end, 'END RUN', S.sel === 1); }
    else btn(SUM_BTN.again, 'PLAY AGAIN', true);
  }
}

// --- scenes
function updateScene(inp, ui) {
  G.t++; G.gt++;
  const tap = ui.tap || ui.start;
  const nav = {};
  for (const k of ['l', 'r', 'u', 'd']) nav[k] = (!!inp[k] && !(G.pn && G.pn[k])) || !!ui.nav[k];
  G.pn = { l: inp.l, r: inp.r, u: inp.u, d: inp.d };
  stepToasts();
  switch (G.scene) {
    case 'boot': if (IMG.atlas.complete && IMG.stage.complete) go('title'); break;
    case 'title':
      if (tap) { audioWake(); sfx('coin'); songStart('title'); G.dsel = 0; go('difficulty'); }
      break;
    case 'difficulty': updateDifficulty(nav, ui); break;
    case 'crawl': updateCrawl(ui, tap); break;
    case 'select': updateSelect(nav, ui); break;
    case 'map': updateMap(tap); break;
    case 'summary': updateSummary(nav, ui); break;
    case 'story': updateStory(ui, tap); break;
    case 'vs':
      if (G.t === 2) { sfx('select'); say(`LIGHTWEIGHT... VERSUS... ${DEFS[LADDER[G.stage].id].name}!`); }
      if ((tap && G.t > 30) || G.t > 360) startFight();
      break;
    case 'fight': {
      const m = G.match;
      if (ui.pause) { G.paused = !G.paused; G.pauseT = 0; sfx('select'); }
      if (G.paused) {
        const P = ui.pos;
        G.pauseT = (G.pauseT || 0) + 1;
        if (!ui.pause && G.pauseT > 12 && P && Math.abs(P[0] - W / 2) < 120 && Math.abs(P[1] - QUIT_Y) < 24) { G.paused = false; songStop(); voStop(); go('title'); }
        else if (ui.tap && !ui.pause && P && G.pauseT > 12) G.paused = false;
        break;
      }
      if (DEBUG && queued.ko && m.phase === 'fight') m.p[1].hp = 0;
      queued.ko = 0;
      if (m.phase === 'fight') G.st.frames++;
      const ai = SIM.aiInput(m, m.p[1], G.lvl);
      SIM.step(m, inp, ai);
      if (m.phase === 'intro' && m.round === 1) {
        if (m.pt < SIM.CAN_POP && m.pt % 5 === 0) sfx('rattle');
        if (m.pt === SIM.CAN_POP + 38) { sfx('thud'); puff(m.p[0].x, FLOOR, 10, 'rgba(200,180,160,0.6)'); m.shake = 8; }
      }
      handleEvents(m);
      stepParts();
      if (G.banner && --G.banner.t <= 0) G.banner = null;
      if (m.phase === 'over' && G.t > 0) {
        if (!G.overT) G.overT = G.t;
        if (G.t - G.overT > 40) {
          G.overT = 0;
          if (m.winner === 0) go('winquote'); else { jingle('lose'); enterSummary('dead'); }
        }
      }
      break;
    }
    case 'winquote':
      if (G.t === 2) { jingle('win'); say(LADDER[G.stage].win.replace(/[()"]/g, ''), 'lightweight'); }
      if (tap && G.t > 40) {
        const beat = G.stage++;
        story(STORY.post[beat], () => {
          if (G.stage >= LADDER.length) {
            unlock('champ'); if (G.diff === 'hard') unlock('hard'); if (!G.st.continues) unlock('onecan');
            story(STORY.ending, () => { go('ending'); parts = []; songStart('title'); say('CONGRATULATIONS!'); });
          } else go('map');
        });
      }
      break;
    case 'gameover': if (tap && G.t > 60 || G.t > 300) go('title'); break;
    case 'ending': if (tap && G.t > 300) { parts = []; enterSummary('win'); } break;
  }
}

function drawScene() {
  const gt = G.gt;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  switch (G.scene) {
    case 'boot': outlineText('LOADING...', W / 2, H / 2, 30, '#fff'); break;
    case 'title': {
      drawStage(140 + Math.sin(gt / 200) * 120, gt, 0.55);
      spr('sh_title', 220, 250, 0.62 + Math.sin(gt / 30) * 0.01);
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(648, 478, 44, 8, 0, 0, 7); ctx.fill(); ctx.restore();
      spr('lw_can', 648, 480, 0.82, false, Math.sin(gt / 22) * 0.025);
      ctx.save(); ctx.translate(800, 470); ctx.scale(1.1, 1.1);
      drawLW({ face: -1, t: 0, anim: 'win', mv: null, vy: 0 }, 0, 0, gt); ctx.restore();
      sfText('SHARKS', 540, 100, 96);
      sfText('FIGHTER', 560, 190, 96, '#ffffff', '#ff2a2a');
      outlineText('BEERMAS IV EDITION', 550, 252, 30, '#7fffa0', 'center');
      if (gt % 60 < 40) outlineText(touchMode || !('ontouchstart' in window) ? 'TAP OR PRESS ENTER TO START' : 'TAP TO START', W / 2, 500, 28, '#fff');
      outlineText('CREDIT 99', W - 20, H - 14, 16, '#aaa', 'right');
      break;
    }
    case 'story': drawStory(gt); break;
    case 'difficulty': drawDifficulty(gt); break;
    case 'crawl': drawCrawl(gt); break;
    case 'select': drawSelect(gt); break;
    case 'map': drawMap(gt); break;
    case 'summary': drawSummary(gt); break;
    case 'vs': {
      const L = LADDER[G.stage];
      // SF2 vs split
      ctx.fillStyle = '#0a1a5a'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(520, 0); ctx.lineTo(440, H); ctx.lineTo(0, H); ctx.fill();
      ctx.fillStyle = '#5a0a0a'; ctx.beginPath(); ctx.moveTo(520, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(440, H); ctx.fill();
      const slide = clamp(G.t / 16, 0, 1);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, 400); ctx.clip();
      drawPortrait('lightweight', -200 + 430 * slide, 400, 1.55, gt, 1);
      const oid = L.id, os = { zangief: 1.35, chicken: 1.5, sharks: 1.6, boneshaker: 1.3, akuma: 1.5 }[oid];
      drawPortrait(oid, W + 200 - 430 * slide, 400 + (oid === 'sharks' ? 40 : 0), os, gt, -1);
      ctx.restore();
      sfText('VS', W / 2, 200, 120, '#ffffff', '#ffb000');
      outlineText('LIGHTWEIGHT', 230, 420, 32, '#fff');
      outlineText(DEFS[oid].name, 730, 420, 32, '#fff');
      outlineText(DEFS[oid].title, 730, 452, 18, '#ffd000');
      outlineText(`STAGE ${G.stage + 1}/5 · ${L.place}`, 230, 452, 18, '#7ef');
      if (G.t > 30) {
        ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 474, W, 66);
        outlineText(L.intro.join(' '), W / 2, 492, 17, '#ccc');
        outlineText(L.quote, W / 2, 520, 20, '#fff');
      }
      // ladder
      LADDER.forEach((l, i) => {
        const x = 330 + i * 75, y = 26;
        ctx.fillStyle = i < G.stage ? '#3a3' : i === G.stage ? (gt % 20 < 10 ? '#fd0' : '#a80') : '#333';
        ctx.fillRect(x - 32, y - 14, 64, 28);
        outlineText(i < G.stage ? 'KO' : DEFS[l.id].name.slice(0, 5), x, y, 12, '#fff');
      });
      break;
    }
    case 'fight': drawFight(G.match, gt); if (G.paused) drawPause(); break;
    case 'winquote': {
      const L = LADDER[G.stage];
      drawStage(300, gt, 0.6);
      drawPortrait('lightweight', 250, 480, 1.7, gt, 1);
      ctx.fillStyle = 'rgba(0,0,30,0.8)'; ctx.fillRect(440, 150, 480, 220);
      ctx.strokeStyle = '#ffd000'; ctx.lineWidth = 3; ctx.strokeRect(440, 150, 480, 220);
      outlineText('WINNER', 680, 190, 34, '#ffd000');
      wrap(L.win, 680, 250, 440, 26, '#fff');
      outlineText(`SCORE ${G.score}`, 680, 340, 20, '#7ef');
      if (G.t > 40 && gt % 60 < 40) outlineText('TAP TO CONTINUE', W / 2, 510, 20, '#aaa');
      break;
    }
    case 'gameover': sfText('GAME OVER', W / 2, H / 2, 100, '#ffffff', '#ff3030'); outlineText('LAST CALL.', W / 2, H / 2 + 80, 26, '#aaa'); break;
    case 'ending': {
      drawStage(300, gt, 0.45);
      if (gt % 3 === 0) parts.push({ k: 'foam', x: R(0, W), y: -10, vx: R(-1, 1), vy: R(1, 3), life: 200, max: 200, c: ['#ffd000', '#ff3040', '#40ff70', '#fff'][gt % 4], r: R(3, 6) });
      stepParts(); drawParts(0);
      spr('sh_title', 70, 70, 0.22);
      ctx.save(); ctx.translate(200, 500); ctx.scale(1.4, 1.4);
      drawLW({ face: 1, t: 0, anim: 'win', mv: null, vy: 0 }, 0, 0, gt); ctx.restore();
      // crown
      ctx.fillStyle = '#ffd000'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      const cy = 166 - Math.abs(Math.sin(gt / 7)) * 14;
      ctx.beginPath(); ctx.moveTo(170, cy); ctx.lineTo(176, cy - 30); ctx.lineTo(190, cy - 12); ctx.lineTo(200, cy - 36); ctx.lineTo(210, cy - 12); ctx.lineTo(224, cy - 30); ctx.lineTo(230, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
      const sc = Math.min(G.t * 0.6, 9999);
      ctx.save(); ctx.beginPath(); ctx.rect(380, 20, 570, 500); ctx.clip();
      const lines = [...ENDING_TEXT, '', '', 'SHARKS FIGHTER', 'BEERMAS 2026 EDITION', '', 'STARRING', 'LIGHTWEIGHT (MASCOT LIGHT LAGER)', '',
        'WITH', 'ZANGIEF · WING NIGHT · SHARKS', 'BONESHAKER · AKUMA', '', 'AND FOURTEEN STRONG, COOL BEERS', 'WHO NEVER STOOD A CHANCE', '', 'FILMED ON LOCATION AT', 'SHARKS CLUB & GRILL', '', 'NO DRAUGHT LINES WERE CLEANED', 'IN THE MAKING OF THIS GAME', '', `FINAL SCORE ${G.score}`, '', 'HAPPY BEERMAS IV,', 'FELLOWSHIP OF THE WINGS!', '', 'THANK YOU FOR PLAYING'];
      lines.forEach((l, i) => {
        const y = 540 + i * 38 - sc;
        if (y > -20 && y < 560) outlineText(l, 665, y, l === l.toUpperCase() && l.length < 30 ? 26 : 22, l.includes('LIGHTWEIGHT') || l.includes('HISTORY') ? '#ffd000' : '#fff');
      });
      ctx.restore();
      if (G.t > 300 && gt % 60 < 40) outlineText('TAP FOR YOUR SCORE', 665, 520, 16, '#aaa');
      break;
    }
  }
  if (G.scene !== 'summary') drawToasts();
}
function wrap(text, x, y, maxW, size, color) {
  ctx.font = `900 ${size}px ${FONT}`;
  const words = text.split(' '); let line = '', yy = y;
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { outlineText(line, x, yy, size, color); line = w; yy += size * 1.3; }
    else line = t;
  }
  if (line) outlineText(line, x, yy, size, color);
}
const QUIT_Y = 462;
function drawPause() {
  ctx.fillStyle = 'rgba(0,0,0,0.78)'; ctx.fillRect(0, 0, W, H);
  sfText('PAUSED', W / 2, 70, 60);
  const L = [
    ['MOVE', 'stick / arrows · hold BACK to block (crouch-block lows)'],
    ['ATTACK', 'keep tapping: 5-hit auto-combo, ends in a knockdown'],
    ['DOWN + ATTACK', 'keep tapping: 4-hit crouch combo, all low, ends in a sweep'],
    ['ATTACK in the air', 'jump kick (block it standing)'],
    ['SPECIAL', 'PLATE TOSS — a 45 lb fireball'],
    ['UP + SPECIAL', 'SHORYUKEN: flaming uppercut (anti-air, invincible start)'],
    ['DOWN + SPECIAL', 'BARBELL CYCLONE spinning tatsu'],
    ['SPECIAL (IN THE AIR)', 'AIR CYCLONE: a tatsu in mid-air, once per jump'],
    ['THROW (close-ish)', 'OVERHEAD PRESS: long reach, beats blocking'],
    ['SUPER (when the meter is full)', 'LIGHT WEIGHT BABY!'],
    ['', 'Specials cancel out of any normal that hits.'],
    ['KEYS', 'WASD · J attack · K special · H throw · L super · M mute · F full screen'],
  ];
  L.forEach(([a, b], i) => { outlineText(a, 330, 122 + i * 29, 16, '#ffd000', 'right'); outlineText(b, 345, 122 + i * 29, 16, '#fff', 'left'); });
  ctx.fillStyle = '#600'; ctx.fillRect(W / 2 - 120, QUIT_Y - 22, 240, 44); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - 120, QUIT_Y - 22, 240, 44);
  outlineText('QUIT TO TITLE', W / 2, QUIT_Y, 20, '#fff');
  outlineText('TAP ANYWHERE ELSE TO RESUME', W / 2, 516, 16, '#7ef');
}

// ============================================================ touch controls overlay (screen space)
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
const fsSupported = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
function toggleFs() {
  try {
    if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else {
      const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
      const pr = rq && rq.call(el, { navigationUI: 'hide' });
      if (pr && pr.then) pr.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
    }
  } catch (e) { /* not allowed here */ }
}
const onFs = (x, y) => layout.fs && Math.hypot(x - layout.fs.x, y - layout.fs.y) < layout.fs.r * 1.6;
function drawFsButton(B) {
  const { x, y } = B, a = 6, b = 11, inn = !!fsEl();
  ctx.save(); ctx.globalAlpha = 0.6; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill();
  ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    // outward corners to go full screen, inward corners to leave it
    const cx = x + sx * (inn ? a : b), cy = y + sy * (inn ? a : b), d = inn ? 1 : -1;
    ctx.moveTo(cx + sx * d * 5, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * d * 5);
  }
  ctx.stroke(); ctx.restore();
}
function drawControls(sw, sh) {
  const R0 = Math.min(sh * 0.12, sw * 0.08, 72);
  layout.sw = sw; layout.stickR = R0 * 1.1;
  layout.a = { x: sw - R0 * 2.95, y: sh - R0 * 1.3, r: R0 };
  layout.s = { x: sw - R0 * 1.3, y: sh - R0 * 2.8, r: R0 * 0.88 };
  layout.t = { x: sw - R0 * 1.0, y: sh - R0 * 1.0, r: R0 * 0.72 };
  layout.x = { x: sw - R0 * 3.3, y: sh - R0 * 3.45, r: R0 * 0.7 };
  layout.pause = G.scene === 'fight' ? { x: sw / 2, y: sh - 22, r: 16 } : null;
  // full screen: next to pause in a fight, bottom-left everywhere else
  layout.fs = fsSupported() ? (G.scene === 'fight' ? { x: sw / 2 - 44, y: sh - 22, r: 16 } : { x: 26, y: sh - 26, r: 16 }) : null;
  if (layout.fs && !(sh > sw && touchMode)) drawFsButton(layout.fs);
  const m = G.match;
  layout.superOn = G.scene === 'fight' && m && m.p[0].meter >= METER_MAX;
  if (G.scene === 'fight') {
    // pause
    ctx.globalAlpha = 0.6; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(layout.pause.x, layout.pause.y, 16, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(layout.pause.x - 6, layout.pause.y - 7, 4, 14); ctx.fillRect(layout.pause.x + 2, layout.pause.y - 7, 4, 14);
    ctx.globalAlpha = 1;
  }
  if (G.scene !== 'fight') return;
  const pc = !touchMode;   // on a computer the buttons are a legend: they show which key does what
  if (pc) { keycap(layout.pause.x + 34, layout.pause.y, 'P', 13, keys.has('pause')); }
  const pr = layout.pressed || {};
  const btn = (B, label, sub, col, k, key) => {
    const held = [...touches.values()].some(T => T.role === k) || pr[k] > 0 || (pc && keys.has(k));
    ctx.globalAlpha = held ? 0.85 : pc ? 0.35 : 0.45;
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(B.x, B.y, B.r * (held ? 0.92 : 1), 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    ctx.globalAlpha = 1;
    if (pc) {
      outlineText(label, B.x, B.y - B.r * 0.36, B.r * 0.25, '#fff');
      keycap(B.x, B.y + B.r * 0.1, key, B.r * 0.42, held);
      if (sub) outlineText(sub, B.x, B.y + B.r * 0.62, B.r * 0.15, '#fff');
    } else {
      outlineText(label, B.x, B.y - (sub ? 6 : 0), B.r * 0.3, '#fff');
      if (sub) outlineText(sub, B.x, B.y + B.r * 0.3, B.r * 0.17, '#fff');
    }
  };
  for (const k in pr) pr[k]--;
  btn(layout.a, 'ATTACK', pc ? 'combo' : 'combo', '#d22', 'a', 'J');
  btn(layout.s, 'SPECIAL', pc ? 'W+K upper · S+K tatsu' : '↑ upper ↓ tatsu', '#25c', 's', 'K');
  btn(layout.t, 'THROW', '', '#a6a', 't', 'H');
  if (layout.superOn) { ctx.save(); ctx.shadowColor = '#ff0'; ctx.shadowBlur = 20 + Math.sin(G.gt / 4) * 10; btn(layout.x, 'SUPER', '', `hsl(${(G.gt * 8) % 360},90%,50%)`, 'x', 'L'); ctx.restore(); }
  if (pc) {
    // WASD cluster where the thumb stick would be
    const k = R0 * 0.46, cx = R0 * 2.1, cy = sh - R0 * 2.0;
    keycap(cx, cy - k * 1.15, 'W', k, keys.has('u'));
    keycap(cx - k * 1.15, cy, 'A', k, keys.has('l'));
    keycap(cx, cy, 'S', k, keys.has('d'));
    keycap(cx + k * 1.15, cy, 'D', k, keys.has('r'));
    outlineText('MOVE · hold back to block', cx, cy + k * 1.1, k * 0.36, '#fff');
    return;
  }
  // stick
  const bx = stick.on ? stick.ox : R0 * 2.1, by = stick.on ? stick.oy : sh - R0 * 2.0;
  ctx.globalAlpha = stick.on ? 0.5 : 0.25;
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(bx, by, layout.stickR, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  ctx.globalAlpha = stick.on ? 0.9 : 0.4;
  let kx = bx, ky = by;
  if (stick.on) { const dx = stick.x - bx, dy = stick.y - by, d = Math.hypot(dx, dy), mx = layout.stickR * 0.7; kx = bx + (d > mx ? dx / d * mx : dx); ky = by + (d > mx ? dy / d * mx : dy); }
  ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.arc(kx, ky, layout.stickR * 0.45, 0, 7); ctx.fill();
  ctx.globalAlpha = 1;
}

function keycap(x, y, label, size, down) {
  const w = Math.max(size, label.length * size * 0.62), h = size;
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = down ? '#ffd000' : '#f4f4f4';
  ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - h / 2 + (down ? 2 : 0), w, h, size * 0.18) : ctx.rect(x - w / 2, y - h / 2, w, h);
  ctx.fill(); ctx.stroke();
  if (!down) { ctx.fillStyle = '#999'; ctx.fillRect(x - w / 2 + 2, y + h / 2 - 3, w - 4, 3); }
  ctx.font = `900 ${size * 0.62}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111'; ctx.fillText(label, x, y + (down ? 2 : 0));
  ctx.restore();
}

// ============================================================ main loop
let last = 0, acc = 0, dpr = 1, sw = 0, sh = 0;
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  sw = innerWidth; sh = innerHeight;
  cv.width = Math.round(sw * dpr); cv.height = Math.round(sh * dpr);
  cv.style.width = sw + 'px'; cv.style.height = sh + 'px';
}
addEventListener('resize', resize); resize();
// pause menu: tapping QUIT area
cv.addEventListener('click', () => {});

function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(100, ts - (last || ts)); last = ts;
  acc += dt;
  let n = 0;
  while (acc >= 1000 / 60 && n < 4) {
    const [inp, ui] = readInput();
    if (!(sh > sw && touchMode)) updateScene(inp, ui);
    acc -= 1000 / 60; n++;
  }
  if (acc > 1000 / 60) acc = 0;
  render();
}
function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, sw, sh);
  const s = Math.min(sw / W, sh / H);
  const ox = (sw - W * s) / 2, oy = (sh - H * s) / 2;
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  drawScene();
  ctx.restore();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawControls(sw, sh);
  if (sh > sw && touchMode) {
    ctx.fillStyle = 'rgba(0,0,0,0.88)'; ctx.fillRect(0, 0, sw, sh);
    ctx.save(); ctx.translate(sw / 2, sh / 2);
    ctx.font = `900 22px ${FONT}`; ctx.fillStyle = '#ffd000'; ctx.textAlign = 'center';
    ctx.fillText('ROTATE YOUR PHONE', 0, -10);
    ctx.fillStyle = '#fff'; ctx.font = `700 15px ${FONT}`; ctx.fillText('Sharks Fighter is played sideways', 0, 20);
    ctx.restore();
  }
}
requestAnimationFrame(frame);
window.__render = render;
window.__G = G; window.__AU = AU; // for debugging/tests
window.__stage = (i, diff = 'easy') => { audioWake(); if (!G.st) newRun(diff); G.stage = i; go('vs'); };
window.__scene = (name, diff = 'easy') => { if (!G.st) newRun(diff); go(name); };
// step the game by hand (debugging in a throttled/background tab)
window.__tick = n => { for (let i = 0; i < n; i++) { const [inp, ui] = readInput(); updateScene(inp, ui); } };
})();
