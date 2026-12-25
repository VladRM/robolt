/** The same level at three speeds. Everything, the music included, runs at `tempo` times the written speed. */
export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];
export const TEMPO: Record<Difficulty, number> = { easy: 0.74, normal: 0.87, hard: 1 };
