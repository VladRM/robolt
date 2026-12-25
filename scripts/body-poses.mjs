#!/usr/bin/env node
/**
 * Runs the real pose model on still cut-outs (alpha PNG) and prints the arm features used to tell gestures apart.
 *   node scripts/body-poses.mjs <dir> [--fixture] name1 name2 ...
 * Every picture is tried at 3 sizes, 2 positions and mirrored. --fixture writes src/input/body/variants.fixture.json.
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { chromiumPath } from './body-browser.mjs';

const args = process.argv.slice(2), fixture = args.includes('--fixture');
const [dir, ...names] = args.filter((a) => !a.startsWith('--'));
const root = resolve(import.meta.dirname, '..');
const vite = spawn(join(root, 'node_modules/.bin/vite'), ['--port', '5213', '--strictPort', '--bypass-lock'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r, j) => { vite.stdout.on('data', (d) => /ready in/.test(d) && r()); vite.on('exit', () => j(new Error('vite'))); });
const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--use-angle=metal'] });
try {
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:5213/dev/body.html');
  const src = Object.fromEntries(names.map((n) => [n, `data:image/png;base64,${readFileSync(join(dir, `${n}.png`)).toString('base64')}`]));
  const out = await page.evaluate(async (src) => {
    const B = '/node_modules/@mediapipe/tasks-vision/';
    const { PoseLandmarker } = await import(B + 'vision_bundle.mjs');
    const lm = await PoseLandmarker.createFromOptions(
      { wasmLoaderPath: B + 'wasm/vision_wasm_internal.js', wasmBinaryPath: B + 'wasm/vision_wasm_internal.wasm' },
      { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task', delegate: 'GPU' }, runningMode: 'IMAGE', numPoses: 1 });
    const c = document.createElement('canvas'); c.width = 640; c.height = 480;
    const g = c.getContext('2d', { willReadFrequently: true }), res = [];
    for (const [name, url] of Object.entries(src)) {
      const im = new Image(); im.src = url; await im.decode();
      for (const [size, dx, flip] of [[1, 0, 0], [1, 0, 1], [0.8, 60, 0], [0.8, -60, 1], [1.15, 0, 0], [1.15, 30, 1]]) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = '#b9b2a4'; g.fillRect(0, 0, 640, 400); g.fillStyle = '#7d6248'; g.fillRect(0, 400, 640, 80);
        g.fillStyle = '#5b4636'; g.fillRect(470, 150, 120, 250);
        const k = 370 / 1425 * size, w = 1024 * k, h = 1536 * k, y = 455 - 1470 * k;
        g.translate(320 + dx, 0); if (flip) g.scale(-1, 1);
        g.drawImage(im, -w / 2, y, w, h);
        const r = lm.detect(c);
        if (!r.landmarks[0]) { res.push({ name, size, flip, miss: true }); continue; }
        const R = (v) => +v.toFixed(4);
        res.push({ name, size, flip, lm: r.landmarks[0].slice(0, 27).flatMap((p) => [R(p.x), R(p.y), R(p.z), R(p.visibility)]), world: r.worldLandmarks[0].slice(0, 27).flatMap((p) => [R(p.x), R(p.y), R(p.z)]) });
      }
    }
    return res;
  }, src);
  if (fixture) {
    const o = {}, R3 = (a) => a.map((v) => Math.round(v * 1000) / 1000);
    for (const r of out) if (!r.miss) (o[r.name] ??= []).push({ lm: R3(r.lm), world: R3(r.world) });
    writeFileSync(join(root, 'src/input/body/variants.fixture.json'), JSON.stringify(o));
  }
  writeFileSync(join(dir, 'poses.json'), JSON.stringify(out));
  const A = 4 / 3;
  for (const r of out) {
    if (r.miss) { console.log(r.name, 'nobody'); continue; }
    const P = (i) => [(1 - r.lm[i * 4]) * A, 1 - r.lm[i * 4 + 1]], W = (i) => r.world.slice(i * 3, i * 3 + 3);
    const d = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), u = 0.149 * r.size, m = [0, 1].map((k) => (P(11)[k] + P(12)[k]) / 2);
    const arm = (s) => {
      const S = 11 + s, E = 13 + s, H = 15 + s, a = W(S), b = W(E), c = W(H);
      const cos = ((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]) + (a[2] - b[2]) * (c[2] - b[2])) / d(a, b) / d(b, c);
      return `x${((P(H)[0] - m[0]) / u).toFixed(2).padStart(6)} y${((P(H)[1] - m[1]) / u).toFixed(2).padStart(6)} z${((a[2] - c[2]) / 0.36).toFixed(2).padStart(6)} ext ${(d(a, c) / 0.36).toFixed(2)} elbow ${(Math.acos(cos) * 57.3).toFixed(0).padStart(4)} rise ${((P(H)[1] - P(E)[1]) / u).toFixed(2).padStart(5)} fore2D ${(d(P(H), P(E)) / u).toFixed(2)} upper2D ${(d(P(S), P(E)) / u).toFixed(2)}`;
    };
    console.log(`${r.name.padEnd(7)}${r.size}${r.flip ? 'm' : ' '} L ${arm(0)} | R ${arm(1)}`);
  }
} finally { await browser.close(); vite.kill(); }
