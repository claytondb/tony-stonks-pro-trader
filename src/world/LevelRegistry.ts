/**
 * Levels built by code (src/world/*Level.ts) rather than from LevelData object lists. Game
 * installs any level listed here through Game.installInterior; the office has its own path
 * (Game.buildOfficeFloorplate) because it also owns the lift and the levelsim layout.
 */
import type { OfficeInterior } from './OfficeLevel';
import { buildGarageInterior, garageMinimapFootprints, garageScatterOk } from './GarageLevel';
import { buildLobby, lobbyFootprints, LOBBY } from './LobbyLevel';
import { buildHighway, highwayFootprints, HIGHWAY } from './HighwayLevel';
import { buildHome, homeFootprints, HOME } from './HomeLevel';
import { buildForest, forestFootprints, FOREST } from './ForestLevel';
import { buildTrainyard, yardFootprints, YARD } from './TrainyardLevel';
import { buildRooftops, roofFootprints, ROOFS } from './RooftopLevel';
import { buildPier, pierFootprints, PIER } from './PierLevel';
import { buildPlaza, plazaFootprints, PLAZA } from './PlazaLevel';
import { buildStairwellInterior, stairwellMinimapFootprints } from './StairwellLevel';

export type Footprint = { x: number; z: number; w: number; d: number; rail: boolean };

export interface BuiltLevelDef {
  build(): OfficeInterior;
  minimap(): Footprint[];
  /** Where loose knockables may be scattered; absent = none at all. */
  scatterOk?(x: number, z: number): boolean;
  /** Beats for the guards: where each stands and where he walks to. Absent = a ring round the spawn. */
  police?: [[number, number, number], [number, number, number]][];
  /** Candidates generated before the filter (most are rejected). */
  scatterCandidates?: number;
}

export const BUILT_LEVELS: Record<string, BuiltLevelDef> = {
  ch1_garage: { build: () => buildGarageInterior(), minimap: garageMinimapFootprints, scatterOk: garageScatterOk, scatterCandidates: 400 },
  ch2_downtown: { build: buildPlaza, minimap: plazaFootprints, police: PLAZA.beats },
  story_2_stairwell: { build: () => buildStairwellInterior(), minimap: stairwellMinimapFootprints },
  story_3_lobby: { build: buildLobby, minimap: lobbyFootprints, police: LOBBY.beats },
  story_4_highway: { build: buildHighway, minimap: highwayFootprints, police: HIGHWAY.beats },
  story_5_home: { build: buildHome, minimap: homeFootprints, police: HOME.beats },
  story_6_forest: { build: buildForest, minimap: forestFootprints, police: FOREST.beats },
  story_7_trainyard: { build: buildTrainyard, minimap: yardFootprints, police: YARD.beats },
  story_8_rooftops: { build: buildRooftops, minimap: roofFootprints, police: ROOFS.beats },
  story_9_finale: { build: buildPier, minimap: pierFootprints, police: PIER.beats },
};
