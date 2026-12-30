import { BEAT_LEN, LANE_W, type Action, type InputSink, type Lane } from '../contracts.ts';
import { build, expand, flyY, parseRows, LEVELS, type BossKind, type Built, type Kind, type Level, type Spawn } from './level.ts';
import { JUMP_G, JUMP_V, T } from './tuning.ts';

export interface Entity {
  id: number; kind: Kind; lane: Lane; beat: number;
  x: number; y: number; d: number;          // d = distance along the track
  state: 'idle' | 'fly' | 'reflect' | 'dead';
  t: number;                                 // time in state
  chain: number; pend: number; judged: boolean; burn: number;
  src: Entity | 'boss' | null;               // shots: who fired it
  fired: boolean; deadBy: string; deadT: number;
  /** Hopper: the lane it waits in, and its leap from 0 (waiting) to 1 (landed). Cargo slides the same way. */ from: Lane; hop: number; /** Up in the air, where only a flying hero meets it. */ air: boolean; seek: boolean; claws?: boolean; /** Press: it came down on the hero. */ struck?: boolean;
}
export type SimEvent =
  | { type: 'orb'; e: Entity; streak: number }
  | { type: 'battery' | 'clear' | 'near' | 'stomp' | 'beam' | 'bruteDie' | 'clang' | 'shot' | 'boom'; e: Entity }
  | { type: 'smash'; e: Entity; perfect: boolean }
  | { type: 'chain'; e: Entity; n: number }
  | { type: 'parry'; e: Entity; perfect: boolean }
  | { type: 'deflect' | 'hop' | 'lunge' | 'lift' | 'cargo' | 'wave' | 'sweep' | 'rayAim' | 'ray' | 'pressAim' | 'pressLock' | 'press'; e: Entity }
  | { type: 'rescue'; e: Entity; n: number; heal: boolean }
  | { type: 'hurt'; hearts: number; e: Entity }
  | { type: 'jump' | 'land' | 'slam' | 'slide' | 'strike' | 'shield' | 'ultraReady' | 'ultraEmpty' | 'ultra' | 'ultraEnd' | 'die' | 'respawn' | 'bossIn' | 'bossDie' | 'win' }
  | { type: 'lane'; dir: number }
  | { type: 'bossHit'; hp: number; x: number }
  /** A phase is over: `phase` begins after a short rage. `last` = only the final blow is left. */
  | { type: 'bossRage'; phase: number; last: boolean }
  | { type: 'section'; index: number; checkpoint: boolean }
  | { type: 'mult'; mult: number; up: boolean }
  | { type: 'points'; pts: number; e: Entity | null };

const HALF_DEPTH: Partial<Record<Kind, number>> = { acid: 0.6, maw: 0.3, pillar: 0.6, brute: 0.75, beetle: 0.6, spitter: 0.55, hopper: 0.6, lunge: 0.9, cargo: 0.6, wasp: 0.6, wave: 0.55, sweep: 0.5 };
/** What a boss does to the road: no body to break, bowl over or blow up. */
const BLOW = new Set<Kind>(['wave', 'sweep', 'ray', 'press']);
const SHOT_LEAD = 2.6, SPITTER_AHEAD = 2;

export class Sim {
  level: Built;
  beat = 0;                 // music clock
  world = 0;                // gameplay clock in beats; lags `beat` during hit-stop, then catches up
  time = 0; bpm = 120; rate = 1; /** Difficulty: how fast the written level runs. */ tempo = 1; /** Difficulty: what every point is worth. */ worth = 1;
  phase: 'run' | 'dead' | 'won' = 'run'; phaseT = 0;
  /** Extra forgiveness for slow inputs (seconds). Camera mode sets this. */
  assist = 0;

  lane: Lane = 0; fromLane: Lane = 0; laneT = -9;
  x = 0; y = 0; vy = 0; airborne = false; slamming = false;
  slideT = -1; duckHeld = false;
  strikeT = 9; strikeHand = 1; shieldT = 9; shieldFree = false; invulnT = 0; hurtT = 9;
  /** World beat at which a fan threw him up, -1 when he is not flying. */ flyAt = -1;
  hearts = T.hearts; ultraT = 9; ultraCd = 0; private bossBurned = false;

  score = 0; combo = 0; maxCombo = 0; orbs = 0; orbStreak = 0; lastOrbT = -9; orbTick = 0;
  smashed = 0; rescued = 0; rescuedTotal = 0; perfects = 0; hits = 0; deaths = 0; orbsTotal = 0; enemiesTotal = 0;
  boss: { kind: BossKind; /** The swoop in progress, if any. */ lunge: Entity | null; /** The sweep in progress, if any. */ sweep: Entity | null; /** Index into the finale's phases. */ phase: number; phases: number; hp: number; max: number; x: number; rel: number; state: 'in' | 'fight' | 'rage' | 'dying'; t: number; hitT: number } | null = null;
  finishBeat = Infinity;

  entities: Entity[] = [];
  events: SimEvent[] = [];
  section = -1;
  private queue: Spawn[] = []; private qi = 0; private nextId = 1;
  private warpT = 0; private warpScale = 1;
  private buf: Partial<Record<Action, number>> = {};
  private loopBeat = 0; private loopN = 0;
  private rageEnd = 0;
  /** `phase`: how far into the boss fight he got, so a fall does not repeat what is done. */
  private cp = { beat: 0, score: 0, orbs: 0, smashed: 0, rescued: 0, perfects: 0, phase: 0 };

  constructor(private def: Level = LEVELS[0]) { this.level = build(def); this.reset(); }
  /** Switch to another level, ready at its start. */
  load(def: Level) { this.def = def; this.level = build(def); this.reset(); }

  get dist() { return this.world * BEAT_LEN; }
  get speed() { return (this.bpm * this.rate / 60) * BEAT_LEN; }
  get flying() { return this.flyAt >= 0; }
  /** High up, until he starts to come down: only things in the air matter. */
  get aloft() { return this.flying && this.world - this.flyAt < T.flyBeats - T.flyFall; }
  get sliding() { return this.slideT >= 0; }
  get striking() { return this.strikeT < T.strikeActive + this.assist * 0.5; }
  get shielding() { return this.shieldT < T.shieldTime; }
  get ultraOn() { return this.ultraT < T.ultraCharge + T.ultraBeam; }
  get beaming() { return this.ultraOn && this.ultraT >= T.ultraCharge; }
  /** How far the beam currently reaches ahead of the hero. */
  get beamReach() { return this.beaming ? Math.min(T.ultraRange, (this.ultraT - T.ultraCharge) * T.ultraSpeed) : 0; }
  get laserEnabled() { return this.def.laser !== false; }
  get ultraReady() { return this.laserEnabled && this.ultraCd <= 0 && !this.ultraOn; }
  get shotIncoming() { return this.entities.some(e => e.kind === 'shot' && e.state === 'idle' && e.fired && !e.judged && e.lane === this.lane && e.beat - this.world < 1.8); }
  get height() { return this.sliding ? T.slideHeight : T.heroHeight; }
  get mult() { let m = 1; T.multAt.forEach((a, i) => { if (this.combo >= a) m = i + 1; }); return m; }
  get comboFrac() {
    const m = this.mult; if (m >= T.multAt.length) return 1;
    return (this.combo - T.multAt[m - 1]) / (T.multAt[m] - T.multAt[m - 1]);
  }
  get progress() { return Math.min(1, this.world / this.level.endBeat); }

  reset() {
    this.score = this.combo = this.maxCombo = this.orbs = this.smashed = this.rescued = this.perfects = this.hits = this.deaths = 0;
    this.orbsTotal = this.level.spawns.filter(s => s.kind === 'orb').length;
    this.enemiesTotal = this.level.spawns.filter(s => s.kind === 'beetle' || s.kind === 'spitter' || s.kind === 'hopper' || s.kind === 'brute' || s.kind === 'wasp').length;
    this.rescuedTotal = this.level.spawns.filter(s => s.kind === 'cocoon').length;
    this.cp = { beat: 0, score: 0, orbs: 0, smashed: 0, rescued: 0, perfects: 0, phase: 0 };
    this.startAt(0);
  }

  /** Also used by the dev tools to jump anywhere. */
  startAt(beat: number) {
    this.beat = this.world = beat; this.phase = 'run'; this.phaseT = 0; this.rate = 1;
    this.lane = this.fromLane = 0; this.x = this.y = this.vy = 0; this.airborne = this.slamming = false; this.laneT = -9; this.flyAt = -1;
    this.slideT = -1; this.duckHeld = false; this.strikeT = this.shieldT = this.hurtT = 9; this.invulnT = 0.6;
    this.hearts = T.hearts; this.ultraT = 9; this.ultraCd = 0; this.combo = 0; this.orbStreak = 0; this.warpT = 0; this.buf = {};
    this.boss = null; this.finishBeat = this.level.finishBeat; this.loopN = 0; this.loopBeat = 0;
    this.entities = [];
    this.queue = this.level.spawns.filter(s => s.beat >= beat - 0.01); this.qi = 0;
    this.section = -1; this.enterSections();
  }

  private enterSections() {
    const S = this.level.sections;
    while (this.section + 1 < S.length && this.world >= S[this.section + 1].beat - 0.001) {
      this.section++;
      const s = S[this.section]; this.bpm = s.bpm * this.tempo;
      if (s.checkpoint && s.beat > this.cp.beat) {
        this.cp = { beat: s.beat, score: this.score, orbs: this.orbs, smashed: this.smashed, rescued: this.rescued, perfects: this.perfects, phase: 0 };
        if (this.hearts < T.hearts) this.hearts++;
      }
      this.events.push({ type: 'section', index: this.section, checkpoint: s.checkpoint });
    }
  }

  // ───────────── input
  action(a: Action) {
    if (a === 'ultra' && !this.laserEnabled) return;
    if (a === 'duckEnd') { this.duckHeld = false; return; }
    if (a === 'duck') this.duckHeld = true;
    this.buf[a] = this.time;
    if (a === 'ultra' && this.phase === 'run' && !this.ultraReady && !this.ultraOn) this.events.push({ type: 'ultraEmpty' });
    if (this.phase === 'run') this.consume();
  }
  lane_(l: Lane) {
    if (l === this.lane) return;
    this.fromLane = this.lane; const dir = Math.sign(l - this.lane); this.lane = l; this.laneT = this.time;
    this.events.push({ type: 'lane', dir });
  }
  // InputSink.lane is a method, while `lane` is state here: adapter keeps both names clean.
  readonly sink: InputSink = {
    action: a => this.action(a),
    lane: l => { if (this.phase === 'run') this.lane_(l); },
  };

  private consume() {
    const fresh = (a: Action) => { const t = this.buf[a]; return t !== undefined && this.time - t <= T.inputBuffer; };
    const use = (a: Action) => { delete this.buf[a]; };
    if (fresh('left')) { use('left'); if (this.lane > -1) this.lane_((this.lane - 1) as Lane); }
    if (fresh('right')) { use('right'); if (this.lane < 1) this.lane_((this.lane + 1) as Lane); }
    if (fresh('jump') && !this.airborne) {
      use('jump'); this.vy = JUMP_V; this.airborne = true; this.slideT = -1; this.events.push({ type: 'jump' });
    }
    if (fresh('duck')) {
      if (this.flying) use('duck'); else if (this.airborne) { if (!this.slamming) { this.slamming = true; this.vy = -T.slamSpeed; this.events.push({ type: 'slam' }); } }
      else { use('duck'); this.slideT = 0; this.events.push({ type: 'slide' }); }
    }
    if (fresh('strike') && this.strikeT > T.strikeCooldown) {
      use('strike'); this.strikeT = 0; this.strikeHand *= -1; this.events.push({ type: 'strike' }); this.tryStrike(true);
    }
    if (fresh('shield') && (this.shieldFree || this.shieldT > T.shieldCooldown)) { use('shield'); this.shieldT = 0; this.shieldFree = false; this.events.push({ type: 'shield' }); }
    if (fresh('ultra') && this.ultraReady) {
      use('ultra'); this.ultraT = 0; this.ultraCd = T.ultraCooldown; this.bossBurned = false; this.slideT = -1; this.events.push({ type: 'ultra' });
    }
  }

  // ───────────── rewards
  private award(pts: number, combo: number, e: Entity | null) {
    const before = this.mult;
    this.combo += combo; this.maxCombo = Math.max(this.maxCombo, this.combo);
    if (this.mult > before) this.events.push({ type: 'mult', mult: this.mult, up: true });
    const p = Math.round(pts * this.mult * this.worth); this.score += p;
    if (pts >= 40) this.events.push({ type: 'points', pts: p, e });
  }
  private warp(name: string) {
    const [d, s] = T.stop[name];
    if (this.warpT > 0 && this.warpScale <= s && this.warpT > d) return;
    this.warpT = d; this.warpScale = s;
  }
  private kill(e: Entity, by: string) { e.state = 'dead'; e.judged = true; e.deadBy = by; e.deadT = this.time; }

  // ───────────── main step
  update(dt: number) {
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) this.step(h);
  }

  private step(real: number) {
    this.phaseT += real;
    if (this.phase === 'dead') {
      this.rate += (0 - this.rate) * (1 - Math.exp(-real * 5));
      const db = real * this.bpm * this.rate / 60; this.beat += db; this.world += db;
      if (this.y > 0) this.y = Math.max(0, this.y - real * 9);
      if (this.phaseT > 1.15) this.respawn();
      return;
    }
    // music clock never stutters; the world may
    const want = 1;
    this.rate += (want - this.rate) * (1 - Math.exp(-real * 7));
    const mb = real * this.bpm * this.rate / 60; this.beat += mb;
    let scale = 1;
    if (this.warpT > 0) { this.warpT -= real; scale = this.warpScale; }
    else if (this.beat - mb > this.world + 1e-4) scale = Math.min(T.catchUp, (this.beat - this.world) / mb);
    const dt = real * scale; const wb = mb * scale;
    this.world += wb; this.time += dt;

    this.enterSections();
    this.spawn();
    this.movePlayer(dt);
    this.moveBoss(dt);
    this.moveEntities(dt);
    if (this.phase === 'run') { this.burn(dt); this.tryStrike(false); this.collide(dt); }
    this.entities = this.entities.filter(e => {
      if (e.state === 'dead') return this.time - e.deadT < 0.05;
      return e.d - this.dist > -14;
    });
    if (this.phase === 'run' && this.world >= this.finishBeat) {
      // A gate clear counts for unlocking the next level even on a run with no pickups.
      if (this.def.finale.kind === 'gate') this.score += Math.round(T.pts.finish * this.worth);
      this.phase = 'won'; this.phaseT = 0; this.events.push({ type: 'win' });
    }
  }

  private spawn() {
    if (this.boss?.state === 'fight' && this.def.finale.kind !== 'gate') {
      const { loop } = this.def.finale.phases[this.boss.phase];
      while (this.loopBeat < this.world + 16) {
        const rows = parseRows(loop[this.loopN++ % loop.length]); const out: Spawn[] = [];
        expand(rows, this.loopBeat, out); out.sort((a, b) => a.beat - b.beat);
        this.queue.push(...out); this.loopBeat += rows.length;
      }
    }
    while (this.qi < this.queue.length && this.queue[this.qi].beat < this.world + 15) {
      const s = this.queue[this.qi++];
      const boss = s.kind === 'spitter' && !!this.boss;
      const wait = s.from ?? s.lane;
      const e: Entity = {
        from: wait, hop: 0, air: !!s.air, seek: !!s.seek, claws: s.claws,
        id: this.nextId++, kind: boss ? 'shot' : s.kind, lane: s.lane, beat: s.beat, x: wait * LANE_W, y: s.y ?? 0,
        d: (s.beat + (s.kind === 'spitter' && !boss ? SPITTER_AHEAD : 0)) * BEAT_LEN,
        state: 'idle', t: 0, chain: 0, pend: 0, burn: 0, judged: false, src: boss || s.kind === 'lunge' || BLOW.has(s.kind) ? 'boss' : null, fired: false, deadBy: '', deadT: 0,
      };
      this.entities.push(e);
    }
  }

  private movePlayer(dt: number) {
    this.strikeT += dt; this.shieldT += dt; this.hurtT += dt; this.invulnT = Math.max(0, this.invulnT - dt);
    this.consume();
    this.x += (this.lane * LANE_W - this.x) * (1 - Math.exp(-dt * T.laneSharpness));
    if (this.flying) {
      const u = this.world - this.flyAt; this.y = flyY(u);
      if (u >= T.flyBeats) { this.flyAt = -1; this.y = this.vy = 0; this.airborne = false; this.events.push({ type: 'land' }); if (this.duckHeld) this.slideT = 0; }
    } else if (this.airborne) {
      this.vy -= JUMP_G * dt; this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0; this.vy = 0; this.airborne = false; this.events.push({ type: 'land' });
        if (this.slamming || this.duckHeld) { this.slideT = 0; delete this.buf.duck; }
        this.slamming = false;
      }
    }
    if (this.slideT >= 0) {
      this.slideT += dt;
      if (this.slideT > T.slideMax && !this.assist || (this.slideT > T.slideMin && !this.duckHeld)) this.slideT = -1;
    }
    const wasOn = this.ultraOn; this.ultraT += dt;
    if (this.ultraOn) this.invulnT = Math.max(this.invulnT, 0.3); else if (wasOn) this.events.push({ type: 'ultraEnd' });
    if (this.ultraCd > 0 && !this.ultraOn) { this.ultraCd -= dt; if (this.ultraCd <= 0) { this.ultraCd = 0; this.events.push({ type: 'ultraReady' }); } }
  }

  private moveBoss(dt: number) {
    const { bossBeat } = this.level, { finale } = this.def;
    if (!this.boss) {
      if (finale.kind !== 'gate' && this.world >= bossBeat) {
        const P = finale.phases, sum = (i: number) => P.slice(i).reduce((a, p) => a + p.hp, 0), phase = this.cp.phase;
        this.boss = { kind: finale.kind, lunge: null, sweep: null, phase, phases: P.length, hp: sum(phase), max: sum(0), x: 0, rel: 90, state: 'in', t: 0, hitT: 9 };
        this.loopBeat = bossBeat + 8; this.loopN = 0; this.events.push({ type: 'bossIn' });
      }
      return;
    }
    const b = this.boss; b.t += dt; b.hitT += dt;
    if (b.state === 'dying') { b.rel += dt * 4; return; }
    if (b.state === 'rage') { b.rel += (T.bossRel + 2 - b.rel) * (1 - Math.exp(-dt * 4)); b.x += -b.x * (1 - Math.exp(-dt * 3)); if (this.world >= this.rageEnd) { b.state = 'fight'; b.t = 0; } return; }
    if (b.sweep && (b.sweep.judged || b.sweep.state !== 'idle')) b.sweep = null;
    if (!b.sweep && b.state === 'fight') b.sweep = this.entities.find(o => o.kind === 'sweep' && o.fired && !o.judged && o.state === 'idle' && !o.lane) ?? null;
    if (b.sweep) { const u = 1 - Math.max(0, b.sweep.beat - this.world) / T.sweepLead; b.rel += (T.bossRel + (T.sweepRel - T.bossRel) * u ** 1.6 - b.rel) * (1 - Math.exp(-dt * 12)); b.x += -b.x * (1 - Math.exp(-dt * 5)); return; }
    if (b.lunge && (b.lunge.judged || b.lunge.state !== 'idle')) b.lunge = null;
    if (!b.lunge && b.state === 'fight') { const e = this.entities.find(o => o.kind === 'lunge' && o.state === 'idle' && !o.judged && o.beat - this.world < T.lungeLead); if (e) { b.lunge = e; this.events.push({ type: 'lunge', e }); } }
    if (b.lunge) { // she hangs back, then falls on the lane faster and faster
      const u = 1 - Math.max(0, b.lunge.beat - this.world) / T.lungeLead, road = b.lunge.d - this.dist;
      b.rel += (Math.max(road, T.bossRel + (road - T.bossRel) * u * u) - b.rel) * (1 - Math.exp(-dt * 14)); b.x += (b.lunge.x - b.x) * (1 - Math.exp(-dt * 6)); return;
    }
    b.rel += (T.bossRel - b.rel) * (1 - Math.exp(-dt * 2.2));
    if (b.state === 'in' && b.t > 1.2) b.state = 'fight';
    // she drifts toward the lane of her next shot, so watching her is a tell
    const next = this.entities.find(e => e.kind === 'shot' && e.src === 'boss' && e.state === 'idle' && !e.fired);
    const tx = next ? next.x * 0.8 : Math.sin(b.t * 0.9) * 1.6;
    b.x += (tx - b.x) * (1 - Math.exp(-dt * 3.5));
  }
  private hitBoss(e: Entity | null, dmg = 1, by?: 'punch' | 'beam') {
    const b = this.boss; if (!b || b.state === 'dying' || b.state === 'rage' || this.def.finale.kind === 'gate') return;
    const P = this.def.finale.phases, floor = P.slice(b.phase + 1).reduce((a, p) => a + p.hp, 0); if ((P[b.phase].punch && by !== 'punch') || (P[b.phase].beam && by !== 'beam')) return;
    b.hp = Math.max(floor, b.hp - dmg); b.hitT = 0; this.award(T.pts.bossHit, 2, e);
    this.events.push({ type: 'bossHit', hp: b.hp, x: b.x });
    if (b.hp > floor) { this.warp('boss'); return; }
    if (b.hp > 0) { // the next phase: a clean road, a heart back, and time to see her rage
      b.phase++; b.state = 'rage'; b.t = 0; b.lunge = b.sweep = null; this.warp('rage'); this.cp.phase = b.phase; if (this.hearts < T.hearts) this.hearts++;
      for (const o of this.entities) if (o.state !== 'dead' && o.kind !== 'orb') { this.kill(o, 'boss'); if (!BLOW.has(o.kind)) this.events.push({ type: 'boom', e: o }); }
      this.queue.length = this.qi; this.rageEnd = Math.ceil(this.world / 4) * 4 + 4; // Allow the first shot after a phase change its full flight time.
      this.loopBeat = this.rageEnd + 2; this.loopN = 0;
      this.events.push({ type: 'bossRage', phase: b.phase, last: !!(P[b.phase].punch || P[b.phase].beam) }); return;
    }
    b.state = 'dying'; b.t = 0; b.lunge = b.sweep = null; this.warp('bossDie'); this.award(T.pts.bossDie, 5, null);
    for (const o of this.entities) if (o.state !== 'dead' && o.kind !== 'orb') { this.kill(o, 'boss'); if (!BLOW.has(o.kind)) this.events.push({ type: 'boom', e: o }); }
    this.queue.length = this.qi; // nothing left but a victory lap
    const start = Math.ceil(this.world) + 3; const lap: Spawn[] = [];
    expand(parseRows(`.o. ooo ooo ooo | ooo ooo ... ...`), start, lap); this.queue.push(...lap.sort((p, q) => p.beat - q.beat));
    this.finishBeat = start + 7; this.events.push({ type: 'bossDie' });
  }

  private moveEntities(dt: number) {
    const near: Entity[] = [];
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i]; if (e.state === 'dead') continue;
      e.t += dt;
      const rel = e.d - this.dist;
      if (e.kind === 'spitter' && !e.fired && this.world >= e.beat - SHOT_LEAD) {
        e.fired = true;
        const shot: Entity = { ...e, id: this.nextId++, kind: 'shot', state: 'idle', t: 0, src: e, fired: true, judged: false, y: 1.25, pend: 0 };
        this.entities.push(shot); this.events.push({ type: 'shot', e: shot });
      }
      if (e.kind === 'hopper' && e.state === 'idle' && e.hop < 1 && this.world >= e.beat - T.hopLead) {
        if (!e.hop) this.events.push({ type: 'hop', e });
        e.hop = Math.min(1, Math.max(0.001, (this.world - e.beat + T.hopLead) / T.hopTime));
        e.x = (e.from + (e.lane - e.from) * e.hop) * LANE_W; e.y = Math.sin(e.hop * Math.PI) * 2.2; if (e.hop === 1) e.y = 0;
      }
      if (e.kind === 'press' && e.state === 'idle') { // `hop`: 0 to 1 from the first mark to the blow; `fired`: the lane is final
        const left = e.beat - this.world, lock = left <= T.pressLock, was = e.hop; e.hop = Math.min(1, Math.max(0, 1 - left / (e.seek ? T.pressLead : T.pressStill)));
        if (e.seek && !e.fired) e.lane = this.lane;
        e.x = e.seek && was ? e.x + (e.lane * LANE_W - e.x) * (1 - Math.exp(-dt * 13)) : e.lane * LANE_W;
        e.d = left > 0 ? this.dist + T.pressRel + (Math.min(left, T.pressLock) + Math.max(0, left - T.pressLock) * 0.4) * BEAT_LEN / 2 : e.beat * BEAT_LEN + T.pressRel; // the mark comes to meet him; once down, the slab belongs to the road
        if (!was && e.hop > 0) this.events.push({ type: 'pressAim', e });
        if (lock && !e.fired) { e.fired = true; this.events.push({ type: 'pressLock', e }); }
        if (was < 1 && e.hop === 1) this.events.push({ type: 'press', e });
        if (left < -T.pressHold && !e.pend) { if (!e.judged) this.award(T.pts.clear, 1, null); this.kill(e, 'spent'); }
        continue;
      }
      if (e.seek && e.state === 'idle') {
        // Lock the lane, but finish moving to its centre even after a last-second sidestep.
        if (e.beat - this.world > 0.5) e.lane = this.lane;
        e.x += (e.lane * LANE_W - e.x) * (1 - Math.exp(-dt * 15));
      }
      if (e.kind === 'wave' && e.state === 'idle') { // leaves her with a crash and races down the road
        const left = e.beat - this.world; if (!e.fired && left <= T.waveLead) { e.fired = true; if (!e.lane) this.events.push({ type: 'wave', e }); }
        const from = this.boss?.rel ?? T.bossRel; e.d = this.dist + (left > T.waveLead ? from : from * left / T.waveLead);
      }
      if (e.kind === 'sweep' && !e.fired && this.world >= e.beat - T.sweepLead) { e.fired = true; if (!e.lane) this.events.push({ type: 'sweep', e }); }
      if (e.kind === 'ray' && e.state === 'idle') { // `hop`: 0 to 1 while she takes aim; `t` counts seconds of fire
        const left = e.beat - this.world, was = e.hop; e.hop = Math.min(1, Math.max(0, 1 - left / T.rayLead)); e.d = this.dist + Math.max(0, left) * BEAT_LEN;
        if (!was && e.hop > 0) this.events.push({ type: 'rayAim', e }); if (e.hop === 1 && !e.fired) { e.fired = true; e.t = 0; this.events.push({ type: 'ray', e }); }
        if (left < -T.rayTime) { if (!e.judged) this.award(T.pts.clear, 0, e); this.kill(e, 'spent'); continue; }
      }
      if (e.kind === 'cargo' && e.state === 'idle' && e.hop < 1 && this.world >= e.beat - T.cargoLead) {
        if (!e.hop) this.events.push({ type: 'cargo', e });
        e.hop = Math.min(1, Math.max(0.001, (this.world - e.beat + T.cargoLead) / T.cargoTime));
        e.x = (e.from + (e.lane - e.from) * e.hop * e.hop * (3 - 2 * e.hop)) * LANE_W;
      }
      if (e.kind === 'shot' && e.state === 'idle') {
        const from = e.src === 'boss' ? (this.boss?.rel ?? T.bossRel) : (SPITTER_AHEAD + SHOT_LEAD) * BEAT_LEN;
        const left = e.beat - this.world; const lead = SHOT_LEAD;
        if (!e.fired && left <= lead) { e.fired = true; e.x = this.boss?.x ?? e.x; this.events.push({ type: 'shot', e }); }
        const f = Math.min(1, left / lead);          // 1 at the muzzle, 0 at the hero, <0 past him
        e.d = this.dist + (left > lead ? from : from * f);
        const lx = e.lane * LANE_W, u = Math.min(1, (1 - f) * 2.2);
        if (e.src === 'boss') { const bx = this.boss?.x ?? 0; e.x = left > lead ? bx : bx + (lx - bx) * u; e.y = left > lead ? 3.4 : 3.4 + (1.25 - 3.4) * u; }
      }
      if (e.state === 'fly' || e.state === 'reflect') {
        const sp = this.speed + (e.state === 'fly' ? T.bowlSpeed : 58);
        e.d += sp * dt; e.y = e.state === 'fly' ? (e.air ? T.flyHeight : 0) + 0.35 + Math.abs(Math.sin(e.t * 9)) * 0.9 * Math.exp(-e.t * 2) : 1.4 + e.t * 1.6;
        near.push(e);
        if (this.boss && this.boss.state === 'fight' && e.d - this.dist >= this.boss.rel - 1.5) {
          this.kill(e, 'boss'); this.events.push({ type: 'boom', e }); this.hitBoss(e); continue;
        }
        if (e.t > T.bowlTime) { this.kill(e, 'timeout'); this.events.push({ type: 'boom', e }); }
      }
    }
    // bowling: a launched bug knocks down other bugs and stops at walls; it sails over acid and under maws
    for (const f of near) {
      if (f.state === 'dead') continue;
      for (const o of this.entities) {
        if (o === f || o.state !== 'idle' || o.lane !== f.lane || o.kind === 'orb' || o.kind === 'battery' || o.kind === 'shot' || o.kind === 'cocoon' || o.kind === 'lunge' || o.kind === 'lift' || BLOW.has(o.kind) || o.air !== f.air) continue;
        if (Math.abs(o.d - f.d) > 1.7) continue;
        if (f.state === 'reflect' && o !== f.src && o.kind !== 'beetle' && o.kind !== 'hopper' && o.kind !== 'brute') continue;
        if (o.kind === 'pillar' || o.kind === 'cargo' || o.kind === 'brute') { this.kill(f, 'pillar'); this.events.push({ type: 'boom', e: f }); break; }
        if (o.kind !== 'beetle' && o.kind !== 'wasp' && o.kind !== 'spitter' && (o.kind !== 'hopper' || o.y > 1)) continue;
        f.chain++; this.smashed++;
        this.kill(o, 'chain'); this.events.push({ type: 'chain', e: o, n: f.chain });
        this.award(T.pts.chain * f.chain, 1, o); this.warp('chain');
        if (o === f.src) { this.kill(f, 'src'); break; }
      }
    }
  }

  /** The Raza: everything in the hero's lane goes, and he may sweep it across lanes while it lasts. */
  private burn(dt: number) {
    const reach = this.beamReach; if (!reach) return;
    for (const e of this.entities) {
      if ((e.state !== 'idle' && e.state !== 'fly') || e.kind === 'orb' || e.kind === 'battery' || e.kind === 'lift' || BLOW.has(e.kind) || e.air !== this.aloft || (e.kind === 'shot' && !e.fired)) continue;
      const rel = e.d - this.dist; if (rel < -1 || rel > reach || Math.abs(this.x - e.x) > 1.25) continue;
      if (e.kind === 'brute') {
        e.burn += dt; if (e.burn < T.ultraBurn && rel > 1.5) continue;
        this.kill(e, 'beam'); this.smashed++; this.warp('brute'); this.award(T.pts.brute, 3, e); this.events.push({ type: 'bruteDie', e }); continue;
      }
      if (e.kind === 'cocoon') { this.rescue(e); continue; }
      if (e.kind === 'lunge') {
        const f = this.def.finale; if (rel > 9 || (this.boss && f.kind !== 'gate' && f.phases[this.boss.phase].punch)) continue; // where only a punch counts, the beam must not take the chance away
        this.kill(e, 'beam');
        // A diving boss and her distant body share one damage allowance per beam.
        if (!this.bossBurned) { this.bossBurned = true; this.hitBoss(e, T.ultraBossDmg, 'beam'); }
        continue; }
      if (e.kind === 'beetle' || e.kind === 'spitter' || e.kind === 'hopper' || e.kind === 'wasp') this.smashed++;
      this.kill(e, 'beam'); this.award(T.pts.beam, 1, e); this.events.push({ type: 'beam', e });
    }
    if (this.boss?.state === 'fight' && !this.bossBurned && reach >= this.boss.rel) { this.bossBurned = true; this.hitBoss(null, T.ultraBossDmg, 'beam'); }
  }

  private rescue(e: Entity) {
    this.kill(e, 'rescue'); this.rescued++; const heal = this.rescued % T.rescueHeal === 0 && this.hearts < T.hearts; if (heal) this.hearts++;
    this.award(T.pts.rescue, 1, e); this.events.push({ type: 'rescue', e, n: this.rescued, heal });
  }

  private tryStrike(pressed: boolean) {
    if (!this.striking) return;
    const reach = T.strikeReach + this.assist * this.speed * 0.5;
    let best: Entity | null = null, bestRel = 1e9;
    for (const e of this.entities) {
      if (e.state !== 'idle' || (e.kind !== 'beetle' && e.kind !== 'spitter' && e.kind !== 'shot' && e.kind !== 'brute' && e.kind !== 'hopper' && e.kind !== 'cocoon' && e.kind !== 'lunge' && e.kind !== 'wasp')) continue;
      if (e.kind === 'hopper' && e.y > 1.4) continue; // still in the air, over the hero's fists
      const rel = e.d - this.dist;
      if (rel > reach || rel < -1.4 || (rel < -0.95 && !e.pend) || Math.abs(this.x - e.x) > T.hitHalfWidth + 0.25 || (e.air ? this.y < 2.6 : this.y > 2.1)) continue;
      if (rel < bestRel) { best = e; bestRel = rel; }
    }
    if (!best) return;
    const e = best;
    if (e.kind === 'shot') { this.kill(e, 'deflect'); this.events.push({ type: 'deflect', e }); this.award(T.pts.clear, 1, e); return; }
    if (e.kind === 'brute') { this.strikeT = T.strikeCooldown; this.events.push({ type: 'clang', e }); return; }
    if (e.kind === 'cocoon') { this.rescue(e); this.warp('smash'); this.strikeT = Math.max(this.strikeT, T.strikeCooldown - 0.1); return; }
    if (e.kind === 'lunge') { this.kill(e, 'strike'); this.award(T.pts.lunge, 2, e); this.hitBoss(e, T.lungeDmg, 'punch'); this.strikeT = T.strikeCooldown; return; }
    const perfect = pressed;
    e.state = 'fly'; e.t = 0; e.judged = true; e.pend = 0; e.x = e.lane * LANE_W;
    this.smashed++; if (perfect) this.perfects++;
    this.events.push({ type: 'smash', e, perfect }); this.warp('smash');
    this.award(T.pts.smash + (perfect ? T.pts.perfect : 0), 1, e);
    this.strikeT = Math.max(this.strikeT, T.strikeCooldown - 0.1); // a connecting punch can be followed up at once
  }

  private collide(dt: number) {
    const grace = T.grace + this.assist;
    for (const e of this.entities) {
      if (e.state !== 'idle') continue;
      const rel = e.d - this.dist;
      if (rel > 4 && e.kind !== 'orb') continue;
      const dx = Math.abs(this.x - e.x);

      if (e.kind === 'orb' || e.kind === 'battery') {
        if (rel < 0.9 && rel > -0.9 && dx < 1.15 && Math.abs(this.y + this.height * 0.5 - e.y) < 1.25) {
          this.kill(e, 'got');
          if (e.kind === 'battery') { if (this.ultraCd > 0) this.events.push({ type: 'ultraReady' }); this.ultraCd = 0; this.award(50, 1, e); this.events.push({ type: 'battery', e }); continue; }
          this.orbs++; this.orbStreak = this.time - this.lastOrbT < 0.9 ? this.orbStreak + 1 : 0; this.lastOrbT = this.time;
          this.award(T.pts.orb, ++this.orbTick % 5 === 0 ? 1 : 0, e);
          this.events.push({ type: 'orb', e, streak: this.orbStreak });
        }
        continue;
      }

      if (e.kind === 'lift') { // jumping over it does not count as a miss
        if (rel < 0.9 && rel > -0.9 && dx < 1.15 && this.y < 1.6 && !this.flying) { e.judged = true; this.kill(e, 'used'); this.flyAt = this.world; this.airborne = true; this.slamming = false; this.vy = 0; this.slideT = -1; this.award(T.pts.lift, 1, null); this.events.push({ type: 'lift', e }); }
        continue;
      }
      if (e.air && this.y < 2.6) { if (rel < -1) e.judged = true; e.pend = 0; continue; } // it passes over his head
      if (e.kind === 'ray') { if (e.fired && !e.judged) { if (dx < T.hitHalfWidth && this.y < 3.2) { e.pend += dt; if (e.pend > grace) this.hurt(e); } else e.pend = 0; } continue; }
      if (e.kind === 'press') { // no shield and no fist stops it
        if (e.hop < 1 || e.judged) continue;
        if (dx < T.hitHalfWidth && this.y < 3.2 && (e.pend > 0 || Math.abs(rel) < T.pressHalf + T.heroHalfDepth)) { e.pend += dt; if (e.pend > grace) { e.struck = this.invulnT <= 0; this.hurt(e); } } else e.pend = 0;
        continue;
      }
      if (e.kind === 'cocoon') { if (rel < -1.4) e.judged = true; continue; }
      const hz = (HALF_DEPTH[e.kind] ?? 0.4) + T.heroHalfDepth;
      const inX = dx < T.hitHalfWidth;
      if (e.kind === 'shot') {
        if (e.judged) continue;
        const hitY = this.y < 1.55 && !this.sliding;
        if (this.shielding && inX && this.y < 2.2 && rel < 1.6 && rel > -1.6) {
          const perfect = this.shieldT < T.shieldPerfect + this.assist;
          e.state = 'reflect'; e.t = 0; e.judged = true; if (perfect) this.perfects++;
          this.events.push({ type: 'parry', e, perfect }); this.warp(perfect ? 'perfect' : 'parry');
          this.award(T.pts.parry + (perfect ? T.pts.perfect : 0), 1, e);
          this.shieldFree = true; // a parry earns an instant re-raise
          continue;
        }
        if (e.pend > 0 || (rel < 0.5 && inX && hitY)) {
          if (!inX || !hitY) { e.pend = 0; continue; }
          e.pend += dt; if (e.pend > grace) this.hurt(e);
        } else if (rel < -1.2) { e.judged = true; if (inX) this.clear(e); else this.near(e); }
        continue;
      }

      const over = e.air ? true : e.kind === 'acid' || e.kind === 'wave' ? this.y < 0.35 : e.kind === 'maw' || e.kind === 'sweep' ? this.y < 3.2 && this.y + this.height > 1.15 : e.kind === 'pillar' || e.kind === 'cargo' || e.kind === 'brute' || e.kind === 'lunge' ? this.y < 3.2 : this.y < 1.25;
      const touching = inX && over;
      if (!e.judged && (e.pend > 0 || (rel < hz && rel > -hz))) {
        if ((e.kind === 'beetle' || e.kind === 'spitter' || (e.kind === 'hopper' && e.hop >= 1)) && inX && this.airborne && this.vy < 0 && this.y > 0.35 && this.y < 1.7) {
          this.kill(e, 'stomp'); this.smashed++; this.vy = JUMP_V * T.stompBounce; this.slamming = false;
          this.events.push({ type: 'stomp', e }); this.warp('smash'); this.award(T.pts.stomp, 1, e); continue;
        }
        if (touching) { e.pend += dt; if (e.pend > grace) { this.hurt(e); continue; } }
        else e.pend = 0;
      }
      if (rel < -hz && !e.judged && e.pend === 0) {
        e.judged = true;
        if (inX) this.clear(e); else this.near(e);
      }
    }
  }
  private clear(e: Entity) { this.award(T.pts.clear, 1, e); this.events.push({ type: 'clear', e }); }
  private near(e: Entity) {
    if (e.lane === this.fromLane && this.time - this.laneT < T.nearMiss && this.lane !== e.lane) {
      this.award(T.pts.near, 1, e); this.events.push({ type: 'near', e });
    }
  }
  private hurt(e: Entity) {
    e.judged = true; e.pend = 0;
    if (this.invulnT > 0) return;
    if (this.mult > 1) this.events.push({ type: 'mult', mult: 1, up: false });
    this.hearts--; this.hits++; this.combo = 0; this.orbStreak = 0; this.invulnT = T.invuln + this.assist; this.hurtT = 0;
    if (e.kind !== 'acid' && !BLOW.has(e.kind)) this.kill(e, 'hurt'); // a pool stays where it is, and she finishes her blow
    this.warp('hurt');
    this.events.push({ type: 'hurt', hearts: this.hearts, e });
    if (this.hearts <= 0) { this.phase = 'dead'; this.phaseT = 0; this.deaths++; this.events.push({ type: 'die' }); }
  }
  private respawn() {
    const c = this.cp; const hits = this.hits, deaths = this.deaths, max = this.maxCombo;
    this.startAt(c.beat);
    this.score = c.score; this.orbs = c.orbs; this.smashed = c.smashed; this.rescued = c.rescued; this.perfects = c.perfects;
    this.hits = hits; this.deaths = deaths; this.maxCombo = max;
    this.events.push({ type: 'respawn' });
  }

  /** What the hero must deal with next in his lane. Drives hints and the bot. */
  /** All three lanes closed ahead: only the laser opens a way. Returns the distance, or 0. */
  wallAhead(maxRel = 44): number {
    if (this.flying || this.entities.some(e => e.kind === 'lift' && e.lane === this.lane && e.state === 'idle' && e.d > this.dist && e.d - this.dist < maxRel)) return 0; // he will fly over it
    const at = ([-1, 0, 1] as Lane[]).map(l => this.entities.find(e => (e.kind === 'pillar' || e.kind === 'brute') && e.lane === l && e.state === 'idle' && e.d - this.dist > 0 && e.d - this.dist < maxRel && [-1, 0, 1].every(q => this.entities.some(o => (o.kind === 'pillar' || o.kind === 'brute') && o.lane === q && o.state === 'idle' && Math.abs(o.d - e.d) < 1))));
    return at[1] ? at[1].d - this.dist : 0;
  }
  threat(lane: Lane = this.lane, maxRel = 40): { e: Entity; rel: number } | null {
    let best: { e: Entity; rel: number } | null = null;
    for (const e of this.entities) {
      if (e.lane !== lane || e.state !== 'idle' || e.judged || e.kind === 'lift' || e.air !== this.aloft || e.kind === 'cocoon' || e.kind === 'orb' || e.kind === 'battery') continue;
      if ((e.kind === 'spitter' || e.kind === 'press') && !e.fired) continue; // a mark that still wanders is no reason to run
      const rel = e.kind === 'shot' ? (e.beat - this.world) * BEAT_LEN : e.kind === 'press' ? Math.max(0, e.beat - this.world) * BEAT_LEN : e.d - this.dist;
      if (rel < -0.9 || rel > maxRel || (best && best.rel <= rel)) continue;
      best = { e, rel };
    }
    return best;
  }
}
