import { CITY_LEVEL_IDS, cityLevelNumber, type LevelId } from '../game/level.ts';
import { t } from '../i18n.ts';

/** A chapter level has a number within City; the following maps stand alone. */
export function levelText(id: LevelId): string {
  const n = cityLevelNumber(id);
  const name = t(`level.${id}`);
  return n === undefined ? t('level.map', { name }) : t('level.chapter', { n, count: CITY_LEVEL_IDS.length, name });
}
