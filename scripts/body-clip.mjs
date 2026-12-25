#!/usr/bin/env node
/**
 * Builds the synthetic webcam clip used by body-latency.mjs, with exactly known movement onsets.
 *   node scripts/body-clip.mjs <dir>        <dir> holds person.png, punch.png, shield.png, ultra1.png (cut-outs, alpha)
 * Writes <dir>/clip.y4m (640x480, 60 fps, about 1 GB) and <dir>/clip.json. The frame number is painted in the top-left corner.
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { chromiumPath } from './body-browser.mjs';

const dir = process.argv[2];
if (!dir) { console.error('usage: body-clip.mjs <dir>'); process.exit(1); }
const FPS = 60;
const ease = (s) => (s <= 0 ? 0 : s >= 1 ? 1 : s * s * s * (10 - 15 * s + 6 * s * s)); // minimum-jerk, how people move

// ── script of the performance. x, y in metres (y = body height offset), t in seconds.
const marks = [], xs = [], ys = [], poses = [];
let t = 3, x = 0; // 3 s of standing still first, for calibration
const mark = (name, at = t, extra = {}) => marks.push({ name, frame: Math.round(at * FPS), ...extra });
const step = (to, dur) => {
  const from = x, t0 = t; x = to;
  mark(to === 0 ? 'lane0' : to > 0 ? 'lane1' : 'lane-1', t0, { dur });
  xs.push((q) => (to - from) * ease((q - t0) / dur)); t += dur + 0.7;
};
const jump = (dip, v) => {
  const t0 = t, tDip = 0.22, a = v * v / (2 * (dip + 0.05)), tPush = v / a, t1 = t0 + tDip, t2 = t1 + tPush;
  const fall = (v + Math.sqrt(v * v + 2 * 9.81 * 0.05)) / 9.81, t3 = t2 + fall;
  mark('jump', t1, { v, takeoff: Math.round(t2 * FPS), dipStart: Math.round(t0 * FPS) });
  ys.push((q) => {
    if (q < t0) return 0;
    if (q < t1) return -dip * ease((q - t0) / tDip);
    if (q < t2) return -dip + a * (q - t1) ** 2 / 2;
    if (q < t3) { const s = q - t2; return 0.05 + v * s - 9.81 * s * s / 2; }
    const s = (q - t3) / 0.45; return s < 1 ? -0.1 * Math.sin(Math.PI * s) : 0; // knees give on landing
  });
  t = t3 + 0.45 + 0.6;
};
const duck = (depth, down) => {
  const t0 = t; mark('duck', t0, { dur: down });
  const t1 = t0 + down + 0.45; mark('duckEnd', t1);
  ys.push((q) => -depth * (ease((q - t0) / down) - ease((q - t1) / 0.4))); t = t1 + 0.4 + 0.6;
};
const nothing = (name, dur, fx, fy) => { const t0 = t; mark('none', t0, { what: name, end: Math.round((t0 + dur) * FPS) });
  if (fx) xs.push((q) => (q > t0 && q < t0 + dur ? fx(q - t0) : 0)); if (fy) ys.push((q) => (q > t0 && q < t0 + dur ? fy(q - t0) : 0)); t += dur + 0.4; };
const cut = (img, name) => { mark(name, t, { cut: true }); poses.push({ img, from: t, to: t + 0.5 }); t += 0.5 + 0.7; };

step(0.5, 0.4); step(0, 0.4); step(-0.5, 0.4); step(0, 0.4);
jump(0.15, 2.2); duck(0.45, 0.35);
step(0.45, 0.3); step(-0.45, 0.45); step(0, 0.3);
jump(0.1, 1.8); duck(0.4, 0.45);
nothing('sway', 2, (s) => 0.06 * Math.sin(2 * Math.PI * 0.8 * s));
nothing('bob', 2, null, (s) => -0.02 * (1 - Math.cos(2 * Math.PI * 2 * s)));
nothing('shallow dip', 0.6, null, (s) => -0.15 * Math.sin(Math.PI * s / 0.6) ** 2);
jump(0.2, 2.6); duck(0.5, 0.3); jump(0.12, 2.0);
step(0.6, 0.55); step(0, 0.55); step(-0.6, 0.55); step(0, 0.35);
cut('punch', 'strike'); cut('shield', 'shield'); cut('ultra1', 'ultra'); cut('punch', 'strike');
const total = Math.ceil((t + 0.5) * FPS);

const frames = [];
for (let i = 0; i < total; i++) {
  const q = i / FPS;
  frames.push({
    i, x: xs.reduce((a, f) => a + f(q), 0), y: ys.reduce((a, f) => a + f(q), 0),
    img: poses.find((p) => q >= p.from && q < p.to)?.img ?? 'person',
  });
}

const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-',
  '-pix_fmt', 'yuv420p', '-r', String(FPS), join(dir, 'clip.y4m')], { stdio: ['pipe', 'inherit', 'inherit'] });
const browser = await chromium.launch({ executablePath: chromiumPath() });
const page = await browser.newPage();
const url = (n) => `data:image/png;base64,${readFileSync(join(dir, `${n}.png`)).toString('base64')}`;
await page.evaluate(async (src) => {
  const load = async (s) => { const i = new Image(); i.src = s; await i.decode(); return i; };
  const img = {}; for (const k in src) img[k] = await load(src[k]);
  const c = new OffscreenCanvas(640, 480), g = c.getContext('2d');
  const room = new OffscreenCanvas(640, 480), r = room.getContext('2d');
  r.fillStyle = '#b9b2a4'; r.fillRect(0, 0, 640, 400); r.fillStyle = '#7d6248'; r.fillRect(0, 400, 640, 80);
  r.fillStyle = '#e9edf2'; r.fillRect(60, 60, 130, 150); r.fillStyle = '#5b4636'; r.fillRect(470, 150, 120, 250);
  r.fillStyle = '#8b3b3b'; for (let i = 0; i < 9; i++) r.fillRect(478 + i * 12, 170, 9, 60);
  r.fillStyle = '#4f6b4c'; r.beginPath(); r.arc(120, 330, 45, 0, 7); r.fill();
  // person.png: feet at y = 1470 of 1536, head top at 45; drawn 1.75 m tall = 370 px.
  const PX = 370 / 1.75, K = 370 / 1425, FOOT = 1470, HIP = 800, floor = 455;
  window.frame = async ({ i, x, y, img: name }) => {
    g.drawImage(room, 0, 0);
    const p = img[name], k = K, w = 1024 * k;
    // The raw camera picture is not mirrored: the player's right is on the left.
    const left = 320 - x * PX - w / 2;
    const lift = Math.max(0, y - 0.05) * PX, down = Math.min(0.05, y) * PX; // up to 5 cm on tiptoe, then airborne
    const hipY = floor - (FOOT - HIP) * k - down - lift, foot = floor - lift;
    g.drawImage(p, 0, HIP, 1024, FOOT + 30 - HIP, left, hipY, w, foot - hipY + 30 * k);
    g.drawImage(p, 0, 0, 1024, HIP + 1, left, hipY - HIP * k, w, HIP * k + 1);
    for (let b = 0; b < 16; b++) { g.fillStyle = (i >> (15 - b)) & 1 ? '#fff' : '#000'; g.fillRect(b * 8, 0, 8, 8); }
    const buf = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.95 })).arrayBuffer());
    let s = ''; for (let j = 0; j < buf.length; j += 8192) s += String.fromCharCode(...buf.subarray(j, j + 8192));
    return btoa(s);
  };
}, { person: url('person'), punch: url('punch'), shield: url('shield'), ultra1: url('ultra1') });
for (const f of frames) {
  const jpg = Buffer.from(await page.evaluate((a) => window.frame(a), f), 'base64');
  if (f.i === 0) writeFileSync(join(dir, 'frame0.jpg'), jpg);
  if (!ff.stdin.write(jpg)) await new Promise((res) => ff.stdin.once('drain', res));
}
ff.stdin.end();
await new Promise((res) => ff.on('close', res));
await browser.close();
writeFileSync(join(dir, 'clip.json'), JSON.stringify({ fps: FPS, total, marks }, null, 1));
console.log(`${total} frames, ${marks.length} marks`);
