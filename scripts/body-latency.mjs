#!/usr/bin/env node
/**
 * End-to-end latency of body control, using a synthetic clip as a fake webcam (make it with body-clip.mjs).
 *   node scripts/body-latency.mjs <dir> [--headed] [--url http://...] [--clip clip30.y4m] [--loops 1] [--shot file.png] [--q load=1,delegate=CPU,stock=1,rvfc=1] [--dump file]
 * Not measured: sensor exposure, readout and driver delay of a real webcam (add about 30-60 ms).
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { chromiumPath } from './body-browser.mjs';

const argv = process.argv.slice(2), dir = resolve(argv[0] ?? '.');
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i < 0 ? d : argv[i + 1]; };
const loops = Number(opt('loops', 1)), dump = opt('dump'), root = resolve(import.meta.dirname, '..');
const clip = JSON.parse(readFileSync(join(dir, 'clip.json'), 'utf8'));

const base = opt('url', 'http://127.0.0.1:5213');
const vite = opt('url') ? null : spawn(join(root, 'node_modules/.bin/vite'), ['--port', '5213', '--strictPort', '--bypass-lock'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
if (vite) await new Promise((res, rej) => { vite.stdout.on('data', (d) => /ready in/.test(d) && res()); vite.on('exit', () => rej(new Error('vite exited'))); });
let browser;
try {
  browser = await chromium.launch({
    executablePath: chromiumPath(), headless: !argv.includes('--headed'),
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${join(dir, opt('clip', 'clip.y4m'))}`,
      '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error' && argv.includes('--verbose')) console.log('  [page]', m.text()); });
  page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  const query = ['auto=1', 'probe=1', ...(opt('q', '') || '').split(',').filter(Boolean), ...(dump ? ['lm=1'] : [])].join('&');
  // Vite may discover MediaPipe on the first visit and reload the page: visit once, then measure.
  await page.goto(`${base}/dev/body.html`); await page.waitForTimeout(1500);
  await page.goto(`${base}/dev/body.html?${query}`);
  await page.waitForFunction(() => window.__bench.ready || window.__bench.error, null, { timeout: 90_000 });
  const err = await page.evaluate(() => window.__bench.error);
  if (err) throw new Error(err);
  await page.waitForTimeout(500);
  await page.evaluate(() => { const b = window.__bench; b.poses.length = b.events.length = b.frames.length = 0; });
  await page.waitForTimeout((clip.total / clip.fps) * 1000 * loops + 500);
  const b = await page.evaluate(() => { const { poses, events, frames, info } = window.__bench; return { poses, events, frames, info }; });
  if (opt('shot')) await page.screenshot({ path: opt('shot') });
  if (dump) writeFileSync(dump, JSON.stringify(b));
  report(b);
} finally { await browser?.close(); vite?.kill(); }

function pct(a, p) { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; }
function line(name, a) { console.log(`${name.padEnd(34)} median ${pct(a, 0.5).toFixed(1).padStart(6)}   p95 ${pct(a, 0.95).toFixed(1).padStart(6)}   max ${Math.max(...a).toFixed(1).padStart(6)}`); }

function report({ poses, events, frames, info }) {
  console.log(`\n${query()}  ${JSON.stringify(info)}`);
  const secs = (poses.at(-1).arrival - poses[0].arrival) / 1000;
  const skipped = poses.reduce((n, p, i) => n + (i ? Math.max(0, ((p.probe - poses[i - 1].probe + clip.total) % clip.total) - 1) : 0), 0);
  console.log(`poses/s ${(poses.length / secs).toFixed(1)}   camera frames skipped ${skipped}   nobody found ${poses.filter((p) => !p.found).length}/${poses.length}   on GPU ${poses.filter((p) => p.delegate === 'GPU').length}   capture time known ${poses.filter((p) => p.captureKnown).length}`);
  line('capture -> frame in worker, ms', poses.map((p) => p.arrival - p.capture));
  line('inference, ms', poses.map((p) => p.inferMs));
  line('worker + hand-over to page, ms', poses.map((p) => p.received - p.arrival));
  line('page render frame time, ms', frames);
  // Unroll the looping clip into one timeline.
  let loop = 0, prev = -1;
  const at = new Map();
  for (const p of poses) { if (p.probe < prev - 300) loop++; prev = p.probe; at.set(p.arrival, loop * clip.total + p.probe); }
  const ev = events.map((e) => ({ ...e, f: at.get(e.arrival), used: false })).filter((e) => e.f !== undefined);
  const first = at.get(poses[0].arrival), last = at.get(poses.at(-1).arrival);
  const rows = {}, missed = [];
  for (let k = 0; k <= loop; k++) for (const m of clip.marks) {
    const f = m.frame + k * clip.total;
    if (m.name === 'none' || f < first || f > last - 60) continue;
    const e = ev.find((q) => !q.used && q.name === m.name && q.f >= f - 6 && q.f <= f + 54);
    if (!e) { missed.push(`${m.name}@${m.frame}`); continue; }
    e.used = true;
    const detect = (e.f - f) * 1000 / clip.fps, pipe = e.dispatched - e.capture;
    (rows[m.cut ? `${m.name} (cut)` : m.name] ??= []).push({ detect, pipe, total: detect + pipe, onset: e.onsetMs, age: e.ageMs, toTakeoff: m.takeoff ? (m.takeoff + k * clip.total - e.f) * 1000 / clip.fps : null });
  }
  console.log('\naction         n   onset->deciding frame   + pipeline   = total   (min..max)      reported ageMs');
  for (const [n, r] of Object.entries(rows)) {
    const med = (k) => pct(r.map((q) => q[k]), 0.5).toFixed(0).padStart(4), tot = r.map((q) => q.total);
    console.log(`${n.padEnd(13)} ${String(r.length).padStart(2)}   ${med('detect')} ms                ${med('pipe')} ms     ${med('total')} ms   (${Math.min(...tot).toFixed(0)}..${Math.max(...tot).toFixed(0)})   ${med('age')} ms${r[0].toTakeoff === null ? '' : `   fired ${med('toTakeoff')} ms before take-off`}`);
  }
  console.log('missed:', missed.join(' ') || 'none');
  const near = (f) => { const g = f % clip.total; return [...clip.marks].reverse().find((m) => m.frame <= g); };
  console.log('unexpected:', ev.filter((e) => !e.used && !(e.name === 'duckEnd')).map((e) => `${e.name}@${e.f % clip.total}(after ${near(e.f)?.what ?? near(e.f)?.name})`).join(' ') || 'none');
}
function query() { return opt('q', '') || 'default'; }
