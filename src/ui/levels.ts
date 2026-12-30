import { chapterPosition, type LevelId, type ThemeId } from '../game/level.ts';
import { t, type TextKey } from '../i18n.ts';

const CHAPTER: Record<ThemeId, TextKey> = { city: 'level.chapter', ruins: 'level.ruinsChapter', port: 'level.portChapter', foundry: 'level.foundryChapter', hive: 'level.hiveChapter' };
/** A level's name with its place in the chapter. */
export function levelText(id: LevelId): string {
  const { theme, number, total } = chapterPosition(id);
  return t(CHAPTER[theme], { n: number, count: total, name: t(`level.${id}`) });
}
