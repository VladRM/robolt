// node scripts/shot.mjs OUT "query" beat[,beat...] [w h]   — plays with the bot and captures frames at given beats
import { chromium } from 'playwright'; import { homedir } from 'node:os'; import { mkdirSync } from 'node:fs';
const [out, query, beats, w = 1440, h = 900] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, executablePath: homedir() + '/Library/Caches/ms-playwright/chromium-1259/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 300)); }); p.on('pageerror', e => console.log('PAGEERROR', e.message));
if (process.env.NOUI) await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#ui{display:none}'; document.head.append(s); }));
await p.goto(`http://127.0.0.1:${process.env.PORT || 5200}/?` + query); await p.waitForFunction(() => window.game, null, { timeout: 60000 });
if (beats === 'menu') { await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/menu.png` }); }
else for (const t of beats.split(',').map(Number)) {
  await p.evaluate(t => { const g = window.game; g.hold(); let n = 0; while (g.sim.world < t && n++ < 20000 && g.mode === 'play') { if (g.sim.world < t - 3) { const r = g.stage.render; g.stage.render = () => {}; g.tick(1 / 60); g.stage.render = r; } else g.tick(1 / 60); } }, t);
  await p.waitForTimeout(60); await p.screenshot({ path: `${out}/b${t}.png` });
}
console.log(await p.evaluate(() => { const g = window.game, i = g.stage.renderer.info; i.autoReset = false; i.reset(); g.hold(); g.tick(1 / 60); return JSON.stringify({ calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, hits: g.sim.hits, world: g.sim.world, dpr: g.stage.dpr }); }));
await b.close();
