import type { AreaName } from '../world/OfficeLevel';
import type { Mood } from './PostFX';

/**
 * COLOUR GRADE BY PLACE. The house look (grade.ts) is warm light over cool shadow. Each part of the
 * building leans on it differently, so a ride from the atrium to the server room is a change of
 * weather, and any screenshot says where it was taken. Small moves: nothing here may change how
 * readable a rail is against its floor.
 */
export const AREA_MOODS: Record<AreaName, Mood | null> = {
  atrium: { highlightTint: [1.10, 1.0, 0.89] },
  // Under the deck the sun never reaches: a little cooler and closer.
  under: { shadowTint: [0.80, 0.94, 1.17], highlightTint: [1.06, 1.0, 0.94], vignette: 0.24 },
  // The executive floor, late in the day.
  upper: { saturation: 1.09, highlightTint: [1.13, 1.0, 0.85], split: 0.72, bloom: 1.15 },
  // Chlorine and daylight.
  pool: { exposure: 0.88, saturation: 1.10, contrast: 1.46, split: 0.6, shadowTint: [0.76, 1.0, 1.12], highlightTint: [1.04, 1.005, 0.95], lift: [0.028, 0.040, 0.046], bloom: 1.15 },
  // Cold aisle.
  server: { saturation: 1.10, contrast: 1.58, split: 0.8, shadowTint: [0.72, 0.93, 1.25], highlightTint: [0.94, 1.0, 1.07], lift: [0.024, 0.034, 0.052], vignette: 0.24, bloom: 1.5, shafts: 1.4 },
  corridorE: { shadowTint: [0.80, 0.98, 1.13], highlightTint: [1.07, 1.0, 0.92] },
  corridorW: { shadowTint: [0.78, 0.94, 1.19], highlightTint: [1.03, 1.0, 0.97] },
};

/**
 * Under open sky by day. The house look pushes shadow toward blue to set off a sunset indoors; out here the sky has
 * already done that, and doing it twice painted every shaded step and bench navy.
 */
export const DAYLIGHT: Mood = { split: 0.22, contrast: 1.38, lift: [0.034, 0.035, 0.038] };
