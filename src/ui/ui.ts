import '@fontsource/lilita-one';
import '@fontsource-variable/nunito';
import './ui.css';
import { icons } from './icons.ts';
import { guideCards } from './howto.ts';
import type { ControlMode, HudState, Popup, RunResult, Ui, UiCallbacks } from '../contracts.ts';

type Screen = 'loading' | 'menu' | 'play' | 'pause' | 'results';
type Tone = 'normal' | 'ultra' | 'boss' | 'win';

// ───────────── display text
// Lilita One has no ă ș ț, so those are built from the base letter plus a drawn mark.
const COMPOSED: Record<string, [string, 'breve' | 'comma']> = {
  'ă': ['a', 'breve'], 'Ă': ['A', 'breve'], 'ș': ['s', 'comma'], 'Ș': ['S', 'comma'],
  'ț': ['t', 'comma'], 'Ț': ['T', 'comma'], 'ş': ['s', 'comma'], 'Ş': ['S', 'comma'],
  'ţ': ['t', 'comma'], 'Ţ': ['T', 'comma'],
};
const MARK_PATH = { breve: 'M7 5Q16 17 25 5', comma: 'M17 5Q19 11 12 16' };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** HTML for a string set in the display font. */
function disp(text: string): string {
  const word = (w: string) => Array.from(w, (ch) => {
    const c = COMPOSED[ch];
    if (!c) return esc(ch);
    const [base, mark] = c;
    const cap = base !== base.toLowerCase() ? ' cap' : '';
    return `<span class="dc ${mark}${cap}">${base}<svg viewBox="0 0 32 22" aria-hidden="true">` +
      `<path class="o" d="${MARK_PATH[mark]}"/><path class="f" d="${MARK_PATH[mark]}"/></svg></span>`;
  }).join('');
  const html = text.split(' ').map((w) => `<span class="w">${word(w)}</span>`).join(' ');
  return `<span class="disp" aria-hidden="true">${html}</span><span class="sr">${esc(text)}</span>`;
}

function make<T extends HTMLElement = HTMLDivElement>(cls: string, html = '', tag = 'div'): T {
  const e = document.createElement(tag) as T;
  e.className = cls;
  e.innerHTML = html;
  return e;
}
const q = <T extends Element = HTMLElement>(root: Element, sel: string) => root.querySelector(sel) as unknown as T;
const num = (n: number) => Math.round(n).toLocaleString('ro-RO');
const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
/** Set once the player has confirmed the "Cum te miști" guide. */
const HOWTO = 'turbodor.howto.v1';
const howtoSeen = () => { try { return localStorage.getItem(HOWTO) === '1'; } catch { return false; } };

let logoId = 0;
// each copy needs its own gradient: a paint server inside a display:none screen does not render
const logo = (id = `td-gold-${++logoId}`) => `
<svg class="logo" viewBox="0 0 620 330" role="img" aria-label="TURBODOR">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFFDF6"/><stop offset=".5" stop-color="#F4E6CF"/>
    <stop offset=".54" stop-color="#FFD765"/><stop offset="1" stop-color="#E9A126"/>
  </linearGradient></defs>
  <g class="streaks" stroke="#23263A" stroke-width="6" stroke-linecap="round">
    <rect x="6" y="66" width="92" height="17" rx="8" fill="#22E3DC"/>
    <rect x="34" y="99" width="62" height="15" rx="7" fill="#F4E6CF"/>
    <rect x="12" y="214" width="128" height="19" rx="9" fill="#FF4B3E"/>
    <rect x="62" y="252" width="86" height="15" rx="7" fill="#22E3DC"/>
  </g>
  <g transform="skewX(-10)" font-family="'Lilita One', sans-serif" stroke-linejoin="round">
    ${[['TURBO', 128, 140, 162, 440], ['DOR', 222, 298, 196, 320]].map(([t, x, y, size, len]) => `
    <g font-size="${size}">
      <text x="${x}" y="${+y + 13}" textLength="${len}" lengthAdjust="spacingAndGlyphs" fill="#23263A" stroke="#23263A" stroke-width="34">${t}</text>
      <text x="${x}" y="${+y + 7}" textLength="${len}" lengthAdjust="spacingAndGlyphs" fill="#94601C" stroke="#94601C" stroke-width="20">${t}</text>
      <text x="${x}" y="${y}" textLength="${len}" lengthAdjust="spacingAndGlyphs" fill="#D9962E" stroke="#D9962E" stroke-width="20">${t}</text>
      <text x="${x}" y="${y}" textLength="${len}" lengthAdjust="spacingAndGlyphs" fill="url(#${id})" stroke="#23263A" stroke-width="5" paint-order="stroke">${t}</text>
    </g>`).join('')}
  </g>
  <g transform="translate(514 176) scale(3.9) rotate(10 12 12)">${icons.bolt.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
</svg>`;

const kc = (k: string, wide = false) => `<kbd class="kc${wide ? ' wide' : ''}">${k}</kbd>`;

export function createUi(root: HTMLElement, cb: UiCallbacks): Ui {
  const el = make('td');
  el.dataset.screen = 'none';
  el.lang = 'ro';

  // ───────────── HUD
  const hud = make('hud', `
    <div class="tl">
      <div class="scoreRow">
        <div class="score"><span class="scoreNum">0</span></div>
        <div class="combo" data-mult="1">
          <svg viewBox="0 0 40 40"><circle class="back" cx="20" cy="20" r="16"/><circle class="ring" cx="20" cy="20" r="16" pathLength="100" transform="rotate(-90 20 20)"/></svg>
          <b class="mult">×1</b>
        </div>
      </div>
      <div class="hearts" role="img" aria-label="Vieți"></div>
    </div>
    <div class="top">
      <div class="road">
        <div class="track"><div class="fill"></div></div>
        <div class="pips"></div>
        <div class="marker">${icons.hero}</div>
        <div class="goal">${icons.flag}</div>
      </div>
      <div class="boss" hidden>
        <div class="bossName">${icons.crown}<span>${disp('Regina')}</span></div>
        <div class="bossBar"><div class="ghost"></div><div class="hp"></div></div>
      </div>
    </div>
    <div class="tr">
      <button class="round bPause" aria-label="Pauză" title="Pauză">${icons.pause}</button>
      <button class="round bMute" aria-label="Oprește sunetul" aria-pressed="false" title="Sunet">${icons.sound}</button>
    </div>
    <div class="ultra" role="img" aria-label="Raza" hidden>
      <div class="uBtn">
        <div class="uGlow"></div>
        <svg class="uRing" viewBox="0 0 40 40"><circle class="back" cx="20" cy="20" r="17.500"/><circle class="ring" cx="20" cy="20" r="17.500" pathLength="100" transform="rotate(-90 20 20)"/></svg>
        <div class="uIcon">${icons.ultra}</div>
      </div>
      <span class="uLabel">RAZA</span>
      ${kc('E')}
    </div>`);

  const scoreNum = q(hud, '.scoreNum');
  const combo = q(hud, '.combo');
  const multEl = q(hud, '.mult');
  const ring = q<SVGCircleElement>(hud, '.ring');
  const hearts = q(hud, '.hearts');
  const road = q(hud, '.road');
  const roadFill = q(hud, '.road .fill');
  const marker = q(hud, '.marker');
  const pips = q(hud, '.pips');
  const boss = q(hud, '.boss');
  const bossHp = q(hud, '.boss .hp');
  const bossGhost = q(hud, '.boss .ghost');
  const ultra = q(hud, '.ultra');
  const uBtn = q(hud, '.uBtn');
  const uRing = q<SVGCircleElement>(hud, '.uRing .ring');

  // cached HUD values, so that hud() touches the DOM only on change
  let shown = 0, sScore = '0', sMult = 1, sFrac = -1, sHearts = -1, sMax = -1, sCharge = -1, sUltra = 'hidden';
  let sProg = -1, sPips = '', sBoss = -1, bossOn = false;

  // ───────────── popups, hint, banner, hurt
  const popups = make('popups');
  const pool = Array.from({ length: 16 }, () => popups.appendChild(make('pop')));
  let popNext = 0;
  const hintEl = make('hint');
  hintEl.setAttribute('role', 'status');
  let sHint = '';
  const bannerEl = make('banner', `
    <div class="band"></div><div class="word" role="status"></div>`);
  const bannerWord = q(bannerEl, '.word');
  let bannerAnims: Animation[] = [];
  const hurtEl = make('hurtFx');

  // ───────────── screens
  const loading = make('screen loading', `
    ${logo()}
    <div class="loadBar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="loadFill"></div></div>
    <p class="loadText">Se aprind turbinele… <b>0%</b></p>`);

  const menu = make('screen menu', `
    <div class="col">
      ${logo()}
      <p class="tag">Salvează Orașul roboților de Roi!</p>
      <div class="actions">
        <button class="btn primary bPlay">${icons.keys}<span class="lbl">${disp('Joacă')}<small>cu tastele</small></span>${kc('Enter', true)}</button>
        <button class="btn secondary bBody">${icons.camera}<span class="lbl">${disp('Joacă cu corpul')}<small>cu camera web</small></span></button>
      </div>
      <div class="helpRow">
        <button class="btn plain bHow">${icons.body}<span class="lbl">${disp('Cum te miști')}</span></button>
        <div class="best">${icons.star}<span>Record</span><b>0</b></div>
      </div>
      <ul class="legend" aria-label="Comenzi">
        <li><span class="ks">${kc('←')}${kc('→')}</span>schimbă banda</li>
        <li><span class="ks">${kc('↑')}</span>sari</li>
        <li><span class="ks">${kc('↓')}</span>alunecă</li>
        <li><span class="ks">${kc('Space', true)}${kc('F')}</span>lovește</li>
        <li><span class="ks">${kc('D')}</span>scut</li>
        <li><span class="ks">${kc('E')}</span>raza</li>
      </ul>
    </div>`);

  const pause = make('screen pause dim', `
    <div class="card" role="dialog" aria-label="Pauză">
      <h2>${disp('Pauză')}</h2>
      <p class="sub">Trage aer în piept, Dor te așteaptă.</p>
      <div class="actions">
        <button class="btn primary bResume">${icons.play}<span class="lbl">${disp('Continuă')}</span></button>
        <button class="btn secondary bRestart">${icons.restart}<span class="lbl">${disp('De la capăt')}</span></button>
        <button class="btn plain bHow">${icons.body}<span class="lbl">${disp('Cum te miști')}</span></button>
        <div class="pair">
          <button class="btn plain bMenu">${icons.home}<span class="lbl">${disp('Meniu')}</span></button>
          <button class="round bMute" aria-label="Oprește sunetul" aria-pressed="false" title="Sunet">${icons.sound}</button>
        </div>
      </div>
    </div>`);

  const results = make('screen results dim', `
    <div class="card" role="dialog" aria-label="Rezultat">
      <h2></h2>
      <div class="stars" role="img"></div>
      <div class="total"><span class="totalNum">0</span></div>
      <div class="record"></div>
      <dl class="stats"></dl>
      <div class="actions row">
        <button class="btn primary bAgain">${icons.restart}<span class="lbl">${disp('Încă o dată')}</span>${kc('Enter', true)}</button>
        <button class="btn plain bMenu">${icons.home}<span class="lbl">${disp('Meniu')}</span></button>
      </div>
    </div>`);

  const cameraSlot = make('cameraSlot');

  const guide = make('howto', `
    <div class="hwPanel" role="dialog" aria-modal="true" aria-label="Cum te miști">
      <header>
        <button class="round bBack" aria-label="Înapoi" title="Înapoi (Esc)">${icons.back}</button>
        <div><h2>${disp('Cum te miști')}</h2><p>Te vezi ca în oglindă: dreapta ta e în dreapta.</p></div>
      </header>
      <ul class="hwGrid" tabindex="0" aria-label="Mișcările"></ul>
      <footer><button class="btn primary bGot">${icons.play}<span class="lbl">${disp('Am înțeles')}</span></button></footer>
    </div>`);
  guide.hidden = true;
  const guideList = q(guide, '.hwGrid');

  el.append(hurtEl, hud, popups, hintEl, loading, menu, pause, results, bannerEl, cameraSlot, guide);
  root.appendChild(el);

  // ───────────── state
  let screen: Screen | 'none' = 'none';
  let shownAt = 0;
  let countRaf = 0;
  let focusTimer = 0;
  let muted = false;

  // ───────────── "Cum te miști" guide, on top of the menu or the pause screen
  let guideThen: (() => void) | null = null;
  let opener: HTMLElement | null = null;
  const drawGuide = () => { guideList.innerHTML = guideCards(reduced.matches); };
  function openGuide(then: (() => void) | null = null) {
    guideThen = then;
    opener = document.activeElement as HTMLElement | null;
    drawGuide();
    guide.hidden = false;
    guideList.scrollTop = 0;
    for (const c of el.children) (c as HTMLElement).inert = c !== guide;
    q<HTMLButtonElement>(guide, '.bGot').focus({ preventScroll: true });
  }
  function closeGuide(refocus = true) {
    if (guide.hidden) return;
    guide.hidden = true;
    guideThen = null;
    guideList.innerHTML = '';
    for (const c of el.children) (c as HTMLElement).inert = false;
    if (refocus && opener && el.contains(opener)) opener.focus({ preventScroll: true });
  }
  reduced.addEventListener('change', () => { if (!guide.hidden) drawGuide(); });
  // capture phase: while the guide is open no key may reach the menu, the pause screen or the game
  window.addEventListener('keydown', (e) => {
    if (guide.hidden) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); if (!e.repeat) closeGuide(); return; }
    // a held Enter or Space must not click through
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
  }, true);

  function setScreen(s: Screen, focus?: string, focusDelay = 0) {
    closeGuide(false);
    screen = s;
    shownAt = performance.now();
    el.dataset.screen = s;
    cancelAnimationFrame(countRaf);
    clearTimeout(focusTimer);
    const a = document.activeElement as HTMLElement | null;
    if (a && el.contains(a)) a.blur();
    if (s !== 'play' && s !== 'pause') {
      api.hint(null);
      clearFx();
    }
    if (focus) {
      const f = () => q<HTMLButtonElement>(el, focus).focus({ preventScroll: true });
      if (focusDelay) focusTimer = window.setTimeout(f, focusDelay);
      else f();
    }
  }
  function clearFx() {
    for (const p of pool) for (const a of p.getAnimations()) a.cancel();
    for (const a of bannerAnims) a.cancel();
    bannerEl.classList.remove('on');
    for (const a of hurtEl.getAnimations()) a.cancel();
  }

  // ───────────── events
  const click = (sel: string, fn: () => void) => {
    for (const b of el.querySelectorAll<HTMLButtonElement>(sel)) {
      b.addEventListener('click', (e) => {
        // drop focus after a mouse/touch click so that Space keeps meaning "strike"
        if (e.detail > 0) b.blur();
        fn();
      });
    }
  };
  const play = (m: ControlMode) => cb.onPlay(m);
  click('.bPlay', () => play('keys'));
  click('.bBody', () => {
    if (howtoSeen()) play('camera');
    else openGuide(() => play('camera'));
  });
  click('.bHow', () => openGuide());
  click('.bBack', () => closeGuide());
  click('.bGot', () => {
    try { localStorage.setItem(HOWTO, '1'); } catch { /* private mode */ }
    const then = guideThen;
    closeGuide(!then);
    then?.();
  });
  click('.bPause', () => cb.onPause());
  click('.bResume', () => cb.onResume());
  click('.bRestart', () => cb.onRestart());
  click('.bAgain', () => cb.onRestart());
  click('.bMenu', () => cb.onMenu());
  click('.bMute', () => {
    muted = !muted;
    for (const b of el.querySelectorAll('.bMute')) {
      b.innerHTML = muted ? icons.muted : icons.sound;
      b.setAttribute('aria-pressed', String(muted));
      b.setAttribute('aria-label', muted ? 'Pornește sunetul' : 'Oprește sunetul');
    }
    cb.onMute(muted);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (cameraSlot.classList.contains('big')) return;
    // a focused button handles Enter natively
    if (e.target instanceof Element && e.target.closest('button, input, select, textarea, a')) return;
    if (screen === 'menu') play('keys');
    else if (screen === 'pause') cb.onResume();
    else if (screen === 'results' && performance.now() - shownAt > 600) cb.onRestart();
    else return;
    e.preventDefault();
  });

  // ───────────── helpers
  const restartAnim = (e: Element, frames: Keyframe[], duration: number, easing = 'cubic-bezier(.2,1.6,.4,1)') => {
    for (const a of e.getAnimations()) if (!(a instanceof CSSAnimation)) a.cancel();
    return e.animate(reduced.matches ? [{ opacity: 0.4 }, { opacity: 1 }] : frames, { duration, easing });
  };

  function buildHearts(n: number, max: number) {
    if (max !== sMax) {
      hearts.innerHTML = Array.from({ length: max }, () => `<span class="heart">${icons.heartEmpty}<span class="live">${icons.heart}</span></span>`).join('');
      sMax = max;
      sHearts = -1;
    }
    const list = hearts.children;
    for (let i = 0; i < list.length; i++) {
      const h = list[i] as HTMLElement;
      const lost = i >= n;
      const was = h.classList.contains('lost');
      if (lost === was) continue;
      h.classList.toggle('lost', lost);
      h.classList.toggle('breaking', lost && sHearts >= 0);
      if (!lost && sHearts >= 0) restartAnim(h, [{ transform: 'scale(.3)' }, { transform: 'scale(1)' }], 420);
    }
    hearts.setAttribute('aria-label', `Vieți: ${n} din ${max}`);
    sHearts = n;
  }

  // ───────────── API
  const api: Ui = {
    cameraSlot,

    hud(s: HudState) {
      // score counts up towards the real value
      const target = Math.round(s.score);
      if (target < shown) shown = target;
      else if (target > shown) shown += Math.max(1, Math.ceil((target - shown) * 0.16));
      const txt = num(shown);
      if (txt !== sScore) scoreNum.textContent = sScore = txt;

      if (s.mult !== sMult) {
        multEl.textContent = `×${s.mult}`;
        combo.dataset.mult = String(s.mult);
        if (s.mult > sMult) restartAnim(combo, [{ transform: 'scale(1.6) rotate(-14deg)' }, { transform: 'scale(1) rotate(0)' }], 450);
        sMult = s.mult;
      }
      const frac = Math.round(clamp01(s.comboFrac) * 100);
      if (frac !== sFrac) {
        sFrac = frac;
        ring.style.strokeDasharray = `${frac} 100`;
        ring.style.opacity = frac ? '1' : '0';
      }
      if (s.hearts !== sHearts || s.maxHearts !== sMax) buildHearts(s.hearts, s.maxHearts);

      const u = s.ultra;
      const state = !u ? 'hidden' : u.active ? 'active' : u.ready ? 'ready' : 'charging';
      if (state !== sUltra) {
        const was = sUltra;
        sUltra = state;
        ultra.hidden = !u;
        el.classList.toggle('hasUltra', !!u);
        ultra.classList.toggle('ready', state === 'ready');
        ultra.classList.toggle('active', state === 'active');
        ultra.setAttribute('aria-label', state === 'ready' ? 'Raza e gata' : state === 'active' ? 'Raza trage' : 'Raza se încarcă');
        // translate: -50% lives in its own CSS property, so these transforms only move and scale
        if (was === 'hidden') restartAnim(ultra, [{ transform: 'translateY(160%) scale(.4)' }, { transform: 'none' }], 620);
        else if (state === 'ready') restartAnim(uBtn, [{ transform: 'scale(1)' }, { transform: 'scale(1.38) rotate(-10deg)', offset: 0.35 }, { transform: 'scale(1)' }], 520);
      }
      if (u) {
        const c = state === 'ready' ? 100 : Math.round(clamp01(u.charge) * 100);
        if (c !== sCharge) {
          sCharge = c;
          uRing.style.strokeDasharray = `${c} 100`;
          uRing.style.opacity = c ? '1' : '0';
        }
      }

      const hasBoss = s.boss !== null;
      if (hasBoss !== bossOn) {
        bossOn = hasBoss;
        boss.hidden = !hasBoss;
        road.hidden = hasBoss;
        sBoss = -1;
        if (hasBoss) restartAnim(boss, [{ transform: 'translateY(-140%)' }, { transform: 'translateY(0)' }], 600);
      }
      if (s.boss) {
        const hp = clamp01(s.boss.hp / s.boss.max);
        if (hp !== sBoss) {
          if (sBoss > hp) restartAnim(boss, [{ transform: 'translateX(-10px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], 260, 'ease-out');
          sBoss = hp;
          bossHp.style.transform = bossGhost.style.transform = `scaleX(${hp})`;
        }
      } else {
        const p = Math.round(clamp01(s.progress) * 1000) / 1000;
        const key = s.checkpoints.join();
        if (key !== sPips) {
          sPips = key;
          pips.innerHTML = s.checkpoints.map((c) => `<i style="left:${clamp01(c) * 100}%" data-at="${c}"></i>`).join('');
          sProg = -1;
        }
        if (p !== sProg) {
          sProg = p;
          roadFill.style.transform = `scaleX(${p})`;
          marker.style.transform = `translateX(${p * 100}%)`;
          for (const i of pips.children as HTMLCollectionOf<HTMLElement>) i.classList.toggle('done', p >= +i.dataset.at!);
        }
      }
    },

    popup(kind: Popup, text: string, x: number, y: number) {
      const p = pool[popNext];
      popNext = (popNext + 1) % pool.length;
      for (const a of p.getAnimations()) a.cancel();
      p.className = `pop k-${kind}`;
      const calm = kind === 'info';
      p.innerHTML = disp(text);
      p.style.left = `clamp(5.5rem, ${clamp01(x) * 100}%, 100% - 5.5rem)`;
      p.style.top = `clamp(3rem, ${clamp01(y) * 100}%, 100% - 3rem)`;
      const tilt = kind === 'hurt' || calm ? 0 : ((popNext % 2 ? 1 : -1) * (kind === 'near' ? 10 : 6));
      const at = (dy: number, s: number, r = tilt) => `translate(-50%, -50%) translateY(${dy}px) rotate(${r}deg) scale(${s})`;
      const frames: Keyframe[] = calm
        ? [{ opacity: 0, transform: at(6, 1) }, { opacity: 1, transform: at(0, 1), offset: 0.12 }, { opacity: 1, transform: at(0, 1), offset: 0.82 }, { opacity: 0, transform: at(-8, 1) }]
        : reduced.matches
        ? [{ opacity: 1, transform: at(0, 1) }, { opacity: 1, transform: at(0, 1), offset: 0.8 }, { opacity: 0, transform: at(0, 1) }]
        : [
            { opacity: 0, transform: at(14, 0.3, tilt * 3) },
            { opacity: 1, transform: at(-6, 1.22), offset: 0.18 },
            { opacity: 1, transform: at(-14, 1), offset: 0.32 },
            { opacity: 1, transform: at(-38, 1), offset: 0.74 },
            { opacity: 0, transform: at(-74, 0.86) },
          ];
      p.animate(frames, { duration: calm ? 1600 : kind === 'ultra' || kind === 'chain' ? 1100 : 850, easing: 'ease-out' });
    },

    hint(h) {
      const key = h ? `${h.icon}|${h.key}|${h.text}` : '';
      if (key === sHint) return;
      sHint = key;
      hintEl.classList.toggle('on', !!h);
      if (!h) return;
      hintEl.dataset.icon = h.icon;
      hintEl.innerHTML = `${h.key ? kc(esc(h.key), h.key.length > 1) : ''}<span class="hIcon">${icons[h.icon]}</span><span class="hText">${esc(h.text)}</span>`;
      restartAnim(hintEl, [{ transform: 'translateX(-50%) scale(.5)', opacity: 0 }, { transform: 'translateX(-50%) scale(1)', opacity: 1 }], 360);
    },

    banner(text: string, tone: Tone = 'normal') {
      for (const a of bannerAnims) a.cancel();
      bannerEl.className = `banner on t-${tone}`;
      const up = text.toLocaleUpperCase('ro-RO');
      const side = tone === 'boss' ? icons.warning : tone === 'win' ? icons.star : '';
      bannerWord.innerHTML = `${side}<span>${disp(up)}</span>${side}`;
      // long words shrink to fit
      bannerWord.style.setProperty('--len', String(Math.max(5, up.length + (side ? 3 : 0))));
      const dur = tone === 'boss' || tone === 'win' ? 1500 : 900;
      const frames: Keyframe[] = reduced.matches
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
        : [
            { opacity: 0, transform: 'scale(2.4) rotate(-8deg)' },
            { opacity: 1, transform: 'scale(.9) rotate(-3deg)', offset: 0.17 },
            { opacity: 1, transform: 'scale(1.06) rotate(-3deg)', offset: 0.27 },
            { opacity: 1, transform: 'scale(1) rotate(-3deg)', offset: 0.78 },
            { opacity: 0, transform: tone === 'ultra' ? 'scale(1.6, .2)' : 'scale(.6) rotate(4deg)' },
          ];
      const main = bannerWord.animate(frames, { duration: dur, fill: 'both' });
      const back = q(bannerEl, '.band').animate(
        [{ opacity: 0, transform: 'scaleY(0)' }, { opacity: 1, transform: 'scaleY(1)', offset: 0.15 }, { opacity: 1, transform: 'scaleY(1)', offset: 0.8 }, { opacity: 0, transform: 'scaleY(0)' }],
        { duration: dur, fill: 'both' });
      bannerAnims = [main, back];
      main.onfinish = () => bannerEl.classList.remove('on');
    },

    hurt() {
      restartAnim(hurtEl, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0 }], 520, 'ease-out');
      if (!reduced.matches) restartAnim(hearts, [-9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 380, 'linear');
    },

    showLoading(frac: number) {
      if (screen !== 'loading') setScreen('loading');
      const pct = Math.round(clamp01(frac) * 100);
      q(loading, '.loadFill').style.transform = `translateX(${pct - 100}%)`;
      q(loading, '.loadBar').setAttribute('aria-valuenow', String(pct));
      q(loading, '.loadText b').textContent = `${pct}%`;
    },

    showMenu(best: number) {
      q(menu, '.best b').textContent = num(best);
      q(menu, '.best').hidden = best <= 0;
      setScreen('menu', '.menu .bPlay');
    },

    showPlay() {
      setScreen('play');
    },

    showPause() {
      setScreen('pause', '.pause .bResume');
    },

    showResults(r: RunResult) {
      // focus late, so a Space/Enter still held from the run cannot restart it by accident
      setScreen('results', '.results .bAgain', 900);
      results.classList.toggle('won', r.won);
      q(results, 'h2').innerHTML = disp(r.won ? 'Ai reușit!' : 'Mai încearcă!');
      const stars = q(results, '.stars');
      stars.setAttribute('aria-label', `${r.stars} din 3 stele`);
      stars.innerHTML = [0, 1, 2].map((i) => `<span class="star" style="--i:${i}">${icons.starEmpty}${i < r.stars ? `<span class="got">${icons.star}</span>` : ''}</span>`).join('');
      const rec = q(results, '.record');
      rec.classList.toggle('new', r.newBest);
      rec.innerHTML = r.newBest ? `${icons.crown}${disp('Record nou!')}` : `Record: <b>${num(r.best)}</b>`;
      const stat = (label: string, value: string) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
      q(results, '.stats').innerHTML =
        stat('Monede', `${r.orbs}<small>/${r.orbsTotal}</small>`) +
        stat('Gândaci', `${r.smashed}<small>/${r.enemiesTotal}</small>`) +
        stat('Combo maxim', num(r.maxCombo)) +
        stat('Perfecte', num(r.perfects)) +
        stat('Lovituri luate', num(r.hits)) +
        stat('Reveniri', num(r.deaths));
      const out = q(results, '.totalNum');
      out.textContent = '0';
      const t0 = performance.now() + 250;
      const step = (now: number) => {
        const k = reduced.matches ? 1 : clamp01((now - t0) / 1100);
        out.textContent = num(r.score * (1 - (1 - k) ** 3));
        if (k < 1) countRaf = requestAnimationFrame(step);
      };
      countRaf = requestAnimationFrame(step);
    },
  };
  return api;
}
