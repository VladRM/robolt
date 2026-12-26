// City progression checks. Run with node --experimental-transform-types scripts/city-study.mjs
import assert from 'node:assert/strict';
import { Bot } from '../src/game/bot.ts';
import { DIFFICULTIES, TEMPO } from '../src/game/difficulty.ts';
import { build, LEVELS } from '../src/game/level.ts';
import { Sim } from '../src/game/sim.ts';

const city = LEVELS.slice(0, 5);
assert.equal(city.length, 5);
assert.deepEqual(city.map(level => level.theme), Array(5).fill('city'));
assert.deepEqual(city.map(level => level.finale.kind), ['gate', 'gate', 'gate', 'gate', 'guard']);

const assists = [0, 0.16]; // Input windows used by keyboard/touch and camera in main.ts.
const frameRates = [30, 60, 144];
const seedCount = 40;
const noisySkill = 0.5;
const actions = ['lane', 'jump', 'slide', 'strike', 'shield', 'ultra'];
const safeSpawns = new Set(['orb', 'battery', 'lift', 'cocoon']);

function chart(level) {
  const { endBeat, sections, spawns } = build(level);
  const byBeat = new Map();
  const byKind = new Map();
  for (const spawn of spawns) {
    if (spawn.beat >= endBeat || safeSpawns.has(spawn.kind)) continue;
    if (!byBeat.has(spawn.beat)) byBeat.set(spawn.beat, new Set());
    byBeat.get(spawn.beat).add(spawn.lane);
    if (!byKind.has(spawn.kind)) byKind.set(spawn.kind, new Set());
    byKind.get(spawn.kind).add(spawn.beat);
  }
  const beats = [...byBeat.keys()];
  const roadSeconds = sections.reduce((seconds, section, index) => {
    const nextBeat = Math.min(endBeat, sections[index + 1]?.beat ?? endBeat);
    return seconds + (nextBeat - section.beat) * 60 / (section.bpm * TEMPO.normal);
  }, 0);

  return {
    stage: level.id,
    roadBeats: endBeat,
    hazardBeats: beats.length,
    hazardBeatsPerMinute: (beats.length * 60 / roadSeconds).toFixed(1),
    allLanes: [...byBeat.values()].filter(lanes => lanes.size === 3).length,
    peakPer8Beats: Math.max(0, ...beats.map(start => beats.filter(beat => beat >= start && beat < start + 8).length)),
    byKind: [...byKind].map(([kind, instances]) => `${kind} ${instances.size}`).join(', '),
  };
}

function run(level, difficulty, assist, fps, skill = 1, seed = 1) {
  const sim = new Sim(level);
  sim.tempo = TEMPO[difficulty];
  sim.reset();
  sim.assist = assist;
  let state = Math.imul(seed, 0x9e3779b9) >>> 0;
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const bot = new Bot(sim, skill, false, random);
  const roadActions = Object.fromEntries(actions.map(action => [action, 0]));
  const hurtAt = [];
  let roadSeconds = null;
  let roadHits = 0;
  let frame = 0;

  while (frame < 400 * fps && sim.phase !== 'won') {
    frame++;
    bot.update(1 / fps);
    sim.update(1 / fps);
    for (const event of sim.events) {
      if (event.type === 'bossIn' || event.type === 'win') roadSeconds ??= frame / fps;
      if (event.type === 'hurt') {
        if (skill === 1) hurtAt.push(`${event.e.kind}@${event.e.beat.toFixed(1)}`);
        if (roadSeconds === null) roadHits++;
      }
      if (roadSeconds === null && Object.hasOwn(roadActions, event.type)) roadActions[event.type]++;
    }
    sim.events.length = 0;
  }

  const won = sim.phase === 'won';
  if (skill === 1) {
    const label = `${level.id}, ${difficulty}, assist ${assist}, ${fps} fps`;
    assert.ok(won, `${label} did not finish within 400 seconds`);
    assert.deepEqual(hurtAt, [], `${label} took damage at the listed beats`);
    assert.equal(sim.deaths, 0, label);
    assert.ok(roadSeconds > 0, `${label} did not reach the finale`);
  }
  return { won, seconds: frame / fps, roadSeconds, roadHits, hits: sim.hits, deaths: sim.deaths, roadActions };
}

const clean = [];
const noisy = [];
for (const level of city) {
  for (const difficulty of DIFFICULTIES) {
    for (const assist of assists) {
      for (const fps of frameRates) {
        const result = run(level, difficulty, assist, fps);
        if (difficulty === 'normal' && assist === 0 && fps === 60) {
          clean.push({ stage: level.id, roadSeconds: result.roadSeconds.toFixed(2), totalSeconds: result.seconds.toFixed(2), ...result.roadActions });
        }
      }

      const trials = Array.from({ length: seedCount }, (_, index) => run(level, difficulty, assist, 60, noisySkill, index + 1));
      const mean = key => (trials.reduce((sum, trial) => sum + trial[key], 0) / seedCount).toFixed(2);
      const count = test => trials.filter(test).length;
      noisy.push({
        stage: level.id,
        difficulty,
        assist,
        clears: count(trial => trial.won),
        noDamage: count(trial => trial.won && trial.hits === 0),
        meanRoadHits: mean('roadHits'),
        meanTotalHits: mean('hits'),
        runsWithDeaths: count(trial => trial.deaths > 0),
      });
    }
  }
}

console.log('Road chart at Normal tempo. A hazard beat counts once even with threats in multiple lanes. By-kind counts can share a beat.');
console.table(city.map(chart));
console.log(`${city.length * DIFFICULTIES.length * assists.length * frameRates.length} clean runs won without damage. Road time and action counts below use Normal, 60 fps, assist off.`);
console.table(clean);
console.log(`${seedCount} seeded runs per setting at 60 fps. The bot adds up to ±${(1 - noisySkill) * 550} ms of timing error to jump, slide, strike and shield decisions.`);
console.log('Road counts stop at the first boss arrival or the gate. Bot sight, lane decisions and device tracking are outside the error model.');
console.table(noisy);
