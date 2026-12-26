// Boss balance checks. Run with node --experimental-transform-types scripts/boss-study.mjs
import assert from 'node:assert/strict';
import { Sim } from '../src/game/sim.ts';
import { Bot } from '../src/game/bot.ts';
import { LEVELS } from '../src/game/level.ts';
import { TEMPO } from '../src/game/difficulty.ts';

function run(level, tempo = TEMPO.normal, assist = 0, fps = 60, skill = 1, seed = 1) {
  const sim = new Sim(level);
  sim.tempo = tempo;
  sim.reset();
  sim.assist = assist;
  const bot = new Bot(sim, skill, false, () => (seed = seed * 16807 % 2147483647) / 2147483647);
  let start, end, hits = 0;
  for (let frame = 0; frame < 400 * fps && sim.phase !== 'won'; frame++) {
    bot.update(1 / fps);
    sim.update(1 / fps);
    for (const event of sim.events) {
      if (event.type === 'bossIn') start ??= frame;
      if (event.type === 'hurt' && start !== undefined && end === undefined) hits++;
      if (event.type === 'bossDie') end = frame;
    }
    sim.events.length = 0;
  }
  const label = [level.id, level.finale.kind, tempo, assist, fps, skill, seed].join('/');
  assert.equal(sim.phase, 'won', label);
  assert.ok(end > start, label);
  if (skill === 1) assert.equal(sim.hits, 0, label);
  return { seconds: (end - start) / fps, hits };
}

const bossLevels = LEVELS.filter(level => level.finale.kind !== 'gate');
for (const level of bossLevels) {
  for (const tempo of Object.values(TEMPO)) for (const assist of [0, 0.16]) {
    for (const fps of [30, 60, 144]) run(level, tempo, assist, fps);
  }
}
console.table(bossLevels.map(level => {
  const name = level.finale.kind;
  const runs = Array.from({ length: 40 }, (_, i) => run(level, TEMPO.normal, 0, 60, 0.5, i + 1));
  const mean = key => runs.reduce((sum, r) => sum + r[key], 0) / runs.length;
  return { name, cleanSeconds: run(level).seconds.toFixed(2), noisySeconds: mean('seconds').toFixed(2), noisyHits: mean('hits').toFixed(3) };
}));
