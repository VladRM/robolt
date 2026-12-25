// GPU cost per feature: renders the same frozen frame repeatedly with parts switched off.   node scripts/gpu.mjs [beat] [dpr]
import { chromium } from 'playwright'; import { homedir } from 'node:os';
const [beat = 172, dpr = 2] = process.argv.slice(2).map(Number);
const b = await chromium.launch({ headless: true, executablePath: homedir() + '/Library/Caches/ms-playwright/chromium-1259/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: dpr }); p.on('pageerror', e => console.log(e.message));
await p.goto(`http://127.0.0.1:${process.env.PORT || 5200}/?bot=1&at=${beat - 3}`); await p.waitForFunction(() => window.game?.mode === 'play', null, { timeout: 40000 }); await p.waitForTimeout(1500);
console.log(await p.evaluate(() => {
  const g = game, s = g.stage, gl = s.renderer.getContext(), px = new Uint8Array(4), out = []; g.hold(); s.autoQuality = false; s.quality = 'high';
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const cost = () => { for (let i = 0; i < 4; i++) s.render(1e-3, 50, g.sim.dist); sync(); const t = []; for (let i = 0; i < 14; i++) { const a = performance.now(); s.render(1e-3, 50, g.sim.dist); sync(); t.push(performance.now() - a); } return t.sort((x, y) => x - y)[7]; };
  const all = []; s.scene.traverseVisible(o => { if (o.isMesh || o.isPoints || o.isSprite) all.push(o); });
  const mats = o => [o.material].flat(), hide = f => { const l = all.filter(f); l.forEach(o => o.visible = false); const c = cost(); l.forEach(o => o.visible = true); return c.toFixed(1) + ' (' + l.length + ')'; };
  out.push('dpr ' + s.dpr + '  all ' + cost().toFixed(1)); out.push('again ' + cost().toFixed(1));
  s.post.bloom = false; out.push('no bloom ' + cost().toFixed(1)); s.post.bloom = true;
  s.renderer.shadowMap.autoUpdate = false; out.push('no shadow update ' + cost().toFixed(1)); s.renderer.shadowMap.autoUpdate = true;
  out.push('no transparent ' + hide(o => mats(o).some(m => m.transparent))); out.push('no custom shaders (sky, mist, fx) ' + hide(o => mats(o).some(m => m.isShaderMaterial)));
  all.filter(o => mats(o).some(m => m.isShaderMaterial)).forEach((o, i) => { o.visible = false; const c = cost(); o.visible = true; out.push('   no shader#' + i + ' ' + (o.name || o.geometry.type) + (o.count ? ' x' + o.count : '') + ' ' + c.toFixed(1)); });
  out.push('no road ' + hide(o => mats(o).some(m => m.name === 'road'))); out.push('no instanced ' + hide(o => o.isInstancedMesh)); out.push('nothing ' + hide(() => true));
  for (const n of [0, 2, 4]) { s.post.samples = n; out.push('msaa ' + n + ' ' + cost().toFixed(1)); }
  return out.join('\n');
}));
await b.close();
