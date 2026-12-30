import { chapterPosition, type LevelId } from '../game/level.ts';
import { t } from '../i18n.ts';

/** A level's name with its place in the chapter. */
export function levelText(id: LevelId): string {
  const { theme, number, total } = chapterPosition(id);
  return t('level.full', { chapter: t(`chapter.${theme}`), n: number, count: total, name: t(`level.${id}`) });
}
