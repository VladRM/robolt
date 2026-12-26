// The real player path with real key presses.  node scripts/e2e.mjs OUT [url]
// PART=controls|death|finish|last runs one independent part (run them in parallel); default runs all.
import { chromium } from 'playwright'; import { homedir } from 'node:os'; import { mkdirSync } from 'node:fs';
const out = process.argv[2], url = process.argv[3] ?? 'http://127.0.0.1:5200/'; mkdirSync(out, { recursive: true }); const bad = [];
const b = await chromium.launch({ headless: true, executablePath: homedir() + '/Library/Caches/ms-playwright/chromium-1259/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('console', m => m.type() === 'error' && bad.push(m.text())); p.on('pageerror', e => bad.push('PAGEERROR ' + e.message)); p.on('requestfailed', r => bad.push('FAILED ' + r.url()));
const part = n => !process.env.PART || process.env.PART === n;
const g = f => p.evaluate(f), ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) process.exitCode = 1; };
await p.goto(url); await p.waitForFunction(() => document.querySelector('.td')?.dataset.screen === 'menu', null, { timeout: 30000 });
await p.evaluate(() => localStorage.setItem('robolt.input.v1', 'keys')); await p.reload(); if (!process.argv[3]) await p.waitForFunction(() => window.game, null, { timeout: 15000 }); const dev = !process.argv[3]; await p.keyboard.press('Enter'); await p.waitForTimeout(700); ok('Enter starts', await g(() => document.querySelector('.td').dataset.screen === 'play'));
if (dev && part('controls')) {
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(300); ok('left', await g(() => game.sim.lane === -1 && game.sim.x < -2)); await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(120); ok('jump', await g(() => game.sim.y > 0.5)); await p.keyboard.down('ArrowDown'); await p.waitForTimeout(200); ok('slam into slide', await g(() => game.sim.sliding && game.sim.y === 0)); await p.keyboard.up('ArrowDown');
  await p.keyboard.press('Space'); await p.waitForTimeout(40); ok('strike', await g(() => game.sim.strikeT < 0.3)); await p.keyboard.press('KeyD'); await p.waitForTimeout(40); ok('shield', await g(() => game.sim.shielding));
  await p.keyboard.press('KeyE'); await p.waitForTimeout(80); ok('raza', await g(() => game.sim.ultraOn && game.sim.ultraCd > 10));
  await p.keyboard.press('Escape'); await p.waitForTimeout(80); const w = await g(() => game.sim.world); await p.waitForTimeout(400); ok('pause freezes', await g(() => game.sim.world) === w && await g(() => game.mode === 'pause')); await p.screenshot({ path: out + '/pause.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('resume', await g(() => game.sim.world) > w);
}
if (dev && part('death')) {
  await g(() => { game.sim.startAt(72); game.sim.hearts = 1; game.sim.invulnT = 0; }); await p.waitForFunction(() => game.sim.phase === 'dead', null, { timeout: 15000 }); await p.waitForTimeout(350); await p.screenshot({ path: out + '/dead.png' });
  await p.waitForFunction(() => game.sim.phase === 'run', null, { timeout: 4000 }); ok('respawn at checkpoint with full hearts', await g(() => game.sim.hearts === 3 && game.sim.world >= 72 && game.sim.world < 74), await g(() => game.sim.world));
}
if (dev && part('finish')) {
  await g(() => { game.setBot(1); game.sim.startAt(240); }); await p.waitForFunction(() => game.mode === 'results', null, { timeout: 60000 }); await p.waitForTimeout(3300); await p.screenshot({ path: out + '/results.png' });
  ok('the Guard was the boss', await g(() => game.sim.boss?.kind === 'guard'));
  // winning the first level opens the second, and Enter goes there; it ends with the Weaver
  await p.keyboard.press('Enter'); await p.waitForTimeout(500); ok('Enter starts the next level', await g(() => game.mode === 'play' && game.sim.world < 2 && game.sim.level.sections[0].name === 'Luna')); await p.screenshot({ path: out + '/level2.png' });
  await g(() => { game.setBot(1); game.sim.startAt(game.sim.level.sections.at(-1).beat); }); await p.waitForFunction(() => game.sim.boss?.lunge, null, { timeout: 30000 }); await p.screenshot({ path: out + '/weaver.png' });
  await p.waitForFunction(() => game.mode === 'results', null, { timeout: 60000 }); await p.waitForTimeout(3300); await p.screenshot({ path: out + '/results2.png' }); ok('the Weaver was the boss', await g(() => game.sim.boss?.kind === 'weaver'));
  await p.keyboard.press('Enter'); await p.waitForTimeout(500); ok('Enter goes on to level 3', await g(() => game.mode === 'play' && game.sim.world < 2 && game.sim.level.sections[0].name === 'Norii')); await p.screenshot({ path: out + '/level3.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(100); await p.click('.pause .bMenu'); await p.reload(); await p.waitForFunction(() => window.game?.mode === 'menu', null, { timeout: 15000 }); ok('the chosen level is remembered', await g(() => game.sim.level.sections[0].name === 'Norii')); await p.screenshot({ path: out + '/menu3.png' });
}
if (dev && part('last')) { // the last level, by itself: a flight, the Hornet, and the end
  await p.goto(url + '?level=port'); await p.waitForFunction(() => window.game?.mode === 'menu', null, { timeout: 30000 }); await p.keyboard.press('Enter'); await p.waitForTimeout(400); await g(() => game.setBot(1));
  ok('the fan makes him fly', await p.waitForFunction(() => game.sim.flying && game.sim.y > 4, null, { timeout: 15000 }).then(() => true, () => false)); await p.waitForTimeout(700); await p.screenshot({ path: out + '/fly.png' });
  await g(() => { game.sim.startAt(game.sim.level.sections.at(-1).beat); }); await p.waitForFunction(() => game.sim.boss?.lunge && game.sim.aloft, null, { timeout: 40000 }); await p.screenshot({ path: out + '/hornet.png' });
  await p.waitForFunction(() => game.mode === 'results', null, { timeout: 150000 }); await p.waitForTimeout(3300); await p.screenshot({ path: out + '/results3.png' }); ok('the Hornet was the boss', await g(() => game.sim.boss?.kind === 'hornet'));
  await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok('Enter replays the last level', await g(() => game.mode === 'play' && game.sim.world < 2 && game.sim.level.sections[0].name === 'Norii'));
}
ok('no errors', bad.length === 0, bad.join('\n')); await b.close();
