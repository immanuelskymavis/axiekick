// SHARKS FIGHTER — fight simulation. Pure and deterministic: no DOM, no clock,
// randomness only through the seeded rng on the match. Runs in node for tests.
'use strict';

const W = 960, H = 540, WORLD = 1240, FLOOR = 462, GRAV = 0.8;
const TICK = 50;                  // frames per timer "second" (SF2's clock runs fast)
const ROUND_TIME = 99, METER_MAX = 1000, CAN_POP = 50, SUPER_CINE = 78;

function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ---------------------------------------------------------------- move data
// box: [forward offset from body centre, height above feet, width, height]
// st/ac/rc: startup, active, recovery frames.  dmg is out of ~1000 hp.
function mv(o) {
  return Object.assign({ st: 5, ac: 3, rc: 10, dmg: 0, hs: 16, bs: 10, push: 5, box: null }, o);
}
// Every fighter gets the same 5-hit auto-combo chain: jab > jab2 > strong > kick > finisher,
// plus a generic throw (THROW button). Fighters override any of it in their extras.
const N = (jab, strong, kick, sweep, jkick) => ({
  jab: mv(Object.assign({ sfx: 'hitL', lvl: 1 }, jab, { chain: 'jab2' })),
  jab2: mv(Object.assign({ sfx: 'hitL', lvl: 1 }, jab, { dmg: jab.dmg + 4, chain: 'strong' })),
  strong: mv(Object.assign({ chain: 'kick', sfx: 'hitM', lvl: 2 }, strong)),
  kick: mv(Object.assign({ chain: 'fin', sfx: 'hitM', lvl: 2 }, kick)),
  fin: mv({ st: 9, ac: 5, rc: 22, dmg: Math.round(kick.dmg * 1.2), hs: 28, bs: 16, push: 12, kd: true,
    sfx: 'hitH', lvl: 3, box: strong.box }),
  throw: mv({ st: 3, ac: 3, rc: 24, throw: true, range: 96, dmg: 90, slam: 120, name: 'THROW' }),
  sweep: mv(Object.assign({ low: true, kd: true, sfx: 'hitM', lvl: 2 }, sweep)),
  jkick: mv(Object.assign({ high: true, air: true, sfx: 'hitM', lvl: 2 }, jkick)),
});

const DEFS = {
  lightweight: {
    name: 'LIGHTWEIGHT', title: 'THE 4% HERO', hp: 760, walk: 3.7, back: 3.0, jumpV: 15.5, jumpX: 4.6,
    w: 74, h: 200, ch: 128,
    moves: Object.assign(N(
      { st: 4, ac: 3, rc: 8, dmg: 30, hs: 15, bs: 10, push: 4, dash: 3, box: [18, 70, 92, 60] },
      { st: 6, ac: 4, rc: 13, dmg: 48, hs: 19, bs: 13, push: 6, dash: 4, box: [10, 60, 130, 80] },
      { st: 8, ac: 5, rc: 18, dmg: 68, hs: 22, bs: 15, push: 10, dash: 4.5, box: [15, 4, 126, 90] },
      { st: 6, ac: 4, rc: 20, dmg: 55, box: [15, 0, 122, 40] },
      { st: 4, ac: 14, rc: 0, dmg: 62, box: [5, 0, 98, 95] }), {
      // the stand combo travels: every hit lunges in, the finisher is a leaping barbell slam
      fin: mv({ st: 8, ac: 14, rc: 20, dmg: 82, hs: 28, bs: 16, push: 12, kd: true, rise: 8, dash: 5.5,
        box: [0, -40, 132, 180], sfx: 'hitH', lvl: 3, say: 'YEAH BUDDY!' }),
      // DOWN + ATTACK, keep tapping: crouch jab > crouch jab > shin kick > sweep. All of it hits low.
      cjab: mv({ st: 4, ac: 3, rc: 8, dmg: 26, hs: 15, bs: 10, push: 3, dash: 2.5, low: true, crouch: true, chain: 'cjab2',
        box: [16, 20, 96, 50], sfx: 'hitL', lvl: 1 }),
      cjab2: mv({ st: 5, ac: 3, rc: 9, dmg: 30, hs: 16, bs: 10, push: 3, dash: 3, low: true, crouch: true, chain: 'clow',
        box: [16, 20, 104, 50], sfx: 'hitL', lvl: 1 }),
      clow: mv({ st: 6, ac: 4, rc: 14, dmg: 44, hs: 20, bs: 12, push: 5, dash: 3.5, low: true, crouch: true, chain: 'sweep',
        box: [15, 0, 128, 36], sfx: 'hitM', lvl: 2 }),
      sweep: mv({ st: 7, ac: 6, rc: 20, dmg: 58, low: true, kd: true, crouch: true, dash: 4, box: [15, 0, 138, 40],
        sfx: 'hitM', lvl: 2 }),
      // OVERHEAD PRESS: long reach, beats blocking, lifts them over his head for two reps, then over the shoulder
      throw: mv({ st: 3, ac: 3, rc: 24, throw: true, press: true, range: 150, dmg: 110, slam: 150, name: 'OVERHEAD PRESS',
        say: 'OVERHEAD PRESS!' }),
      tatsu: mv({ st: 6, ac: 30, rc: 16, dmg: 24, hs: 18, multi: 8, dash: 4.2, rise: 5, kd: 'last', both: true, special: true,
        box: [0, 70, 98, 70], name: 'BARBELL CYCLONE', say: 'BARBELL CYCLONE!', sfx: 'hitM', lvl: 2 }),
      // SPECIAL in the air: an air Barbell Cyclone. Hangs in the air while it spins, ends on landing.
      atatsu: mv({ st: 4, ac: 24, rc: 8, dmg: 20, hs: 16, multi: 7, dash: 4.4, hover: 0.12, airMove: true, high: true,
        kd: 'last', both: true, special: true, anim: 'tatsu',
        box: [0, 50, 98, 80], name: 'AIR CYCLONE', say: 'BARBELL CYCLONE!', sfx: 'hitM', lvl: 2 }),
      fb: mv({ st: 12, ac: 1, rc: 26, special: true, name: 'PLATE TOSS', sfx: 'fb',
        proj: { spr: 'plate', vx: 8.2, y: 112, w: 44, h: 66, dmg: 66, hs: 20, bs: 14, spin: 0.35 } }),
      dp: mv({ st: 3, ac: 14, rc: 26, dmg: 112, hs: 30, kd: true, special: true, rise: 16, dash: 3.6, inv: [0, 9],
        box: [-10, 40, 92, 200], sfx: 'fire', say: 'SHORYUKEN!', name: 'SHORYUKEN', fire: true, lvl: 3 }),
      super: mv({ st: 8, ac: 44, rc: 22, dmg: 52, hs: 24, multi: 7, dash: 8.5, kd: 'last', special: true,
        box: [0, 20, 112, 160], name: 'LIGHT WEIGHT BABY!', say: 'LIGHT WEIGHT BABY!', sfx: 'hitH', lvl: 3 }),
    }),
  },
  zangief: {
    name: 'ZANGIEF', title: 'THE RED CYCLONE', hp: 780, walk: 2.5, back: 2.1, jumpV: 13.5, jumpX: 3.4,
    w: 84, h: 192, ch: 126,
    moves: Object.assign(N(
      { st: 5, ac: 3, rc: 10, dmg: 35, hs: 15, bs: 10, box: [24, 100, 86, 52] },
      { st: 8, ac: 4, rc: 16, dmg: 62, hs: 19, bs: 13, push: 7, box: [12, 80, 124, 74] },
      { st: 10, ac: 5, rc: 20, dmg: 78, hs: 22, bs: 15, push: 10, box: [18, 10, 118, 82] },
      { st: 8, ac: 5, rc: 22, dmg: 60, box: [20, 0, 122, 40] },
      { st: 5, ac: 14, rc: 0, dmg: 74, box: [-20, -10, 120, 100] }), {
      dp: mv({ st: 6, ac: 36, rc: 18, dmg: 36, hs: 18, multi: 9, dash: 2.4, kd: 'last', both: true, projInv: true,
        special: true, box: [0, 90, 138, 70], name: 'DOUBLE LARIAT', say: 'DOUBLE LARIAT!', sfx: 'hitM', lvl: 2 }),
      tatsu: mv({ st: 7, ac: 32, rc: 18, dmg: 24, hs: 18, multi: 9, dash: 3.4, kd: 'last', both: true, special: true,
        box: [0, 80, 130, 70], name: 'SIBERIAN SPIN', sfx: 'hitM', lvl: 2 }),
      throw: mv({ st: 3, ac: 3, rc: 30, throw: true, range: 104, dmg: 170, slam: 190, special: true,
        name: 'SPINNING PILEDRIVER', say: 'SPINNING PILEDRIVER!' }),
    }),
  },
  chicken: {
    name: 'WING NIGHT', title: 'THE ONE THAT GOT AWAY', hp: 520, walk: 4.6, back: 4.0, jumpV: 16, jumpX: 5.6,
    w: 96, h: 180, ch: 132,
    moves: Object.assign(N(
      { st: 3, ac: 3, rc: 8, dmg: 24, hs: 14, bs: 9, box: [16, 40, 88, 64] },
      { st: 5, ac: 4, rc: 12, dmg: 40, hs: 17, bs: 11, box: [6, 26, 112, 90] },
      { st: 6, ac: 6, rc: 16, dmg: 52, low: true, box: [12, 0, 122, 48] },
      { st: 6, ac: 6, rc: 16, dmg: 50, box: [12, 0, 122, 48] },
      { st: 3, ac: 18, rc: 0, dmg: 52, box: [0, -10, 100, 92] }), {
      tatsu: mv({ st: 5, ac: 28, rc: 16, dmg: 20, hs: 16, multi: 7, dash: 5, rise: 7, kd: 'last', both: true, special: true,
        box: [0, 20, 96, 100], name: 'WING TORNADO', sfx: 'hitL', lvl: 2 }),
      fb: mv({ st: 10, ac: 1, rc: 22, special: true, name: 'EGG TOSS', sfx: 'bawk', say: 'EGG TOSS!',
        proj: { spr: 'egg', vx: 6.2, vy: 8, grav: 0.34, y: 90, w: 26, h: 32, dmg: 48, hs: 18, bs: 12 } }),
      dp: mv({ st: 2, ac: 18, rc: 22, dmg: 28, hs: 16, multi: 6, rise: 14, kd: 'last', special: true, inv: [0, 6],
        box: [-10, 20, 100, 150], name: 'FLUTTER FURY', say: 'FLUTTER FURY!', sfx: 'hitL', lvl: 2 }),
      super: mv({ st: 8, ac: 40, rc: 22, dmg: 40, hs: 20, multi: 6, dash: 9.5, kd: 'last', special: true,
        box: [0, 0, 120, 125], name: 'FLOCK FRENZY', say: 'FLOCK FRENZY!', sfx: 'hitM', lvl: 2 }),
    }),
  },
  sharks: {
    name: 'SHARKS', title: 'SPIRIT OF THE CLUB & GRILL', hp: 640, walk: 3.4, back: 3.0, jumpV: 14.5, jumpX: 4.2,
    w: 130, h: 180, ch: 140, float: true,
    moves: Object.assign(N(
      { st: 5, ac: 4, rc: 10, dmg: 34, hs: 15, bs: 10, box: [30, 60, 90, 90], sfx: 'chomp' },
      { st: 7, ac: 4, rc: 15, dmg: 54, hs: 19, bs: 13, push: 7, box: [20, 40, 120, 110] },
      { st: 9, ac: 8, rc: 18, dmg: 68, hs: 22, both: true, box: [0, 0, 132, 92] },
      { st: 9, ac: 8, rc: 18, dmg: 62, both: true, box: [0, 0, 132, 50] },
      { st: 4, ac: 16, rc: 0, dmg: 64, box: [0, -10, 112, 112], sfx: 'chomp' }), {
      tatsu: mv({ st: 6, ac: 30, rc: 16, dmg: 22, hs: 18, multi: 8, dash: 4.5, kd: 'last', both: true, special: true,
        box: [0, 10, 120, 130], name: 'WHIRLPOOL', sfx: 'chomp', lvl: 2 }),
      fb: mv({ st: 12, ac: 1, rc: 26, special: true, name: 'DIRTY DRAUGHT', say: 'DIRTY DRAUGHT', sfx: 'wave',
        proj: { spr: 'wave', vx: 6.4, y: 0, w: 64, h: 54, dmg: 60, hs: 20, bs: 14, low: true } }),
      dp: mv({ st: 4, ac: 14, rc: 26, dmg: 100, hs: 30, kd: true, rise: 15, dash: 2, inv: [0, 8], special: true,
        box: [0, 40, 104, 210], name: 'BREACH', say: 'BREACH', sfx: 'chomp', lvl: 3 }),
      super: mv({ st: 8, ac: 44, rc: 22, dmg: 50, hs: 22, multi: 7, dash: 8, kd: 'last', special: true,
        box: [0, 10, 128, 170], name: 'FEEDING FRENZY', say: 'FEEDING FRENZY', sfx: 'chomp', lvl: 3 }),
    }),
  },
  boneshaker: {
    name: 'BONESHAKER', title: '7.1% UNFILTERED IPA', hp: 900, walk: 0, back: 0, jumpV: 0, jumpX: 0,
    w: 96, h: 236, ch: 236, dummy: true, moves: {},
  },
  akuma: {
    name: 'AKUMA', title: 'MASTER OF THE FIST', hp: 720, walk: 3.9, back: 3.3, jumpV: 15.5, jumpX: 4.8,
    w: 66, h: 182, ch: 118,
    moves: Object.assign(N(
      { st: 3, ac: 3, rc: 8, dmg: 32, hs: 15, bs: 10, box: [18, 100, 86, 50] },
      { st: 6, ac: 4, rc: 13, dmg: 55, hs: 19, bs: 13, push: 6, box: [10, 80, 124, 70] },
      { st: 7, ac: 5, rc: 17, dmg: 72, hs: 22, bs: 15, push: 10, box: [15, 20, 122, 80] },
      { st: 6, ac: 4, rc: 19, dmg: 58, box: [15, 0, 126, 40] },
      { st: 4, ac: 14, rc: 0, dmg: 66, box: [5, 0, 100, 95] }), {
      fb: mv({ st: 11, ac: 1, rc: 24, special: true, name: 'GOU HADOUKEN', sfx: 'fb', say: 'GOU HADOUKEN',
        proj: { spr: 'akfb', vx: 8.8, y: 118, w: 56, h: 40, dmg: 72, hs: 21, bs: 15 } }),
      dp: mv({ st: 3, ac: 14, rc: 26, dmg: 122, hs: 30, kd: true, rise: 17, dash: 3.6, inv: [0, 9], special: true,
        box: [-10, 40, 92, 200], name: 'GOU SHORYUKEN', sfx: 'hitH', say: 'SHORYUKEN', lvl: 3 }),
      tatsu: mv({ st: 6, ac: 30, rc: 16, dmg: 25, hs: 18, multi: 8, dash: 4.6, rise: 6, kd: 'last', both: true, special: true,
        box: [0, 80, 100, 62], name: 'TATSUMAKI ZANKUKYAKU', say: 'TATSUMAKI!', sfx: 'hitM', lvl: 2 }),
      tele: mv({ st: 0, ac: 26, rc: 6, inv: [0, 32], tele: true, name: 'ASHURA SENKU' }),
      super: mv({ st: 12, ac: 44, rc: 34, dash: 6.5, shun: true, dmg: 260, special: true,
        box: [0, 0, 70, 200], name: 'SHUN GOKU SATSU', say: 'SHUN GOKU SATSU' }),
    }),
  },
};

// ---------------------------------------------------------------- match
function newFighter(id, idx, x, face) {
  const d = DEFS[id];
  return {
    id, def: d, idx, x, y: 0, vx: 0, vy: 0, face, hp: d.hp, dhp: d.hp, st: 'idle', t: 0,
    mv: null, mvName: '', hitCount: 0, lastHitT: -99, connected: false, inv: 0, stun: 0,
    meter: 0, combo: 0, crouch: false, blockHold: false, buf: { a: 0, s: 0, x: 0, t: 0 },
    flash: 0, wins: 0, ai: null, anim: 'idle', at: 0, kdT: 0, projs: 0, spin: 0, perfect: true,
  };
}

function newMatch(p1, p2, opts = {}) {
  const m = {
    p: [newFighter(p1, 0, WORLD / 2 - 160, 1), newFighter(p2, 1, WORLD / 2 + 160, -1)],
    proj: [], ev: [], rng: makeRng(opts.seed || 1), round: 1, frame: 0,
    timer: ROUND_TIME * TICK, phase: 'intro', pt: 0, freeze: 0, slow: 0, flash: null, cine: null,
    bonus: !!DEFS[p2].dummy, winner: -1, roundWinner: -1, camX: WORLD / 2 - W / 2, shake: 0,
    winsNeeded: DEFS[p2].dummy ? 1 : (opts.winsNeeded || 2), timeLimit: DEFS[p2].dummy ? 30 : ROUND_TIME,
    aiLevel: opts.aiLevel || {},
    hurt: opts.hurt || 1,          // EASY/HARD: multiplier on damage P1 takes
  };
  m.timer = m.timeLimit * TICK;
  if (m.bonus) { m.p[0].x = WORLD / 2 - 220; m.p[1].x = WORLD / 2 + 60; }
  return m;
}

function resetRound(m) {
  const [a, b] = m.p;
  for (const p of m.p) {
    Object.assign(p, { y: 0, vx: 0, vy: 0, hp: p.def.hp, dhp: p.def.hp, st: 'idle', t: 0, mv: null, inv: 0,
      stun: 0, combo: 0, crouch: false, flash: 0, ai: null, anim: 'idle', at: 0, perfect: true, spin: 0 });
  }
  a.x = WORLD / 2 - 160; b.x = WORLD / 2 + 160; a.face = 1; b.face = -1;
  m.proj = []; m.timer = m.timeLimit * TICK; m.phase = 'intro'; m.pt = 0; m.cine = null; m.flash = null;
  m.camX = WORLD / 2 - W / 2;
}

const emit = (m, e) => m.ev.push(e);
const NEUTRAL = new Set(['idle', 'walk', 'crouch', 'land', 'block']);
const isNeutral = p => NEUTRAL.has(p.st) && p.st !== 'block';

function hurtbox(p) {
  if (p.def.dummy) return [p.x - p.def.w / 2, 0, p.def.w, p.def.h];
  const h = p.crouch ? p.def.ch : p.def.h;
  const fy = p.def.float ? 18 : 0;
  return [p.x - p.def.w / 2, p.y + fy, p.def.w, h - fy];
}
function hitRect(p, box, face) {
  const [fx, y, w, h] = box;
  const x = face > 0 ? p.x + fx : p.x - fx - w;
  return [x, p.y + y, w, h];
}
const overlap = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

function startMove(m, p, name) {
  const move = p.def.moves[name];
  if (!move) return false;
  if (name === 'super') {
    if (p.meter < METER_MAX) return false;
    p.meter = 0;
    m.freeze = SUPER_CINE; m.flash = { who: p.idx, name: move.name, t: SUPER_CINE, id: p.id };
    emit(m, { type: 'super', who: p.idx, name: move.name });
  }
  p.st = 'move'; p.mv = move; p.mvName = name; p.t = 0; p.connected = false; p.hitCount = 0; p.lastHitT = -99;
  p.crouch = !!move.crouch;
  if (move.special && name !== 'super') p.meter = Math.min(METER_MAX, p.meter + 90);
  if (move.say && !move.throw) emit(m, { type: 'say', text: move.say, who: p.idx });
  if (move.name && name !== 'super' && !move.throw) emit(m, { type: 'special', who: p.idx, name: move.name });
  emit(m, { type: 'sfx', name: move.proj || move.tele ? 'whoosh' : 'whiff', who: p.idx });
  return true;
}

function faceFoe(p, foe) {
  if (p.def.dummy) return;
  if (Math.abs(foe.x - p.x) > 4) p.face = foe.x > p.x ? 1 : -1;
}

// ------------------------------------------------------------ per-player input
function control(m, p, foe, inp) {
  const fwd = p.face > 0 ? inp.r : inp.l;
  const back = p.face > 0 ? inp.l : inp.r;
  // input buffers: a press stays live for 8 frames
  for (const k of ['a', 's', 'x', 't']) p.buf[k] = inp[k] ? 8 : Math.max(0, p.buf[k] - 1);
  p.blockHold = !!back && !p.def.dummy;
  if (p.st !== 'air' && p.st !== 'move') p.airSp = false;
  if (p.def.dummy) { p.st = p.st === 'hit' ? 'hit' : 'idle'; return; }

  if (p.st === 'move') {
    const mvv = p.mv;
    // auto-combo: chain into the next normal once this one has connected
    if (p.connected && p.t >= mvv.st && p.buf.a && mvv.chain) {
      p.buf.a = 0; startMove(m, p, mvv.chain); return;
    }
    // special cancel off any connected normal
    if (p.connected && !mvv.special && p.t >= mvv.st && (p.buf.s || (p.buf.x && p.meter >= METER_MAX))) {
      const name = p.buf.x && p.meter >= METER_MAX ? 'super' : (inp.u ? 'dp' : inp.d ? 'tatsu' : 'fb');
      p.buf.s = p.buf.x = 0;
      if (p.def.moves[name]) { startMove(m, p, name); return; }
    }
    return;
  }
  if (p.st === 'air') {
    // SPECIAL in the air: air tatsu, once per jump
    if (p.buf.s && !p.airSp && p.def.moves.atatsu) {
      p.buf.s = 0; p.airSp = true; p.mvT = 0;
      const vy = p.vy;
      startMove(m, p, 'atatsu'); p.vy = Math.max(1.5, Math.min(vy, 3)); return;
    }
    if (p.buf.a && !p.mv) { p.buf.a = 0; p.mv = p.def.moves.jkick; p.mvName = 'jkick'; p.mvT = 0; p.connected = false;
      p.hitCount = 0; emit(m, { type: 'sfx', name: 'whiff' }); }
    return;
  }
  if (!isNeutral(p) && p.st !== 'prejump') return;
  if (p.st === 'prejump') return;

  if (inp.tele && p.def.moves.tele) { startMove(m, p, 'tele'); return; }
  if (p.buf.x && p.meter >= METER_MAX && p.def.moves.super) { p.buf.x = 0; startMove(m, p, 'super'); return; }
  if (p.buf.t && p.def.moves.throw) { p.buf.t = 0; startMove(m, p, 'throw'); return; }
  if (p.buf.s) {
    p.buf.s = 0;
    let name = inp.u ? 'dp' : inp.d ? 'tatsu' : 'fb';
    if (!p.def.moves[name]) name = p.def.moves.dp ? 'dp' : null;
    if (name && startMove(m, p, name)) return;
  }
  if (p.buf.a) {
    p.buf.a = 0;
    startMove(m, p, inp.d ? (p.def.moves.cjab ? 'cjab' : 'sweep') : 'jab'); return;
  }
  if (inp.u) {
    p.st = 'prejump'; p.t = 0; p.crouch = false;
    p.jdir = fwd ? 1 : back ? -1 : 0; return;
  }
  if (inp.d) { p.st = 'crouch'; p.crouch = true; p.vx = 0; return; }
  p.crouch = false;
  if (fwd) { p.st = 'walk'; p.vx = p.def.walk * p.face; }
  else if (back) { p.st = 'walk'; p.vx = -p.def.back * p.face; }
  else { p.st = 'idle'; p.vx = 0; }
}

// ------------------------------------------------------------ physics / timelines
function advance(m, p, foe) {
  p.t++;
  if (p.inv > 0) p.inv--;
  if (p.flash > 0) p.flash--;
  const air = () => {
    p.vy -= GRAV; p.y += p.vy; p.x += p.vx;
    if (p.y <= 0) { p.y = 0; p.vy = 0; return true; }
    return false;
  };
  switch (p.st) {
    case 'prejump':
      if (p.t >= 4) { p.st = 'air'; p.t = 0; p.vy = p.def.jumpV; p.vx = p.jdir * p.def.jumpX * p.face; p.mv = null; }
      break;
    case 'air':
      if (p.mv) {
        p.mvT = (p.mvT || 0) + 1;
      }
      if (air()) { p.st = 'land'; p.t = 0; p.vx = 0; p.mv = null; p.mvT = 0; emit(m, { type: 'land', who: p.idx }); }
      break;
    case 'land': if (p.t >= 4) p.st = 'idle'; break;
    case 'move': {
      const v = p.mv;
      if (v.inv && p.t >= v.inv[0] && p.t <= v.inv[1]) p.inv = 2;
      if (v.rise && p.t === v.st) { p.vy = v.rise; p.y = 0.1; }
      if (p.y > 0 || p.vy > 0) {
        p.vy -= GRAV * (v.hover && p.t < v.st + v.ac ? v.hover : 1); p.y += p.vy;
        p.x += (v.dash || 0) * p.face * (p.t < v.st + v.ac ? 1 : 0.3);
        if (p.y <= 0) {
          p.y = 0; p.vy = 0;
          if (v.airMove) { p.st = 'land'; p.t = 0; p.mv = null; p.vx = 0; emit(m, { type: 'land', who: p.idx }); break; }
        }
      } else if (v.dash && p.t >= v.st && p.t < v.st + v.ac) {
        p.x += v.dash * p.face;
      }
      if (v.tele) {
        if (p.t === 1) { p.teleTo = foe.x + (m.rng() < 0.5 ? -1 : 1) * 130; }
        if (p.t > 4 && p.t < 22) p.x += (p.teleTo - p.x) * 0.25;
      }
      if (v.proj && p.t === v.st) spawnProj(m, p, v.proj);
      if (v.spinFace && p.t % 8 === 0) p.spin = 1 - p.spin;
      const done = p.t >= v.st + v.ac + v.rc && p.y <= 0;
      if (done) { p.st = 'idle'; p.mv = null; p.crouch = false; p.vx = 0; }
      break;
    }
    case 'hit':
      p.x += p.vx; p.vx *= 0.86;
      if (--p.stun <= 0) { p.st = 'idle'; p.combo = 0; }
      break;
    case 'block':
      p.x += p.vx; p.vx *= 0.85;
      if (--p.stun <= 0) p.st = p.crouch ? 'crouch' : 'idle';
      break;
    case 'kd':
      if (p.y > 0 || p.vy > 0) {
        p.vy -= GRAV; p.y += p.vy; p.x += p.vx;
        if (p.y <= 0) { p.y = 0; p.vy = 0; p.vx = 0; p.t = 0; p.kdT = 1; emit(m, { type: 'thud', who: p.idx }); }
      } else if (p.hp > 0) {
        p.kdT++;
        if (p.kdT > 46) { p.st = 'rise'; p.t = 0; p.inv = 22; }
      }
      break;
    case 'rise': if (p.t >= 20) { p.st = 'idle'; p.combo = 0; } break;
    case 'throwing': throwStep(m, p, foe); break;
    case 'thrown': break;
    case 'ko':
      if (p.y > 0 || p.vy > 0) {
        p.vy -= GRAV; p.y += p.vy; p.x += p.vx;
        if (p.y <= 0) { p.y = 0; p.vy = 0; p.vx = 0; emit(m, { type: 'thud', who: p.idx }); }
      }
      break;
    case 'shunEnd': if (p.t > 70) p.st = 'idle'; break;
  }
  if (p.st === 'walk' || p.st === 'idle' || p.st === 'crouch') p.x += (p.st === 'walk' ? p.vx : 0);
}

function throwStep(m, p, foe) {
  if (p.mv.press) return pressStep(m, p, foe);
  const t = p.t, v = p.mv, big = v.slam > 150, T = big ? 40 : 26;
  if (t < T) {
    const k = t / T;
    foe.y = Math.sin(Math.PI * k) * v.slam + (big ? 20 * k : 0);
    foe.x = big ? p.x + p.face * 18 : p.x + p.face * 46 * (1 - 2 * k);   // a toss lands behind you
    p.y = big ? foe.y * 0.9 : 0;
    p.spin = big ? Math.floor(t / 5) % 2 : 0;
  }
  if (t === T) {
    foe.hp = Math.max(0, foe.hp - Math.round(v.dmg * (foe.idx === 0 ? m.hurt : 1))); foe.perfect = false;
    foe.st = foe.hp <= 0 ? 'ko' : 'kd'; foe.y = 0.1; foe.vy = 4; foe.vx = (big ? 1 : -1) * p.face * 3; foe.t = 0; foe.kdT = 0;
    p.y = 0;
    m.freeze = big ? 14 : 8; m.shake = big ? 16 : 8;
    p.meter = Math.min(METER_MAX, p.meter + v.dmg * 1.1);
    emit(m, { type: 'hit', x: foe.x, y: 10, lvl: 3, who: foe.idx, sfx: 'slam', dmg: v.dmg, combo: 1, mv: 'throw' });
  }
  if (t >= T + 20) { p.st = 'idle'; p.mv = null; p.y = 0; p.spin = 0; }
}

// Lightweight's OVERHEAD PRESS: hoist (0-14), two reps overhead (14-38), hurl over the shoulder (38-56)
function pressStep(m, p, foe) {
  const t = p.t, v = p.mv, T = 56, HI = 255;
  if (t < 14) {
    const k = t / 14;
    foe.x = p.x + p.face * 60 * (1 - k); foe.y = HI * k * k;
  } else if (t < 38) {
    const rep = (t - 14) / 12;
    foe.x = p.x; foe.y = HI - Math.abs(Math.sin(rep * Math.PI)) * 40;
    if (t === 14 || t === 26) emit(m, { type: 'rep', n: t === 14 ? 1 : 2, who: p.idx });
  } else if (t < T) {
    const k = (t - 38) / (T - 38);
    foe.x = p.x - p.face * 150 * k; foe.y = HI * (1 - k) + Math.sin(Math.PI * k) * 70;
  }
  p.spin = 0;
  if (t === T) {
    const dmg = Math.round(v.dmg * (foe.idx === 0 ? m.hurt : 1));
    foe.hp = Math.max(0, foe.hp - dmg); foe.perfect = false;
    foe.st = foe.hp <= 0 ? 'ko' : 'kd'; foe.y = 0.1; foe.vy = 5; foe.vx = -p.face * 3; foe.t = 0; foe.kdT = 0;
    m.freeze = 16; m.shake = 20;
    p.meter = Math.min(METER_MAX, p.meter + dmg * 1.1);
    emit(m, { type: 'hit', x: foe.x, y: 10, lvl: 3, who: foe.idx, sfx: 'slam', dmg, combo: 1, mv: 'throw' });
    emit(m, { type: 'slamfx', x: foe.x, who: p.idx });
  }
  if (t >= T + 18) { p.st = 'idle'; p.mv = null; p.y = 0; }
}

function spawnProj(m, p, pr) {
  m.proj.push({ owner: p.idx, x: p.x + p.face * 70, y: pr.y, vx: pr.vx * p.face, vy: pr.vy || 0,
    grav: pr.grav || 0, w: pr.w, h: pr.h, def: pr, life: 200, t: 0 });
  emit(m, { type: 'sfx', name: 'fb' });
}

// ------------------------------------------------------------ hits
function canBlock(def, move, att) {
  if (!def.blockHold || move.throw || move.shun) return false;
  if (!(isNeutral(def) || def.st === 'block')) return false;
  if (def.y > 0) return false;
  if (move.low && !def.crouch) return false;
  if (move.high && def.crouch) return false;
  return true;
}

function applyHit(m, att, def, move, fromX, isProj) {
  if (def.inv > 0 || def.st === 'ko' || def.st === 'rise' || def.st === 'thrown') return false;
  if (def.st === 'kd' && def.y <= 0) return false;
  if (isProj && def.st === 'move' && def.mv.projInv && def.t >= def.mv.st) return false;
  const dir = def.x >= fromX ? 1 : -1;
  if (!def.def.dummy && canBlock(def, move, att)) {
    def.st = 'block'; def.stun = move.bs || 12; def.vx = dir * (move.push || 5) * 0.8;
    if (move.special || isProj) { const chip = Math.round(move.dmg * 0.16); def.hp = Math.max(1, def.hp - chip); }
    att.meter = Math.min(METER_MAX, att.meter + 35);
    m.freeze = 6;
    emit(m, { type: 'block', x: def.x - dir * def.def.w * 0.4, y: def.y + 110, who: def.idx, chip: move.special || isProj });
    return true;
  }
  const scale = Math.max(0.4, 1 - def.combo * 0.12);
  const dmg = Math.round(move.dmg * scale * (def.idx === 0 ? m.hurt : 1));
  def.hp = Math.max(0, def.hp - dmg); def.perfect = false; def.combo++;
  att.meter = Math.min(METER_MAX, att.meter + dmg * 1.3);
  def.meter = Math.min(METER_MAX, def.meter + dmg * 0.6);
  def.flash = 6;
  const lvl = move.lvl || 1;
  m.freeze = 4 + lvl * 2; m.shake = lvl * 3;
  const last = move.multi ? (att.t + move.multi >= move.st + move.ac) : true;
  const kd = move.kd === true || (move.kd === 'last' && last) || def.y > 0 || def.hp <= 0;
  emit(m, { type: 'hit', x: def.x - dir * def.def.w * 0.3, y: Math.min(def.y + 120, def.y + def.def.h * 0.6),
    lvl, who: def.idx, sfx: move.sfx || 'hitM', combo: def.combo, dmg, mv: isProj ? 'proj' : att.mvName });
  if (def.def.dummy) { def.st = 'hit'; def.stun = 8; def.t = 0; return true; }
  if (kd) {
    def.st = def.hp <= 0 ? 'ko' : 'kd'; def.t = 0; def.kdT = 0;
    def.vy = def.hp <= 0 ? 9 : 7.5; def.y = Math.max(def.y, 0.1); def.vx = dir * 3.6; def.mv = null; def.crouch = false;
  } else {
    def.st = 'hit'; def.stun = move.hs; def.t = 0; def.vx = dir * (move.push || 5); def.mv = null;
  }
  return true;
}

function checkHits(m) {
  const res = [];
  for (const att of m.p) {
    const def = m.p[1 - att.idx];
    const v = att.mv;
    if (!v || !v.box) continue;
    const t = att.st === 'air' ? att.mvT || 0 : att.t;
    if (att.st !== 'move' && att.st !== 'air') continue;
    if (t < v.st || t >= v.st + v.ac) continue;
    if (v.multi) { if (att.hitCount && t - att.lastHitT < v.multi) continue; }
    else if (att.hitCount) continue;
    const hb = hurtbox(def);
    const boxes = [hitRect(att, v.box, att.face)];
    if (v.both) boxes.push(hitRect(att, v.box, -att.face));
    if (!boxes.some(b => overlap(b, hb))) continue;
    res.push([att, def, v, t]);
  }
  for (const [att, def, v, t] of res) {
    if (v.throw) continue;
    if (v.shun) {
      if (att.st !== 'move' || def.y > 0 || def.inv > 0 || def.st === 'kd' || def.st === 'ko') continue;
      m.cine = { type: 'shun', t: 0, att: att.idx, def: def.idx, dmg: v.dmg };
      att.hitCount = 1; att.connected = true;
      emit(m, { type: 'shun' });
      continue;
    }
    if (applyHit(m, att, def, v, att.x, false)) {
      att.connected = true; att.hitCount++; att.lastHitT = t;
    }
  }
  // throws resolve on their first active frame
  for (const att of m.p) {
    const def = m.p[1 - att.idx];
    const v = att.mv;
    if (att.st !== 'move' || !v || !v.throw || att.t !== v.st) continue;
    const ok = !def.def.dummy && Math.abs(def.x - att.x) <= v.range && def.y <= 0 && def.inv <= 0 &&
      (isNeutral(def) || def.st === 'block' || def.st === 'move' && def.mv && !def.mv.inv);
    if (ok) {
      att.st = 'throwing'; att.t = 0; def.st = 'thrown'; def.t = 0; def.mv = null; def.crouch = false;
      emit(m, { type: 'special', who: att.idx, name: v.name });
      emit(m, { type: 'sfx', name: 'grab' });
      if (v.say) emit(m, { type: 'say', text: v.say, who: att.idx });
    }
  }
}

function stepProj(m) {
  for (const q of m.proj) {
    q.t++; q.x += q.vx;
    if (q.grav) { q.vy -= q.grav; q.y += q.vy; if (q.y <= 0) { q.life = 0; emit(m, { type: 'splat', x: q.x, y: 0 }); } }
    if (--q.life <= 0 || q.x < m.camX - 80 || q.x > m.camX + W + 80) q.life = 0;
  }
  // projectile vs projectile
  for (const a of m.proj) for (const b of m.proj) {
    if (a.owner < b.owner && a.life && b.life &&
      overlap([a.x - a.w / 2, a.y, a.w, a.h], [b.x - b.w / 2, b.y, b.w, b.h])) {
      a.life = b.life = 0; emit(m, { type: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 20 });
    }
  }
  for (const q of m.proj) {
    if (!q.life) continue;
    const def = m.p[1 - q.owner];
    if (overlap([q.x - q.w / 2, q.y, q.w, q.h], hurtbox(def))) {
      const att = m.p[q.owner];
      const fake = Object.assign({ special: true, lvl: 2, push: 6, sfx: 'hitM' }, q.def);
      if (applyHit(m, att, def, fake, q.x - Math.sign(q.vx) * 40, true)) q.life = 0;
    }
  }
  m.proj = m.proj.filter(q => q.life > 0);
}

function pushApart(m) {
  const [a, b] = m.p;
  if (a.st === 'thrown' || b.st === 'thrown' || m.cine) return;
  const minD = (a.def.w + b.def.w) / 2 * 0.8;
  const d = b.x - a.x;
  if (Math.abs(d) < minD && Math.abs(a.y - b.y) < 120) {
    const s = d === 0 ? (a.face > 0 ? 1 : -1) : Math.sign(d);
    const over = (minD - Math.abs(d)) / 2;
    if (b.def.dummy) a.x -= s * over * 2;
    else { a.x -= s * over; b.x += s * over; }
  }
  const lo = Math.max(40, m.camX + 36), hi = Math.min(WORLD - 40, m.camX + W - 36);
  for (const p of m.p) p.x = Math.max(lo, Math.min(hi, p.x));
}

function camera(m) {
  const [a, b] = m.p;
  const target = Math.max(0, Math.min(WORLD - W, (a.x + b.x) / 2 - W / 2));
  m.camX += (target - m.camX) * 0.2;
}

// ------------------------------------------------------------ animation names
function animOf(p) {
  switch (p.st) {
    case 'idle': return 'idle';
    case 'walk': return (p.vx * p.face > 0) ? 'walk' : 'walkb';
    case 'crouch': return 'crouch';
    case 'prejump': return 'crouch';
    case 'land': return 'crouch';
    case 'air': return p.mv ? 'jkick' : 'jump';
    case 'move': return (p.mv && p.mv.anim) || p.mvName;
    case 'hit': return 'hit';
    case 'block': return p.crouch ? 'cblock' : 'block';
    case 'kd': return p.y > 0 ? 'fall' : 'down';
    case 'rise': return 'rise';
    case 'ko': return p.y > 0 ? 'fall' : 'down';
    case 'throwing': return 'throwing';
    case 'thrown': return 'thrown';
    case 'win': return 'win';
    case 'shunEnd': return 'shunEnd';
    default: return 'idle';
  }
}

// ------------------------------------------------------------ main step
const NOIN = { l: 0, r: 0, u: 0, d: 0, a: 0, s: 0, x: 0, t: 0 };

function step(m, in1, in2) {
  m.ev.length = 0;
  m.frame++;
  if (m.shake > 0) m.shake -= 1;
  if (m.flash && --m.flash.t <= 0) m.flash = null;
  if (m.freeze > 0) { m.freeze--; return; }
  if (m.cine) { cineStep(m); return; }
  if (m.slow > 0) { m.slow--; if (m.slow % 2) return; }
  m.pt++;

  const [a, b] = m.p;
  if (m.phase === 'intro') {
    const can = m.round === 1;                // round 1: Lightweight pops out of his can
    m.introLen = can ? 200 : 90;
    const rAt = can ? 128 : 1;
    if (can && m.pt === 1) emit(m, { type: 'canshake' });
    if (can && m.pt === CAN_POP) emit(m, { type: 'canpop', x: a.x });
    if (m.pt === rAt) emit(m, { type: 'round', n: m.round, final: m.p[0].wins === m.winsNeeded - 1 && m.p[1].wins === m.winsNeeded - 1 });
    if (m.pt === m.introLen - 20) emit(m, { type: 'fight' });
    if (m.pt >= m.introLen) { m.phase = 'fight'; m.pt = 0; }
    in1 = in2 = NOIN;
  } else if (m.phase !== 'fight') { in1 = in2 = NOIN; }

  for (const p of m.p) if (isNeutral(p) || p.st === 'block') faceFoe(p, m.p[1 - p.idx]);
  control(m, a, b, in1);
  control(m, b, a, in2);
  advance(m, a, b);
  advance(m, b, a);
  if (m.phase === 'fight') checkHits(m);
  stepProj(m);
  pushApart(m);
  camera(m);
  for (const p of m.p) { p.anim = animOf(p); p.dhp = p.dhp > p.hp ? Math.max(p.hp, p.dhp - 3) : p.hp; }

  if (m.phase === 'fight') {
    if (m.timer > 0) m.timer--;
    const ko = m.p.find(p => p.hp <= 0);
    if (ko || m.timer <= 0) {
      let w;
      if (m.bonus) w = 0;
      else if (ko) w = 1 - ko.idx;
      else w = a.hp / a.def.hp >= b.hp / b.def.hp ? 0 : 1;
      m.roundWinner = w; m.phase = 'ko'; m.pt = 0;
      if (ko) { m.slow = m.p[1 - ko.idx].mvName === 'super' ? 120 : 60; ko.st = 'ko'; }
      emit(m, { type: ko ? 'ko' : 'timeup', bonus: m.bonus, destroyed: !!ko });
    }
  } else if (m.phase === 'ko') {
    const w = m.p[m.roundWinner];
    if (m.pt === 70) {
      if (w.st !== 'ko') { w.st = 'win'; w.t = 0; w.mv = null; }
      w.wins++;
      emit(m, { type: 'roundWin', who: m.roundWinner, perfect: w.perfect && !m.bonus });
    }
    if (m.pt >= 170) {
      if (w.wins >= m.winsNeeded) { m.phase = 'over'; m.winner = m.roundWinner; emit(m, { type: 'matchOver', winner: m.winner }); }
      else { m.round++; resetRound(m); }
    }
  }
}

function cineStep(m) {
  const c = m.cine; c.t++;
  const att = m.p[c.att], def = m.p[c.def];
  if (c.t % 6 === 0 && c.t < 96) emit(m, { type: 'sfx', name: c.t % 12 ? 'hitM' : 'hitH' });
  if (c.t === 100) {
    def.hp = Math.max(0, def.hp - Math.round(c.dmg * (def.idx === 0 ? m.hurt : 1))); def.perfect = false;
    def.st = def.hp <= 0 ? 'ko' : 'kd'; def.y = 0; def.vy = 0; def.vx = 0; def.t = 0; def.kdT = 0;
    att.st = 'shunEnd'; att.t = 0; att.mv = null; att.x = def.x - att.face * 110;
    emit(m, { type: 'shunEnd' });
  }
  if (c.t >= 110) m.cine = null;
}

// ------------------------------------------------------------ CPU
// P: aggro (0-1), react (frames between decisions), block, aa (anti-air), fb, jump, range
const AI = {
  lightweight: { aggro: 0.6, react: 10, block: 0.5, aa: 0.5, fb: 0.25, jump: 0.15, range: 150, super: 0.6 },
  zangief: { aggro: 0.6, react: 18, block: 0.3, aa: 0.25, fb: 0, jump: 0.12, range: 140, throw: 0.25, lariat: 0.15, tatsu: 0.1 },
  chicken: { aggro: 0.75, react: 12, block: 0.3, aa: 0.35, fb: 0.3, jump: 0.3, range: 110, super: 0.5 },
  sharks: { aggro: 0.6, react: 12, block: 0.45, aa: 0.45, fb: 0.35, jump: 0.15, range: 150, super: 0.6 },
  akuma: { aggro: 0.7, react: 7, block: 0.65, aa: 0.75, fb: 0.4, jump: 0.15, range: 150, tele: 0.18, super: 1 },
  boneshaker: null,
};

function aiInput(m, me, lvl = 1) {
  const P = AI[me.id];
  if (!P) return NOIN;
  const foe = m.p[1 - me.idx];
  const r = m.rng;
  const A = me.ai || (me.ai = { cd: 0, hold: null, mash: 0, press: null });
  const inp = { l: 0, r: 0, u: 0, d: 0, a: 0, s: 0, x: 0, t: 0 };
  const F = me.face > 0 ? 'r' : 'l', B = me.face > 0 ? 'l' : 'r';
  const dist = Math.abs(foe.x - me.x);
  if (m.phase !== 'fight') return inp;

  // keep mashing attack to ride the auto-combo
  if (A.mash > 0) { A.mash--; if (A.mash % 6 === 0) inp.a = 1; }
  if (A.hold) for (const k of A.hold) inp[k] = 1;
  if (--A.cd > 0) return inp;
  A.cd = Math.max(3, Math.round(P.react / lvl + r() * 6));
  A.hold = null;
  if (!(isNeutral(me) || me.st === 'block')) return inp;

  const incoming = m.proj.find(q => q.owner !== me.idx && Math.abs(q.x - me.x) < 280 &&
    Math.sign(q.vx) === Math.sign(me.x - q.x));
  const foeAttacking = foe.st === 'move' && foe.mv && dist < 260 && foe.t < foe.mv.st + foe.mv.ac;
  const foeAir = foe.st === 'air' && dist < 220 && foe.vy < 4;

  if (P.super && me.meter >= METER_MAX && dist < 260 && foe.y <= 0 && r() < P.super * 0.4) { inp.x = 1; return inp; }
  if (incoming) {
    const c = r();
    if (c < P.block * lvl) { A.hold = [B]; A.cd = 18; return inp; }
    if (c < P.block * lvl + 0.35) { inp.u = 1; inp[F] = 1; return inp; }
    if (P.fb && me.def.moves.fb) { inp.s = 1; return inp; }
  }
  if (foeAir && r() < P.aa * lvl && me.def.moves.dp) { inp.u = 1; inp.s = 1; return inp; }
  if (foeAttacking && r() < P.block * lvl) { A.hold = foe.mv.low ? [B, 'd'] : [B]; A.cd = 14; return inp; }
  if (P.tele && r() < P.tele && dist > 200) { inp.s = 1; inp.d = 1; return teleport(me, inp); }

  if (dist > P.range) {
    const c = r();
    if (c < P.fb && me.def.moves.fb && dist > 260) { inp.s = 1; return inp; }
    if (c < P.fb + P.jump) { inp.u = 1; inp[F] = 1; A.mash = 26; return inp; }
    if (c < P.fb + P.jump + P.aggro) { A.hold = [F]; A.cd = 10 + Math.round(r() * 16); return inp; }
    A.hold = r() < 0.5 ? [B] : null; A.cd = 12; return inp;
  }
  // in range
  const c = r();
  if (dist < 95 && c < (P.throw || 0.1)) { inp.t = 1; return inp; }
  if (P.lariat && r() < P.lariat) { inp.s = 1; inp.u = 1; return inp; }
  if (r() < (P.tatsu || 0.08)) { inp.s = 1; inp.d = 1; return inp; }
  if (c < 0.55 + P.aggro * 0.3) { inp.a = 1; A.mash = 34; return inp; }
  if (c < 0.8) { inp.d = 1; inp.a = 1; return inp; }
  A.hold = [B]; A.cd = 10; return inp;
}
function teleport(me, inp) { inp.tele = 1; return inp; }

const SIM = { W, H, WORLD, FLOOR, TICK, METER_MAX, CAN_POP, SUPER_CINE, DEFS, AI, newMatch, resetRound, aiInput, hurtbox, hitRect,
  step, makeRng, animOf };

if (typeof module !== 'undefined') module.exports = SIM;
