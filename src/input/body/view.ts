/** Calibration screen and the small in-game preview, rendered into the slot given by the UI. */
import './body.css';
import { t } from '../../i18n';
import { figure } from '../../ui/howto.ts';
import type { PoseMsg } from './protocol';

export const TRY = ['left', 'right', 'jump', 'duck', 'strike', 'shield', 'ultra'] as const;
export type TryKey = (typeof TRY)[number];

const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => {
  const e = document.createElement(tag);
  e.className = cls; e.textContent = text;
  return e;
};

export class BodyView {
  readonly root = el('div', 'bc');
  private stage = el('div', 'bc-stage');
  private canvas = el('canvas', 'bc-skel');
  private g = this.canvas.getContext('2d')!;
  private title = el('div', 'bc-title');
  private sub = el('div', 'bc-sub');
  private bar = el('div', 'bc-bar');
  private fill = el('i', '');
  private list = el('ul', 'bc-list');
  private go = el('button', 'bc-go', t('cam.go'));
  private back = el('button', 'bc-back', '←');
  private label = el('b', '');
  private ms = el('span', '');
  private items = new Map<TryKey, HTMLElement>();
  private labelTimer = 0;
  private shown = '';
  onSkip: () => void = () => {};
  onCancel: () => void = () => {};

  constructor(private slot: HTMLElement, video: HTMLVideoElement) {
    video.classList.add('bc-video');
    this.bar.append(this.fill);
    this.go.type = 'button';
    this.go.onclick = () => this.onSkip();
    this.back.type = 'button';
    this.back.setAttribute('aria-label', t('back'));
    this.back.onclick = () => this.onCancel();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const k of TRY) {
      const li = el('li', ''); li.dataset.k = k;
      li.innerHTML = figure(k, still);
      li.append(el('span', '', t(`cam.try.${k}`)));
      this.items.set(k, li); this.list.append(li);
    }
    const chip = el('div', 'bc-chip');
    chip.append(this.label, this.ms);
    this.stage.append(video, this.canvas, chip);
    this.root.append(this.back, this.title, this.stage, this.sub, this.bar, this.list, this.go);
    slot.append(this.root);
    slot.classList.add('big');
    this.phase('load');
    addEventListener('keydown', this.onKey, true);
  }

  private onKey = (e: KeyboardEvent) => {
    const p = this.root.dataset.phase, enter = e.key === 'Enter' && (p === 'try' || p === 'learn'), esc = e.key === 'Escape' && p !== 'play';
    if (!enter && !esc) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (enter) this.onSkip(); else this.onCancel();
  };

  phase(p: 'load' | 'cal' | 'learn' | 'try' | 'play') {
    this.root.dataset.phase = p;
    this.go.textContent = t(p === 'learn' ? 'cam.skip' : 'cam.go');
    if (p === 'load') this.say(t('cam.starting'), t('cam.allow'));
    if (p === 'try') { this.say(t('cam.tryTitle'), t('cam.trySub')); }
    if (p === 'play') { this.slot.classList.remove('big'); this.setLabel(''); }
  }
  say(title: string, sub: string) {
    if (this.shown === title + sub) return;
    this.shown = title + sub;
    this.title.textContent = title; this.sub.textContent = sub;
  }
  /** One of the two moves the game learns from this player. */
  learn(k: 'shield' | 'ultra', hint: 'rest' | 'show' | 'hold' | 'same' | 'done', f: number) {
    this.root.dataset.learn = k; this.progress(f);
    this.say(t(`cam.learn.${k}`), t(`cam.learn.${hint}`));
  }
  progress(f: number) { this.fill.style.transform = `scaleX(${f.toFixed(3)})`; }
  tick(k: TryKey): boolean {
    this.items.get(k)?.classList.add('done');
    return [...this.items.values()].every((i) => i.classList.contains('done'));
  }
  flash(text: string) {
    this.setLabel(text);
    clearTimeout(this.labelTimer);
    this.labelTimer = window.setTimeout(() => this.setLabel(''), 650);
  }
  warn(text: string) { if (this.label.textContent !== text) { clearTimeout(this.labelTimer); this.setLabel(text); } }
  private setLabel(t: string) { this.label.textContent = t; this.stage.classList.toggle('hot', !!t); }
  latency(ms: number) { const s = `${Math.round(ms)} ms`; if (this.ms.textContent !== s) this.ms.textContent = s; }

  draw(m: PoseMsg) {
    const c = this.canvas, h = 240, w = Math.round(h * m.aspect), g = this.g;
    if (c.width !== w) { c.width = w; c.height = h; this.stage.style.aspectRatio = String(m.aspect); }
    g.clearRect(0, 0, w, h);
    const l = m.lm;
    if (!l) return;
    g.lineWidth = 5; g.lineCap = 'round'; g.strokeStyle = '#2FE6C8';
    g.beginPath();
    for (const [a, b] of BONES) {
      if (l[a * 4 + 3] < 0.4 || l[b * 4 + 3] < 0.4) continue;
      g.moveTo(l[a * 4] * w, l[a * 4 + 1] * h); g.lineTo(l[b * 4] * w, l[b * 4 + 1] * h);
    }
    g.stroke();
    g.fillStyle = '#FFB52E';
    for (const i of [15, 16]) if (l[i * 4 + 3] >= 0.4) { g.beginPath(); g.arc(l[i * 4] * w, l[i * 4 + 1] * h, 7, 0, 7); g.fill(); }
  }

  destroy() {
    clearTimeout(this.labelTimer);
    removeEventListener('keydown', this.onKey, true);
    this.slot.classList.remove('big');
    this.root.remove();
  }
}
