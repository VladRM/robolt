// The real player path with real key presses.  node scripts/e2e.mjs OUT [url]
// PART=controls|death|finish|last|smith|queen runs one independent part (run them in parallel); default runs all.
import { chromium } from 'playwright'; import { homedir } from 'node:os'; import { mkdirSync } from 'node:fs';
const out = process.argv[2], url = process.argv[3] ?? 'http://127.0.0.1:5200/'; mkdirSync(out, { recursive: true }); const bad = [];
const b = await chromium.launch({ headless: true, executablePath: homedir() + '/Library/Caches/ms-playwright/chromium-1259/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('console', m => m.type() === 'error' && bad.push(m.text())); p.on('pageerror', e => bad.push('PAGEERROR ' + e.message)); p.on('requestfailed', r => {
  const error = r.failure()?.errorText;
  if (error !== 'net::ERR_ABORTED') bad.push(`FAILED ${r.url()} ${error}`);
});
const part = n => !process.env.PART || process.env.PART === n;
const g = (f, a) => p.evaluate(f, a), ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) process.exitCode = 1; };
const dev = !process.argv[3];
await p.addInitScript(() => {
  localStorage.setItem('robolt.input.v1', 'keys');
  localStorage.setItem('robolt.lang.v1', 'en');
});
await p.goto(url);
await p.waitForFunction(dev ? () => window.game?.mode === 'menu' : () => document.querySelector('.td')?.dataset.screen === 'menu', null, { timeout: 30000 });
await p.keyboard.press('Enter');
await p.waitForFunction(() => document.querySelector('.td')?.dataset.screen === 'play');
ok('Enter starts', true);
if (dev && part('controls')) {
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(300); ok('left', await g(() => game.sim.lane === -1 && game.sim.x < -2)); await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(120); ok('jump', await g(() => game.sim.y > 0.5)); await p.keyboard.down('ArrowDown'); await p.waitForTimeout(200); ok('slam into slide', await g(() => game.sim.sliding && game.sim.y === 0)); await p.keyboard.up('ArrowDown');
  await p.keyboard.press('Space'); await p.waitForTimeout(40); ok('strike', await g(() => game.sim.strikeT < 0.3)); await p.keyboard.press('KeyD'); await p.waitForTimeout(40); ok('shield', await g(() => game.sim.shielding));
  await p.keyboard.press('KeyE'); await p.waitForTimeout(80); ok('laser is introduced after the tutorial', await g(() => !game.sim.laserEnabled && !game.sim.ultraOn));
  await p.keyboard.press('Escape'); await p.waitForTimeout(80); const w = await g(() => game.sim.world); await p.waitForTimeout(400); ok('pause freezes', await g(() => game.sim.world) === w && await g(() => game.mode === 'pause')); await p.screenshot({ path: out + '/pause.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('resume', await g(() => game.sim.world) > w);
}
if (dev && part('death')) {
  const checkpoint = await g(() => game.sim.level.sections[1].beat);
  await p.evaluate(beat => { game.sim.startAt(beat); game.sim.hearts = 1; game.sim.invulnT = 0; }, checkpoint);
  await p.waitForFunction(() => game.sim.phase === 'dead', null, { timeout: 15000 }); await p.waitForTimeout(350); await p.screenshot({ path: out + '/dead.png' });
  await p.waitForFunction(() => game.sim.phase === 'run', null, { timeout: 4000 });
  ok('respawn at checkpoint with full hearts', await p.evaluate(beat => game.sim.hearts === 3 && game.sim.world >= beat && game.sim.world < beat + 2, checkpoint));
}
if (dev && part('finish')) {
  await p.goto(url);
  await p.waitForFunction(() => window.game?.mode === 'menu', null, { timeout: 30000 });
  await p.click('.bLvl[data-index="1"]');
  ok('the second City level names its locked prerequisite', /Finish.*Getting Started/.test(await p.locator('.lvlText small').innerText()));
  await p.click('.bLvl[data-index="0"]');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => game.mode === 'play');
  const stages = [
    { boss: null, next: 'The Swarm', laser: false },
    { boss: null, next: 'The Shield', laser: false },
    { boss: null, next: 'The Laser', laser: false },
    { boss: null, next: 'The Guard', laser: true },
    { boss: 'guard', next: 'The Hops', laser: true },
    { boss: null, next: 'The Cocoons', laser: true },
    { boss: null, next: 'The Aqueduct', laser: true },
    { boss: null, next: 'The Silk', laser: true },
    { boss: null, next: 'The Weaver', laser: true },
    { boss: 'weaver', next: 'The Updrafts', laser: true },
    { boss: null, next: 'The Cranes', laser: true },
    { boss: null, next: 'The Wasps', laser: true },
    { boss: null, next: 'The Lightning', laser: true },
    { boss: null, next: 'The Hornet', laser: true },
    { boss: 'hornet', next: 'The Press', laser: true },
    { boss: null, next: 'The Molds', laser: true },
    { boss: null, next: 'The Hunt', laser: true },
    { boss: null, next: 'The Blaze', laser: true },
    { boss: null, next: 'The Smith', laser: true },
    { boss: 'smith', next: 'The Pulse', laser: true },
    { boss: null, next: 'The Eyes', laser: true },
    { boss: null, next: 'The Tentacles', laser: true },
    { boss: null, next: 'The Heart', laser: true },
    { boss: null, next: 'The Queen', laser: true },
  ];
  for (const [i, stage] of stages.entries()) {
    const result = await g(() => {
      game.hold();
      game.setBot(1);
      const render = game.stage.render;
      game.stage.render = () => {};
      try {
        for (let frame = 0; frame < 60 * 400 && game.mode === 'play'; frame++) game.tick(1 / 60);
      } finally { game.stage.render = render; }
      game.tick(1 / 60);
      return { mode: game.mode, boss: game.sim.boss?.kind ?? null, laser: game.sim.laserEnabled, hits: game.sim.hits };
    });
    ok('stage ' + (i + 1) + ' cleared with the intended finale and laser access',
      result.mode === 'results' && result.boss === stage.boss && result.laser === stage.laser && result.hits === 0, JSON.stringify(result));
    ok('results unlock ' + stage.next, (await p.locator('.opened').innerText()).includes(stage.next));
    await p.waitForTimeout(650);
    await p.keyboard.press('Enter');
    await p.waitForFunction(() => game.mode === 'play' && game.sim.world < 2);
  }
  const queen = await g(async () => (await import('/src/game/hive.ts')).HIVE_FINALE[0].name);
  ok('Enter starts the Queen stage, unlocked by the last clear', await g(n => game.sim.level.sections[0].name === n, queen));
  await p.keyboard.press('Escape'); await p.click('.pause .bMenu'); await p.reload();
  await p.waitForFunction(() => window.game?.mode === 'menu', null, { timeout: 15000 });
  ok('the chosen level is remembered after a reload', await g(n => game.sim.level.sections[0].name === n, queen));
  await p.screenshot({ path: out + '/menu-hive.png' });
}
if (dev && part('last')) { // the Hornet's level, by itself: a flight, the fight, and the way on
  await p.goto(url + '?level=port'); await p.waitForFunction(() => window.game?.mode === 'menu', null, { timeout: 30000 }); await p.keyboard.press('Enter'); await p.waitForTimeout(400); await g(() => game.setBot(1));
  ok('the fan makes him fly', await p.waitForFunction(() => game.sim.flying && game.sim.y > 4, null, { timeout: 15000 }).then(() => true, () => false)); await p.waitForTimeout(700); await p.screenshot({ path: out + '/fly.png' });
  await g(() => { game.sim.startAt(game.sim.level.sections.at(-1).beat); }); await p.waitForFunction(() => game.sim.boss?.lunge && game.sim.aloft, null, { timeout: 40000 }); await p.screenshot({ path: out + '/hornet.png' });
  await p.waitForFunction(() => game.mode === 'results', null, { timeout: 150000 }); await p.waitForTimeout(3300); await p.screenshot({ path: out + '/results3.png' }); ok('the Hornet was the boss', await g(() => game.sim.boss?.kind === 'hornet'));
  await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok('Enter goes on to the Foundry', await g(() => game.mode === 'play' && game.sim.world < 2 && JSON.parse(localStorage['robolt.players.v1']).list[0].level === 'foundry-press'));
}
if (dev && part('smith')) { // the Smith's level, by itself: a slab on the road, the fight, and the way on
  await p.goto(url + '?level=foundry'); await p.waitForFunction(() => window.game?.mode === 'menu', null, { timeout: 30000 }); await p.keyboard.press('Enter'); await p.waitForTimeout(400); await g(() => game.setBot(1));
  ok('a slab falls on the road', await p.waitForFunction(() => game.sim.entities.some(e => e.kind === 'press' && e.hop === 1), null, { timeout: 60000 }).then(() => true, () => false)); await p.screenshot({ path: out + '/press.png' });
  await g(() => { game.sim.startAt(game.sim.level.sections.at(-1).beat); }); await p.waitForFunction(() => game.sim.boss?.state === 'fight' && game.sim.entities.some(e => e.kind === 'press' && e.fired), null, { timeout: 40000 }); await p.screenshot({ path: out + '/smith.png' });
  await p.waitForFunction(() => game.mode === 'results', null, { timeout: 150000 }); await p.waitForTimeout(3300); await p.screenshot({ path: out + '/results4.png' }); ok('the Smith was the boss', await g(() => game.sim.boss?.kind === 'smith'));
  await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok('Enter goes on to the Hive', await g(() => game.mode === 'play' && game.sim.world < 2 && JSON.parse(localStorage['robolt.players.v1']).list[0].level === 'hive-pulse'));
}
if (dev && part('queen')) { // the last level, by itself: the Hive's own attack on the road, the Queen, and the end of the story
  await p.goto(url + '?level=hive'); await p.waitForFunction(() => window.game?.mode === 'menu', null, { timeout: 30000 }); await p.keyboard.press('Enter'); await p.waitForTimeout(400); await g(() => game.setBot(1));
  ok('the Hive attacks on the road', await p.waitForFunction(() => !game.sim.boss && game.sim.entities.some(e => ['wave', 'ray', 'sweep'].includes(e.kind) && e.fired), null, { timeout: 90000 }).then(() => true, () => false)); await p.screenshot({ path: out + '/hive.png' });
  await g(() => { game.sim.startAt(game.sim.level.sections.at(-1).beat); }); await p.waitForFunction(() => game.sim.boss?.state === 'fight' && game.sim.entities.some(e => ['wave', 'ray', 'sweep'].includes(e.kind) && e.fired), null, { timeout: 40000 }); await p.screenshot({ path: out + '/queen.png' });
  await p.waitForFunction(() => game.mode === 'results', null, { timeout: 200000 }); await p.waitForTimeout(3300); await p.screenshot({ path: out + '/results5.png' }); ok('the Queen was the boss', await g(() => game.sim.boss?.kind === 'queen'));
  ok('the results end the story', await g(() => { const o = document.querySelector('.results .opened'); return !o.hidden && o.textContent.length > 10; }));
  await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok('Enter replays the last level', await g(() => game.mode === 'play' && game.sim.world < 2 && game.sim.def.finale.kind === 'queen'));
}
ok('no errors', bad.length === 0, bad.join('\n')); await b.close();
