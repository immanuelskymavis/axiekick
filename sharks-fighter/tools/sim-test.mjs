// Headless checks for the fight rules in src/sim.js.   node sharks-fighter/tools/sim-test.mjs
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const S = require('../src/sim.js');

let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fails++; };
const NO = { l: 0, r: 0, u: 0, d: 0, a: 0, s: 0, x: 0, t: 0 };
const toFight = m => { while (m.phase !== 'fight') S.step(m, NO, NO); };
const run = (m, n, i1 = () => NO, i2 = () => NO) => { for (let k = 0; k < n; k++) S.step(m, i1(m, k), i2(m, k)); };
const hash = m => JSON.stringify(m.p.map(p => [Math.round(p.x * 100), Math.round(p.y * 100), p.hp, p.st, p.wins]));
const close = (m, gap = 90) => { m.p[0].x = 600; m.p[1].x = 600 + gap; m.camX = 600 - S.W / 2; };

// 1. every ladder fight finishes, AI vs AI, and is deterministic for a seed
for (const foe of ['zangief', 'chicken', 'sharks', 'boneshaker', 'akuma']) {
  const play = seed => {
    const m = S.newMatch('lightweight', foe, { seed });
    let f = 0;
    while (m.phase !== 'over' && f < 60 * 60 * 6) {
      S.step(m, foe === 'boneshaker' ? { ...NO, a: f % 9 === 0, r: 1 } : S.aiInput(m, m.p[0]), S.aiInput(m, m.p[1]));
      f++;
    }
    return [m, f];
  };
  const [m, f] = play(7), [m2] = play(7);
  ok(m.phase === 'over', `${foe}: match ends (${f} frames, winner P${m.winner + 1}, rounds ${m.round})`);
  ok(hash(m) === hash(m2), `${foe}: same seed, same result`);
}

// 2. auto-combo: jab that connects chains into strong, then kick
{
  const m = S.newMatch('lightweight', 'zangief'); toFight(m); close(m);
  const seen = new Set();
  run(m, 60, (mm, k) => ({ ...NO, a: k % 4 === 0 }));
  for (let k = 0; k < 1; k++);
  const m2 = S.newMatch('lightweight', 'zangief'); toFight(m2); close(m2);
  for (let k = 0; k < 110; k++) { S.step(m2, { ...NO, a: k % 4 === 0 }, NO); if (m2.p[0].mvName) seen.add(m2.p[0].mvName); }
  ok(['jab', 'jab2', 'strong', 'kick', 'fin'].every(n => seen.has(n)), `5-hit auto-combo: ${[...seen].join(' → ')}`);
  ok(m2.p[1].st === 'kd' || m2.p[1].st === 'ko' || m2.p[1].combo === 0, 'finisher knocks down');
  ok(m2.p[1].hp < m2.p[1].def.hp - 100, `combo deals damage (${m2.p[1].def.hp - m2.p[1].hp})`);
}

// 3. plate toss spawns a projectile that travels and hits
{
  const m = S.newMatch('lightweight', 'zangief'); toFight(m); close(m, 300);
  S.step(m, { ...NO, s: 1 }, NO);
  run(m, 14);
  ok(m.proj.length === 1 && m.proj[0].def.spr === 'plate', 'SPECIAL throws a plate');
  const hp = m.p[1].hp; run(m, 60);
  ok(m.p[1].hp < hp, `plate hits for ${hp - m.p[1].hp}`);
}

// 4. holding back blocks: no damage from normals, chip from specials
{
  const m = S.newMatch('zangief', 'lightweight'); toFight(m); close(m);
  const back = { ...NO, r: 1 };     // P2 faces left, so back is right
  S.step(m, { ...NO, a: 1 }, back); run(m, 20, () => NO, () => back);
  ok(m.p[1].hp === m.p[1].def.hp, 'standing block stops a jab completely');
  const m2 = S.newMatch('lightweight', 'akuma'); toFight(m2); close(m2, 300);
  const back2 = { ...NO, r: 1 };
  S.step(m2, { ...NO, s: 1 }, back2); run(m2, 70, () => NO, () => back2);
  const lost = m2.p[1].def.hp - m2.p[1].hp;
  ok(lost > 0 && lost < 20, `blocked fireball does chip damage only (${lost})`);
  const m3 = S.newMatch('lightweight', 'akuma'); toFight(m3); close(m3);
  S.step(m3, { ...NO, d: 1, a: 1 }, back2); run(m3, 20, () => ({ ...NO, d: 1 }), () => back2);
  ok(m3.p[1].hp < m3.p[1].def.hp, 'sweep beats a standing block (low)');
}

// 5. uppercut is invincible on startup and launches
{
  const m = S.newMatch('lightweight', 'akuma'); toFight(m); close(m);
  S.step(m, { ...NO, u: 1, s: 1 }, NO);
  run(m, 3);
  ok(m.p[0].inv > 0, 'UP+SPECIAL starts invincible');
  run(m, 12);
  ok(m.p[1].st === 'kd' || m.p[1].st === 'ko', `uppercut knocks down (${m.p[1].st})`);
}

// 6. super needs a full meter
{
  const m = S.newMatch('lightweight', 'sharks'); toFight(m); close(m);
  S.step(m, { ...NO, x: 1 }, NO);
  ok(m.p[0].mvName !== 'super', 'no super on an empty meter');
  m.p[0].meter = S.METER_MAX;
  S.step(m, { ...NO, x: 1 }, NO);
  ok(m.p[0].mvName === 'super' && m.freeze > 0, 'super fires with a full meter and freezes the screen');
  const hp = m.p[1].hp; run(m, 120);
  ok(hp - m.p[1].hp > 120, `super combo damage ${hp - m.p[1].hp}`);
}

// 7. Zangief's piledriver and Akuma's Shun Goku Satsu land
{
  const m = S.newMatch('lightweight', 'zangief'); toFight(m); close(m, 70);
  S.step(m, NO, { ...NO, t: 1 }); run(m, 70);
  ok(m.p[0].hp <= m.p[0].def.hp - 160, `piledriver damage ${m.p[0].def.hp - m.p[0].hp}`);
  const m2 = S.newMatch('lightweight', 'akuma'); toFight(m2); close(m2, 160);
  m2.p[1].meter = S.METER_MAX;
  S.step(m2, NO, { ...NO, x: 1 });
  let cine = false; for (let k = 0; k < 200; k++) { S.step(m2, NO, NO); if (m2.cine) cine = true; }
  ok(cine && m2.p[0].hp <= m2.p[0].def.hp - 250, `Shun Goku Satsu connects (${m2.p[0].def.hp - m2.p[0].hp})`);
}

// 7b. THROW button: Lightweight tosses, down+SPECIAL is a tatsu
{
  const m = S.newMatch('lightweight', 'akuma'); toFight(m); close(m, 70);
  const x0 = m.p[1].x;
  S.step(m, { ...NO, t: 1 }, NO); run(m, 80);
  ok(m.p[1].hp < m.p[1].def.hp && m.p[1].x < m.p[0].x, `overhead press tosses the foe behind you (${m.p[1].def.hp - m.p[1].hp} dmg)`);
  const m2 = S.newMatch('lightweight', 'zangief'); toFight(m2); close(m2, 200);
  const x1 = m2.p[0].x;
  S.step(m2, { ...NO, d: 1, s: 1 }, NO);
  ok(m2.p[0].mvName === 'tatsu', 'down+SPECIAL starts the tatsu');
  let hits = 0; for (let k = 0; k < 60; k++) { S.step(m2, NO, NO); hits += m2.ev.filter(e => e.type === 'hit').length; }
  ok(m2.p[0].x > x1 + 60 && hits >= 2, `tatsu travels and multi-hits (${hits} hits)`);
  const m3 = S.newMatch('lightweight', 'boneshaker'); toFight(m3); m3.p[0].x = m3.p[1].x - 90;
  S.step(m3, { ...NO, t: 1 }, NO); run(m3, 40);
  ok(m3.p[0].st !== 'throwing', 'the can cannot be thrown');
}

// 7c. SPECIAL in the air: air tatsu, once per jump, ends on landing
{
  const m = S.newMatch('lightweight', 'zangief'); toFight(m); close(m, 220);
  S.step(m, { ...NO, u: 1, r: 1 }, NO); run(m, 8);
  ok(m.p[0].st === 'air', 'jumped');
  const x0 = m.p[0].x;
  S.step(m, { ...NO, s: 1 }, NO);
  ok(m.p[0].st === 'move' && m.p[0].mv === S.DEFS.lightweight.moves.atatsu && m.p[0].anim === 'tatsu', 'SPECIAL in the air starts the air tatsu');
  let hits = 0, peakT = 0;
  for (let k = 0; k < 80 && m.p[0].st === 'move'; k++) { S.step(m, NO, NO); hits += m.ev.filter(e => e.type === 'hit' && e.who === 1).length; peakT = k; }
  ok(m.p[0].x > x0 + 60 && hits >= 1, `air tatsu travels and hits (${hits} hits, ${Math.round(m.p[0].x - x0)} px)`);
  run(m, 10);
  ok(m.p[0].y === 0 && m.p[0].st !== 'move', `air tatsu ends on landing (${peakT} frames)`);
}

// 7d. EASY plays one round per fight
{
  const m = S.newMatch('lightweight', 'zangief', { winsNeeded: 1 });
  let f = 0; while (m.phase !== 'over' && f < 60 * 60 * 3) { S.step(m, S.aiInput(m, m.p[0]), S.aiInput(m, m.p[1])); f++; }
  ok(m.phase === 'over' && m.round === 1, `best of 1: match over after one round (round ${m.round})`);
}

// 7c. new Beermas IV moves: the crouch auto-combo, a long-reach throw, EASY/HARD damage
{
  const m = S.newMatch('lightweight', 'zangief'); toFight(m); close(m);
  const seen = new Set();
  for (let k = 0; k < 110; k++) { S.step(m, { ...NO, d: 1, a: k % 4 === 0 }, NO); if (m.p[0].mvName) seen.add(m.p[0].mvName); }
  ok(['cjab', 'cjab2', 'clow', 'sweep'].every(n => seen.has(n)), `crouch auto-combo: ${[...seen].join(' → ')}`);
  const m2 = S.newMatch('lightweight', 'akuma'); toFight(m2); close(m2, 140);
  S.step(m2, { ...NO, t: 1 }, NO); run(m2, 5);
  ok(m2.p[0].st === 'throwing', 'the press grabs from 140 px away');
  const m3 = S.newMatch('lightweight', 'zangief'); toFight(m3); close(m3, 140);
  m3.p[1].st = 'block'; m3.p[1].stun = 20;
  S.step(m3, { ...NO, t: 1 }, { ...NO, r: 1 }); run(m3, 3, () => NO, () => ({ ...NO, r: 1 }));
  ok(m3.p[0].st === 'throwing', 'the press grabs a blocking foe');
  const dmgAt = hurt => { const mm = S.newMatch('lightweight', 'akuma', { hurt }); toFight(mm); close(mm, 300);
    mm.p[1].meter = 0; S.step(mm, NO, { ...NO, s: 1 }); run(mm, 80); return mm.p[0].def.hp - mm.p[0].hp; };
  ok(dmgAt(0.7) < dmgAt(1.25), `EASY takes less damage than HARD (${dmgAt(0.7)} vs ${dmgAt(1.25)})`);
  const c = S.DEFS.chicken; ok(c.h >= 170, `Wing Night is taller (${c.h})`);
}

// 8. bonus stage: the can can't fight back and breaking it wins
{
  const m = S.newMatch('lightweight', 'boneshaker'); toFight(m);
  let f = 0;
  while (m.phase !== 'over' && f < 60 * 40) {
    const near = m.p[1].x - m.p[0].x < 130;
    S.step(m, { ...NO, r: !near, a: near && f % 6 === 0 }, S.aiInput(m, m.p[1])); f++;
  }
  ok(m.winner === 0 && m.p[1].hp === 0, `can destroyed in ${(f / 60).toFixed(1)}s`);
  ok(m.p[0].hp === m.p[0].def.hp, 'the can never hurts you');
}

// 9. regression: random mashing never lets one hit take a big bite out of a health bar,
//    and Akuma's super landing on the same frame he gets hit doesn't crash
{
  const rnd = S.makeRng(99);
  let worst = 0, crashed = null;
  for (const foe of ['zangief', 'chicken', 'sharks', 'akuma', 'akuma', 'akuma']) for (let g = 0; g < 15; g++) {
    const m = S.newMatch('lightweight', foe, { seed: g + 1 });
    let f = 0, held = {};
    try {
      while (m.phase !== 'over' && f < 60 * 240) {
        if (f % 6 === 0) held = { l: rnd() < .3, r: rnd() < .4, u: rnd() < .1, d: rnd() < .25 };
        const before = m.p.map(p => p.hp);
        S.step(m, { ...NO, ...held, a: rnd() < .15, s: rnd() < .05, x: rnd() < .05, t: rnd() < .04 }, S.aiInput(m, m.p[1]));
        if (!m.ev.some(e => e.type === 'shunEnd'))
          m.p.forEach((p, i) => { worst = Math.max(worst, (before[i] - p.hp) / p.def.hp); });
        f++;
      }
    } catch (e) { crashed = `${foe} seed ${g + 1}: ${e.message}`; }
  }
  ok(!crashed, `90 random-input matches run without crashing${crashed ? ' — ' + crashed : ''}`);
  ok(worst < 0.3, `no single hit takes more than 30% of a health bar (worst ${(worst * 100).toFixed(0)}%)`);
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
