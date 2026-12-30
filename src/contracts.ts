/** Shared contracts. Every module codes against this file; do not change it without the lead. */

export type Lane = -1 | 0 | 1;
export const LANE_W = 2.4;          // world units between lane centres (x = lane * LANE_W)
export const BEAT_LEN = 8;          // world units travelled per musical beat, always
export const BEATS_PER_BAR = 4;

// ───────────────────────── input
export type Action = 'left' | 'right' | 'jump' | 'duck' | 'duckEnd' | 'strike' | 'shield' | 'ultra';
export interface InputSink {
  /** Discrete action. `ageMs` = how long ago the player really did it (camera latency), 0 for keys. */
  action(a: Action, ageMs?: number): void;
  /** Absolute lane, used by body control. */
  lane(l: Lane, ageMs?: number): void;
}

// ───────────────────────── audio
export type MusicSection = 'menu' | 'intro' | 'run' | 'fight' | 'mix' | 'boss' | 'win';
/** One score per level, named by the level's `song`. */
export type Song = 'city' | 'ruins' | 'port' | 'foundry' | 'hive';
export type Sfx =
  | 'orb' | 'jump' | 'land' | 'lane' | 'slide' | 'slam'
  | 'strike' | 'smash' | 'chain' | 'stomp'
  | 'shield' | 'parry' | 'perfect' | 'shot'
  | 'hop' | 'rescue' | 'lunge' | 'lift' | 'cargo' | 'rage' | 'wave' | 'sweep' | 'rayAim' | 'ray' | 'pressAim' | 'pressLock' | 'press' | 'pulse' | 'tentacle' | 'eyeOpen' | 'eyeBurn' | 'nearmiss' | 'hurt' | 'die' | 'multUp'
  | 'ultraReady' | 'ultra' | 'clang' | 'bruteDie' | 'revive'
  | 'bossRoar' | 'bossHit' | 'bossDie' | 'smithRoar' | 'smithRage' | 'smithHit' | 'smithDie' | 'queenRoar' | 'queenRage' | 'queenDie' | 'freed' | 'win' | 'ui' | 'count' | 'checkpoint';
export interface AudioEngine {
  /** Call from a user gesture; safe to call repeatedly. */
  unlock(): Promise<void>;
  /**
   * Called every frame. `beat` is the authoritative musical position (float), `bpm` its current rate.
   * The engine schedules every 16th note up to ~120 ms ahead using beat+bpm. If beat jumps
   * (restart / checkpoint) it drops what is scheduled and resumes from the new beat.
   * running=false pauses the music.
   */
  sync(beat: number, bpm: number, running: boolean, bossPhase?: number): void;
  /** Takes effect at the next bar line. */
  setSection(s: MusicSection): void;
  /** Which level's score to play; the menu and win music follow it too. Takes effect at once, only called while nothing plays or in the menu. */
  setSong(s: Song): void;
  /** 0 = clear, 1 = heavily low-passed ("underwater", after a hit / in pause). Smoothed inside. */
  setMuffle(v: number): void;
  /** `step` raises the pitch along the scale (orb streaks, chains). pan -1..1. */
  sfx(name: Sfx, opts?: { step?: number; pan?: number; gain?: number }): void;
  /** 0 = silent, 1 = full, in steps that sound even to the ear. */
  setVolume(v: number): void;
}

// ───────────────────────── ui
export type Popup = 'good' | 'perfect' | 'chain' | 'parry' | 'near' | 'hurt' | 'ultra' | 'info';
export interface HudState {
  score: number;
  combo: number;          // current streak
  mult: number;           // 1..5
  comboFrac: number;      // 0..1 progress to the next multiplier
  hearts: number; maxHearts: number;
  /** Special attack "Raza" (laser). null = not unlocked yet: hide the gauge. charge 0..1 = cooldown progress. */
  ultra: { charge: number; ready: boolean; active: boolean } | null;
  progress: number;       // 0..1 through the level
  checkpoints: number[];  // positions 0..1 on the progress bar
  boss: { kind: import('./game/level.ts').BossKind; hp: number; max: number; /** Where each phase ends, 0..1 of the bar. */ marks: number[] } | null;
}
export interface RunResult {
  won: boolean; score: number; best: number; newBest: boolean;
  orbs: number; orbsTotal: number; smashed: number; enemiesTotal: number;
  /** Robots freed from cocoons; total 0 in levels without any. */ rescued: number; rescuedTotal: number;
  maxCombo: number; perfects: number; hits: number; deaths: number;
  stars: 0 | 1 | 2 | 3;
  /** This win opened the next level for the player. */
  unlockedNext: boolean;
}
export type ControlMode = 'keys' | 'camera';
export interface UiCallbacks {
  onPlay(mode: ControlMode): void;
  onResume(): void;
  onRestart(): void;
  onMenu(): void;
  onPause(): void;
  /** 0..1, 0 when the sound is off. `byPlayer` is false for the stored setting at startup. */
  onVolume(v: number, byPlayer: boolean): void;
}
export interface Ui {
  /** Called every frame while playing; must only touch the DOM on change. */
  hud(s: HudState): void;
  /** Floating text. x,y are 0..1 of the viewport. */
  popup(kind: Popup, text: string, x: number, y: number): void;
  /** Contextual hint chip near the bottom ("⬆ Sari!"). null hides it. key = keycap label or null. */
  hint(h: { text: string; key: string | null; icon: 'jump' | 'duck' | 'lanes' | 'strike' | 'shield' | 'ultra' } | null): void;
  /** Big centred word, e.g. "3", "2", "1", "START!", "RAZA!". Animates in and out by itself. */
  banner(text: string, tone?: 'normal' | 'ultra' | 'boss' | 'win'): void;
  /** Red vignette flash (hit). */
  hurt(): void;
  showLoading(frac: number): void;
  showMenu(best: number): void;
  showPlay(): void;
  showPause(): void;
  showResults(r: RunResult): void;
  /** Slot the body-control module puts its preview / calibration UI into. */
  readonly cameraSlot: HTMLElement;
}

// ───────────────────────── body control
export interface BodyControl {
  /** Loads model, opens webcam, calibrates (UI inside `slot`). Resolves when ready to play; rejects with a user-readable Romanian message. */
  start(slot: HTMLElement): Promise<void>;
  stop(): void;
  /** Game context, updated every frame, to settle ambiguous two-hand poses (shield vs. laser). */
  setContext(c: { ultraReady: boolean; shotIncoming: boolean }): void;
  readonly active: boolean;
  /** Smoothed motion-to-action latency estimate in ms (camera frame capture → action dispatch). */
  readonly latencyMs: number;
  readonly fps: number;
}
