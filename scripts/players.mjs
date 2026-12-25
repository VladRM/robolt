// Learning a player's moves through a fake webcam, the real pose model and the real game.  node scripts/players.mjs OUT cam.mjpeg
import { chromium } from 'playwright'; import { chromiumPath } from './body-browser.mjs';
const [out, cam] = process.argv.slice(2), ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) process.exitCode = 1; };
const b = await chromium.launch({ executablePath: chromiumPath(), args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${cam}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => ok('no page error', false, e.message));
const phase = () => p.evaluate(() => document.querySelector('.bc')?.dataset.phase ?? ''), me = () => p.evaluate(() => { const d = JSON.parse(localStorage.getItem('robolt.players.v1') ?? 'null'); return d?.list.find(q => q.id === d.active); });
const go = async () => { await p.waitForFunction(() => window.game?.mode === 'menu', null, { timeout: 20000 }); await p.click('.menu .bBody'); await p.waitForTimeout(300); const g = await p.$('.howto:not([hidden]) .bGot'); if (g) await g.click(); };
const until = f => p.waitForFunction(f, null, { timeout: 40000 });
try {
  await p.goto(`http://127.0.0.1:${process.env.PORT || 5200}/`); await go();
  await until(() => document.querySelector('.bc')?.dataset.phase === 'learn'); ok('a new player is asked to show their moves', true); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/learn-shield.png` });
  await until(() => document.querySelector('.bc')?.dataset.learn === 'ultra'); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/learn-laser.png` });
  await until(() => document.querySelector('.bc')?.dataset.phase === 'try'); const m = (await me())?.moves; ok('both moves are learned and stored', m && m.shield.gap < m.ultra.gap + 0.3 && m.ultra.rise < m.shield.rise, JSON.stringify(m)); ok('calibration is stored', !!(await me())?.body);
  await p.waitForTimeout(400); await p.screenshot({ path: `${out}/try.png` });
  await p.reload(); await go(); await until(() => ['learn', 'try', 'play'].includes(document.querySelector('.bc')?.dataset.phase ?? '')); ok('next time the player goes straight in', await phase() === 'play', await phase());
} catch (e) { ok('finished', false, `${await phase()} ${e.message.slice(0, 120)}`); await p.screenshot({ path: `${out}/stuck.png` }); }
await b.close();
