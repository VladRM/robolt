/**
 * "Cum te miști": animated figures and cards for playing with the body.
 * Every move and sentence follows src/input/body/gestures.ts; change them together.
 * The figure faces the player like a mirror image, so screen right is the player's right.
 * No DOM beyond strings and no CSS import: the calibration panel uses the figures too.
 */
export type FigureKey = 'prep' | 'lanes' | 'left' | 'right' | 'jump' | 'duck' | 'strike' | 'shield' | 'ultra';

const INK = '#23263A', IVORY = '#F4E6CF', TURQ = '#22E3DC', BRASS = '#D9962E', GOLD = '#FFC52E', CORAL = '#FF4B3E';
type P = [number, number];
type Limb = [P, P, P];
/** head, the two arms (shoulder, elbow, wrist) and legs (hip, knee, foot); L = screen left. */
interface Pose { head: P; aL: Limb; aR: Limb; lL: Limb; lR: Limb }

const STAND: Pose = {
  head: [70, 27],
  aL: [[55, 52], [45, 68], [43, 84]], aR: [[85, 52], [95, 68], [97, 84]],
  lL: [[62, 82], [61, 101], [59, 119]], lR: [[78, 82], [79, 101], [81, 119]],
};
const pose = (p: Partial<Pose>, base = STAND): Pose => ({ ...base, ...p });
const map = (p: Pose, f: (q: P) => P): Pose => {
  const l = (a: Limb): Limb => [f(a[0]), f(a[1]), f(a[2])];
  return { head: f(p.head), aL: l(p.aL), aR: l(p.aR), lL: l(p.lL), lR: l(p.lR) };
};

const r = (n: number) => Math.round(n * 10) / 10;
const chain = (a: P[]) => 'M' + a.map((q) => `${r(q[0])} ${r(q[1])}`).join('L');
const dot = ([x, y]: P) => `M${r(x)} ${r(y)}l0 .01`;

/** Loop timing: rest, move, hold the end pose longest, return. */
const T2 = 'keyTimes="0;.18;.36;.86;1"', DUR = '2.6s';
const anim = (attr: string, v: (string | number)[], times = T2, dur = DUR) =>
  v.every((x) => x === v[0]) ? '' : `<animate attributeName="${attr}" values="${v.join(';')}" ${times} dur="${dur}" repeatCount="indefinite"/>`;
const loop = <T>(a: T, b: T): T[] => [a, a, b, b, a];

interface Hands { l?: number; r?: number }
interface Look { arms?: 'L' | 'R' | 'LR' | ''; legs?: boolean; hands?: Hands[] }

/** The robot, moving through `frames` (one frame = a still). */
function robot(frames: Pose[], look: Look, times = T2, dur = DUR): string {
  const path = (d: (p: Pose) => string, color: string, w: number, fill = 'none') => {
    const all = frames.map(d);
    return `<path d="${all[0]}" fill="${fill}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${anim('d', all, times, dur)}</path>`;
  };
  const limb = (d: (p: Pose) => string, lit: boolean, w: number) => path(d, INK, w + 4.5) + path(d, lit ? TURQ : IVORY, w);
  const hand = (side: 'l' | 'r', lit: boolean) => {
    const at = (p: Pose) => dot((side === 'l' ? p.aL : p.aR)[2]);
    const size = frames.map((_, i) => look.hands?.[i]?.[side] ?? 12);
    const ring = (color: string, grow: number) => `<path d="${at(frames[0])}" fill="none" stroke="${color}" stroke-width="${size[0] + grow}" stroke-linecap="round">` +
      anim('d', frames.map(at), times, dur) + anim('stroke-width', size.map((s) => s + grow), times, dur) + '</path>';
    return ring(INK, 4.5) + ring(lit ? TURQ : BRASS, 0);
  };
  const arms = look.arms ?? '', L = arms.includes('L'), R = arms.includes('R');
  const torso = (p: Pose) => chain([p.aL[0], p.aR[0], p.lR[0], p.lL[0]]) + 'Z';
  const head = frames.map((p) => `${r(p.head[0])} ${r(p.head[1])}`);
  return limb((p) => chain(p.lL), !!look.legs, 9) + limb((p) => chain(p.lR), !!look.legs, 9) +
    path(torso, INK, 17, IVORY) + path(torso, IVORY, 11, IVORY) +
    path((p) => dot([p.head[0], (p.aL[0][1] + p.lL[0][1]) / 2]), BRASS, 11) +
    `<g transform="translate(${head[0]})">` +
    (head.every((h) => h === head[0]) ? '' : `<animateTransform attributeName="transform" type="translate" values="${head.join(';')}" ${times} dur="${dur}" repeatCount="indefinite"/>`) +
    `<circle cx="-16" r="5" fill="${BRASS}" stroke="${INK}" stroke-width="2.2"/><circle cx="16" r="5" fill="${BRASS}" stroke="${INK}" stroke-width="2.2"/>` +
    `<circle r="16" fill="${IVORY}" stroke="${INK}" stroke-width="2.4"/><rect x="-11" y="-6" width="22" height="12" rx="6" fill="${INK}"/>` +
    `<circle cx="-4.5" r="2.6" fill="${TURQ}"/><circle cx="4.5" r="2.6" fill="${TURQ}"/></g>` +
    limb((p) => chain(p.aL), L, 8.5) + limb((p) => chain(p.aR), R, 8.5) + hand('l', L) + hand('r', R);
}

const arrow = (d: string, head: string) =>
  `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}${head}" stroke="${INK}" stroke-width="8"/><path d="${d}${head}" stroke="${GOLD}" stroke-width="4"/></g>`;
/** Shown only while the end pose is held. */
const atEnd = (body: string, moving: boolean) => !moving ? body :
  `<g opacity="0">${anim('opacity', [0, 0, 1, 1, 0])}${body}</g>`;
const floor = `<path d="M22 126H118" stroke="#6C7090" stroke-width="3" stroke-linecap="round" fill="none"/>`;

interface Move { from: Pose; to: Pose; look: Look; hands?: [Hands, Hands]; fx?: string; always?: string }

const squat = pose({
  head: [70, 55],
  aL: [[55, 79], [42, 90], [53, 98]], aR: [[85, 79], [98, 90], [87, 98]],
  lL: [[61, 105], [40, 103], [52, 119]], lR: [[79, 105], [100, 103], [88, 119]],
});
const hop = map(pose({
  aL: [[55, 52], [40, 45], [32, 31]], aR: [[85, 52], [100, 45], [108, 31]],
  lL: [[62, 82], [52, 96], [61, 107]], lR: [[78, 82], [88, 96], [79, 107]],
}), ([x, y]) => [x, y - 9]);
const punch = pose({ aR: [[85, 52], [112, 66], [94, 70]] });
const cross = pose({ aL: [[55, 52], [42, 79], [87, 54]], aR: [[85, 52], [98, 79], [53, 54]] });
const push = pose({ aL: [[55, 52], [47, 62], [56, 66]], aR: [[85, 52], [93, 62], [84, 66]] });

/** A fist seen from the front, so that the punch is not read as a ball or a button. */
const FIST = `<g transform="translate(94 68)" fill="${TURQ}" stroke="${INK}" stroke-width="2.5">` +
  [-13.5, -4.5, 4.5, 13.5].map((x) => `<rect x="${x - 4.5}" y="-18" width="9" height="16" rx="4.5"/>`).join('') +
  `<rect x="-19" y="-8" width="38" height="25" rx="9"/><path d="M-19 4C-8 0 6 2 8 8S2 13 -4 11" fill="${TURQ}"/></g>`;

/** Open palm with fingers, so that the push cannot be mistaken for fists. */
const palm = (x: number, s: 1 | -1) => `<g transform="translate(${x} 66) scale(${s} 1)">` +
  `<g fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"><path d="M-7 -6v-12M0 -8v-14M7 -6v-12M9 4l8 -7"/></g>` +
  `<circle r="13" fill="${TURQ}" stroke="${INK}" stroke-width="2.5"/>` +
  `<g fill="none" stroke="${TURQ}" stroke-width="5" stroke-linecap="round"><path d="M-7 -6v-12M0 -8v-14M7 -6v-12M9 4l8 -7"/></g></g>`;

const MOVES: Record<'jump' | 'duck' | 'strike' | 'shield' | 'ultra', Move> = {
  jump: { from: STAND, to: hop, look: { legs: true }, always: arrow('M124 92V34', 'M115 44L124 33L133 44') },
  duck: { from: STAND, to: squat, look: { legs: true }, always: arrow('M124 38V98', 'M115 88L124 99L133 88') },
  strike: {
    from: STAND, to: punch, look: { arms: 'R' }, hands: [{}, { r: 26 }],
    fx: FIST + `<path d="M108 45l8 -9M119 59l12 -3M119 81l11 6M98 91l3 11M87 43l-2 -10" stroke="${GOLD}" stroke-width="5" stroke-linecap="round" fill="none"/>`,
  },
  shield: {
    from: STAND, to: cross, look: { arms: 'LR' },
    fx: `<path d="M70 6C92 16 110 18 126 18V66C124 96 100 114 70 124C40 114 16 96 14 66V18C30 18 48 16 70 6Z" fill="rgba(34,227,220,.16)" stroke="${TURQ}" stroke-width="3.5" stroke-linejoin="round"/>`,
  },
  ultra: {
    from: STAND, to: push, look: { arms: 'LR' }, hands: [{}, { l: 14, r: 14 }],
    fx: palm(52, -1) + palm(88, 1) +
      `<path d="M70 92v14M52 90l-9 13M88 90l9 13M26 62H12M114 62h14M30 42l-12 -8M110 42l12 -8" stroke="${GOLD}" stroke-width="5" stroke-linecap="round" fill="none"/>`,
  },
};

const svg = (w: number, body: string, cls = '') =>
  `<svg class="fig ${cls}" viewBox="0 0 ${w} 132" aria-hidden="true" focusable="false">${body}</svg>`;
/** Two still pictures, start and end, for people who ask for less motion. */
const stills = (a: string, b: string) => svg(290, a + `<g transform="translate(150)">${b}</g>` + arrow('M136 66h14', 'M145 60l6 6l-6 6'), 'two');

function step(side: -1 | 0 | 1): Pose { return map(STAND, ([x, y]) => [70 + (x - 70) * 0.72 + side * 40, 30 + y * 0.72]); }
const lane = (x: number, lit: number[] | string) =>
  `<rect x="${x - 18}" y="118" width="36" height="10" rx="5" fill="#4A4E66" stroke="${INK}" stroke-width="2"/>` +
  `<rect x="${x - 18}" y="118" width="36" height="10" rx="5" fill="${TURQ}" ${typeof lit === 'string' ? `opacity="${lit}"` : `opacity="${lit[0]}"`}>` +
  (typeof lit === 'string' ? '' : anim('opacity', lit, LT, LD)) + '</rect>';
const LT = 'keyTimes="0;.08;.18;.38;.48;.58;.68;.88;1"', LD = '4.2s';
const sideArrow = (s: 1 | -1) => s > 0
  ? arrow('M98 16h30', 'M119 8l10 8l-10 8') : arrow('M42 16H12', 'M21 8l-10 8l10 8');

function lanes(dir: -1 | 0 | 1, still: boolean): string {
  const tiles = (at: number) => [-1, 0, 1].map((s) => lane(70 + s * 40, s === at ? '1' : '0')).join('');
  const one = (s: -1 | 0 | 1) => tiles(s) + robot([step(s)], { legs: s !== 0 }) + (s ? sideArrow(s) : '');
  if (still) return stills(one(dir ? 0 : -1), one(dir || 1));
  if (dir) {
    return svg(140, lane(70 - dir * 40, '0') + lane(70, '0') + lane(70 + dir * 40, '0') +
      `<rect x="52" y="118" width="36" height="10" rx="5" fill="${TURQ}">${anim('x', loop(52, 52 + dir * 40))}</rect>` +
      robot(loop(step(0), step(dir)), { legs: true }) + sideArrow(dir));
  }
  const at = [0, 0, -1, -1, 0, 0, 1, 1, 0] as const;
  return svg(140, [-1, 0, 1].map((s) => lane(70 + s * 40, at.map((a) => (a === s ? 1 : 0)))).join('') +
    robot(at.map(step), { legs: true }, LT, LD) + sideArrow(-1) + sideArrow(1));
}

let clipId = 0;
/** Too close (knees cut off) -> step back until the knees are inside the camera picture. */
function prep(still: boolean): string {
  const near = map(STAND, ([x, y]) => [70 + (x - 70) * 1.75, 12 + (y - 27) * 1.75 + 36]);
  const good = map(STAND, ([x, y]) => [70 + (x - 70) * 0.86, 14 + y * 0.86]);
  const frame = (color: string) => `<rect x="12" y="6" width="116" height="108" rx="12" fill="none" stroke="${color}" stroke-width="5"/>`;
  const screen = (frames: Pose[]) => {
    const id = `td-cam-${++clipId}`;
    return `<clipPath id="${id}"><rect x="12" y="6" width="116" height="108" rx="12"/></clipPath>` +
      `<rect x="12" y="6" width="116" height="108" rx="12" fill="#3B3F59"/><g clip-path="url(#${id})">${robot(frames, {})}</g>`;
  };
  const badge = (ok: boolean) => `<circle cx="120" cy="112" r="15" fill="${ok ? TURQ : CORAL}" stroke="${INK}" stroke-width="3"/>` +
    `<path d="${ok ? 'M112 112l6 6l10 -12' : 'M114 106l12 12M126 106l-12 12'}" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (still) return stills(screen([near]) + frame(CORAL) + badge(false), screen([good]) + frame(TURQ) + badge(true));
  return svg(140, screen(loop(near, good)) + frame(BRASS) + atEnd(frame(TURQ) + badge(true), true));
}

/** One figure: looping, or (reduced motion) a start and an end still side by side. */
export function figure(key: FigureKey, still = false): string {
  if (key === 'prep') return prep(still);
  if (key === 'lanes') return lanes(0, still);
  if (key === 'left' || key === 'right') return lanes(key === 'left' ? -1 : 1, still);
  const m = MOVES[key];
  const hands = m.hands ?? [{}, {}];
  if (still) {
    return stills(floor + robot([m.from], { ...m.look, arms: '', legs: false, hands: [hands[0]] }),
      floor + (key === 'shield' ? m.fx : '') + robot([m.to], { ...m.look, hands: [hands[1]] }) + (key !== 'shield' ? m.fx ?? '' : '') + (m.always ?? ''));
  }
  const body = robot(loop(m.from, m.to), { ...m.look, hands: loop(hands[0], hands[1]) });
  const fx = m.fx ? atEnd(m.fx, true) : '';
  return svg(140, floor + (key === 'shield' ? fx + body : body + fx) + (m.always ?? ''));
}

interface Card { key: FigureKey; title: string; text: string; game?: string }
const CARDS: Card[] = [
  { key: 'prep', title: 'Pregătire', text: 'Stai în mijloc, să te vezi de la cap până la genunchi, nemișcat o clipă.' },
  { key: 'lanes', title: 'Pas în lateral', text: 'Fă un pas într-o parte și rămâi acolo. La mijloc revii pe banda din mijloc.', game: 'Ocolești stâlpii și strângi monede.' },
  { key: 'jump', title: 'Sari sus', text: 'Sari pe loc. O săritură mică ajunge.', game: 'Treci peste bariere.' },
  { key: 'duck', title: 'Ghemuiește-te bine', text: 'Îndoaie genunchii, stai jos cât treci, apoi ridică-te.', game: 'Aluneci pe sub bare.' },
  { key: 'strike', title: 'Pumn rapid', text: 'Lovește repede cu o singură mână, apoi trage-o înapoi.', game: 'Dobori gândacii din fața ta.' },
  { key: 'shield', title: 'Scut în cruce', text: 'Încrucișează brațele la piept când focul e aproape, apoi lasă-le jos.', game: 'Trimiți focul înapoi.' },
  { key: 'ultra', title: 'Raza cu palmele', text: 'Când RAZA strălucește, împinge ambele palme drept spre cameră și ține o clipă.', game: 'Spargi Colosul și mături banda ta.' },
];
const ROOM = ['Lumină din față', 'Loc liber în jur', 'Nimic fragil aproape', 'Un singur jucător în cadru'];

export function guideCards(still: boolean): string {
  return CARDS.map((c) => `<li class="hw hw-${c.key}">
    <div class="hwArt">${figure(c.key, still)}</div>
    <div class="hwText"><h3>${c.title}</h3><p>${c.text}</p>${c.game ? `<p class="hwGame">${c.game}</p>` : `<ul>${ROOM.map((t) => `<li>${t}</li>`).join('')}</ul>`}</div>
  </li>`).join('') + `<li class="hw hwTip">
    <h3>Nu le încurca!</h3>
    <p><b>Scut</b> = brațele încrucișate.</p>
    <p><b>Raza</b> = ambele mâini împinse înainte, odată.</p>
    <p class="hwSmall">Dacă vine un foc sau Raza nu e gata, împingerea face scut.</p>
  </li>`;
}
