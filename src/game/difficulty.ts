/** The same level at three speeds. Everything, the music included, runs at `tempo` times the written speed. */
export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];
export const TEMPO: Record<Difficulty, number> = { easy: 0.74, normal: 0.87, hard: 1 };
/** Harder pays more: every point earned is multiplied by this, on top of the combo. */
export const POINTS: Record<Difficulty, number> = { easy: 1, normal: 1.5, hard: 2 };
