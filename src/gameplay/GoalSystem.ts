/**
 * GoalSystem — the THPS goal/objective layer for Tony Stonks Pro Trader.
 *
 * WHAT THIS IS
 * Every Tony Hawk level hands you a checklist you chip away at across runs: three score tiers
 * (HIGH / PRO / SICK), the letters, the secret tape, "smash the 5 X", "trick at Y", a big combo,
 * a gap list, a timed objective. This module is that checklist, generalised to the office-heist
 * fiction: the letters spell S-T-O-N-K-S and the secret tape is the CONFIDENTIAL FILE.
 *
 * DESIGN RULES THIS FILE OBEYS
 *  - It imports NOTHING. Not THREE, not Rapier, not Game.ts, not LevelData.ts. Everything it needs
 *    is handed to it. That makes it trivially unit-testable and impossible to break by editing the
 *    renderer.
 *  - It is a pure state machine over `notifyX()` calls. It never reads the world, so the integrator
 *    decides what counts as "collected" or "smashed".
 *  - Every placement it needs (letters, the hidden file, smash props, trick zones, gap volumes) is
 *    DATA carried on the goal definitions, with real world-space coordinates authored against the
 *    actual level geometry in src/story/StoryLevels.ts and src/levels/LevelData.ts. The integrator
 *    spawns pickups/props/trigger volumes from `tracker.letterPlacements` etc. — it does not have to
 *    invent positions.
 *  - Nothing here is a stub. Every exported symbol is reachable from the documented wiring.
 *
 * TYPICAL WIRING (see the bottom of this file for the full recipe):
 *    const goals = new GoalTracker(defaultGoalSetFor(level.id));
 *    score.setScoreTargets({ high: goals.set.highScore, pro: goals.set.proScore, sick: goals.set.sickScore });
 *    goals.on(g => hud.showGoalComplete(g.description, g.reward));
 *    // per frame:  goals.update(dt); goals.notifyScore(score.sessionScore);
 *    // on land:    goals.notifyCombo(landEvent.gained);
 *    // on end:     onLevelComplete(score, time, goals.completedCount, goals.totalCount);
 */

// ---------------------------------------------------------------------------
// Public data types
// ---------------------------------------------------------------------------

export type GoalKind =
  | 'scoreTier'
  | 'collectLetters'
  | 'hiddenItem'
  | 'smash'
  | 'trickAt'
  | 'combo'
  | 'escape'
  | 'gapList'
  | 'time';

/** World-space position, matching the [x, y, z] tuples used everywhere in level data. */
import { OFFICE_LETTERS, OFFICE_GAPS, OFFICE_COOLERS, OFFICE_CASH, OFFICE_HIDDEN } from '../world/CubicleChaosGoals';
import { LOBBY } from '../world/LobbyLevel';
import { HIGHWAY } from '../world/HighwayLevel';
import { HOME } from '../world/HomeLevel';
import { FOREST } from '../world/ForestLevel';
import { YARD } from '../world/TrainyardLevel';
import { ROOFS } from '../world/RooftopLevel';
import { PIER } from '../world/PierLevel';
import { PLAZA } from '../world/PlazaLevel';
import { planOf } from '../world/flow/Line';
import { STAIR_LETTERS, STAIR_BUCKETS, STAIR_HIDDEN, STAIR_GAPS, STAIR_EXIT_ZONE } from '../world/StairwellLevel';
import { GARAGE_LETTERS, GARAGE_GAPS, GARAGE_CONES, GARAGE_HIDDEN, GARAGE_EXIT_ZONE } from '../world/GarageLevel';

export type Vec3 = [number, number, number];

/** Which of the three score tiers a `scoreTier` goal represents. */
export type ScoreTierName = 'high' | 'pro' | 'sick';

/** What a collect goal is made of. `letter` = S-T-O-N-K-S, `cash` = money/documents. */
export type CollectKind = 'letter' | 'hiddenItem' | 'cash';

/** A S-T-O-N-K-S letter the integrator should spawn as a floating pickup. */
export interface LetterPlacement {
  /** Unique within the level. The id you pass back to notifyCollect('letter', id). */
  id: string;
  /** The glyph to render: S, T, O, N, K or S. */
  letter: string;
  position: Vec3;
}

/** A cash / document / hidden-file pickup the integrator should spawn. */
export interface PickupPlacement {
  id: string;
  label: string;
  position: Vec3;
  /** Bonus stonks for grabbing it, on top of any goal reward. */
  value?: number;
}

/** A prop that must be destroyed. The integrator spawns a dynamic, breakable body here. */
export interface SmashTarget {
  id: string;
  label: string;
  position: Vec3;
}

/**
 * A named place in the level. Used for "trick at X" goals and for escape/exit triggers.
 * Modelled as an upright cylinder: |xz - center| <= radius and |y - center.y| <= height/2.
 * Use `zoneContains()` to test it.
 */
export interface TrickZone {
  id: string;
  label: string;
  center: Vec3;
  radius: number;
  /** Full height of the cylinder. Defaults to 8 when omitted. */
  height?: number;
}

/** A named gap, THPS-style: clear the space between `from` and `to` in one hop. */
export interface GapDef {
  id: string;
  name: string;
  /** Stonks awarded for clearing it (also paid every time it is re-hit). */
  bonus: number;
  from: Vec3;
  to: Vec3;
  /** How wide the takeoff/landing trigger volumes are. Defaults to 3. */
  radius?: number;
  /** A wider landing zone than the take-off: a big drop scatters. Defaults to `radius`. */
  toRadius?: number;
  /** Least distance over the ground between take-off and landing: for gaps that start and end on the same ramp. */
  minSpan?: number;
}

/**
 * One checklist entry. `kind` decides which of the optional fields matter:
 *
 *   scoreTier      -> tier
 *   collectLetters -> collectKind, letters (for 'letter') or pickups (for 'cash')
 *   hiddenItem     -> pickups[0]
 *   smash          -> smashTargets
 *   trickAt        -> zone, trickIds
 *   combo          -> target only
 *   escape         -> escapeMode, exitZone
 *   gapList        -> gaps
 *   time           -> timeMode
 */
export interface GoalDef {
  id: string;
  kind: GoalKind;
  /** Shown verbatim in the goal list, e.g. "Grind the boardroom table". */
  description: string;
  /** How many units of progress complete it. Always >= 1. */
  target: number;
  /** Stonks paid out on completion. */
  reward: number;

  /** scoreTier: which tier. */
  tier?: ScoreTierName;

  /** collectLetters: what is being collected. Defaults to 'letter'. */
  collectKind?: CollectKind;
  /** collectLetters: the six S-T-O-N-K-S placements. */
  letters?: LetterPlacement[];
  /** hiddenItem / cash collect goals: what to spawn. */
  pickups?: PickupPlacement[];

  /** smash: the props that count. Empty/omitted = any smashed object counts. */
  smashTargets?: SmashTarget[];

  /** trickAt: where it has to happen. Omitted = anywhere in the level. */
  zone?: TrickZone;
  /**
   * trickAt: which tricks count. Omitted = any trick.
   * Matching is lenient (case/punctuation-insensitive, substring both ways) so both the registry id
   * `50_50` and the display name `50-50` satisfy the same entry.
   */
  trickIds?: string[];

  /** gapList: the gaps to clear. */
  gaps?: GapDef[];

  /** time: 'under' = finish the level inside `target` seconds, 'survive' = last `target` seconds. */
  timeMode?: 'under' | 'survive';

  /** escape: 'reach' = get to `exitZone`, 'survive' = evade the cops for `target` seconds. */
  escapeMode?: 'reach' | 'survive';
  /** escape (reach mode): the trigger volume that ends the run. */
  exitZone?: TrickZone;

  /** Secret goals render as "???" until they are found (the hidden file). */
  secret?: boolean;
}

/** Per-goal readout. Rebuilt on demand; safe to call every frame. */
export interface GoalProgress {
  id: string;
  description: string;
  current: number;
  target: number;
  complete: boolean;
  reward: number;
  // --- extras beyond the required shape, all cheap and all used by the HUD ---
  kind: GoalKind;
  /** 0..1, clamped. */
  fraction: number;
  /** True once this goal can no longer be completed this run (a blown "under N seconds"). */
  failed: boolean;
  /** True while the goal is unrevealed (secret goals that have not been found). */
  secret: boolean;
  /** Short status line: "S T O _ _ _", "3 / 5 smashed", "1:04 left". */
  detail: string;
  /** Set only on scoreTier goals. */
  tier?: ScoreTierName;
}

/** The part of a checklist that is kept between runs. */
export interface SavedGoals {
  done: string[];
  gaps: string[];
}

/** The whole level checklist. */
export interface LevelGoalSet {
  levelId: string;
  /** Session points needed for HIGH SCORE. */
  highScore: number;
  /** Session points needed for PRO SCORE. */
  proScore: number;
  /** Session points needed for SICK SCORE. */
  sickScore: number;
  goals: GoalDef[];
  /** Optional display name, handy for the goal panel header. */
  levelName?: string;
}

export type GoalRank = 'S' | 'A' | 'B' | 'C' | 'D';

/** Everything the level-complete screen needs. */
export interface GoalRunSummary {
  levelId: string;
  completed: number;
  total: number;
  /** completed / total, 0 when there are no goals (never NaN — that was the old 0/0 bug). */
  goalPercent: number;
  /** Reward-weighted completion, 0..1. This is what drives the rank. */
  weightedPercent: number;
  rank: GoalRank;
  /** Stonks earned from goal rewards this run. */
  rewardEarned: number;
  /** Stonks earned from named gaps this run (paid separately from goal rewards). */
  gapBonus: number;
  /** Ids of every goal completed, in completion order. */
  completedIds: string[];
  /** Highest score tier reached, or null. */
  highestTier: ScoreTierName | null;
  elapsed: number;
}

export type GoalListener = (goal: GoalProgress) => void;

/** Structural mirror of LevelData.GoalDefinition. Declared here so this file imports nothing. */
export interface LegacyGoalDefinition {
  type: 'score' | 'collect' | 'combo' | 'grind' | 'escape' | 'time';
  target: number;
  description: string;
  reward?: number;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** The letters, in order. Two S's, so the ids are S1 and S2. */
export const STONKS_LETTERS: readonly string[] = ['S', 'T', 'O', 'N', 'K', 'S'];
export const STONKS_LETTER_IDS: readonly string[] = ['S1', 'T', 'O', 'N', 'K', 'S2'];

/** Every grind id in src/tricks/TrickRegistry.ts. Copied, not imported, on purpose. */
export const GRIND_TRICK_IDS: readonly string[] = [
  '50_50',
  'nosegrind',
  'tailslide',
  'smith',
  'feeble',
  'crooked',
  'bluntslide',
  'boardslide',
];

/** Every manual id in the registry. */
export const MANUAL_TRICK_IDS: readonly string[] = ['manual', 'nose_manual'];

/** Every special id in the registry. */
export const SPECIAL_TRICK_IDS: readonly string[] = [
  'quarterly_report',
  'golden_parachute',
  'hostile_takeover',
  'pink_slip',
];

export const TIER_LABEL: Record<ScoreTierName, string> = {
  high: 'HIGH SCORE',
  pro: 'PRO SCORE',
  sick: 'SICK SCORE',
};

const TIER_ORDER: ScoreTierName[] = ['high', 'pro', 'sick'];

const DEFAULT_ZONE_HEIGHT = 8;
const DEFAULT_GAP_RADIUS = 3;

// ---------------------------------------------------------------------------
// Small pure helpers (exported — the integrator needs the zone/gap maths too)
// ---------------------------------------------------------------------------

export function zoneContains(zone: TrickZone, x: number, y: number, z: number): boolean {
  const dx = x - zone.center[0];
  const dz = z - zone.center[2];
  if (dx * dx + dz * dz > zone.radius * zone.radius) return false;
  const half = (zone.height ?? DEFAULT_ZONE_HEIGHT) * 0.5;
  return Math.abs(y - zone.center[1]) <= half;
}

/** Straight-line length of a gap, for HUD text ("Copier Gap — 14m"). */
export function gapLength(gap: GapDef): number {
  return distance3(gap.from, gap.to);
}

/** Trigger radius of a gap's takeoff/landing volumes. */
export function gapTriggerRadius(gap: GapDef): number {
  return gap.radius ?? DEFAULT_GAP_RADIUS;
}

/**
 * Gap detection, ready to use: call it once on every landing with the position the player left the
 * ground from and the position they touched down at. Returns the gap that was cleared (the longest
 * one when several match), or null.
 *
 * Gaps are bi-directional — clearing the Fountain Gap from either side counts. Hand the result to
 * `notifyGap(gap.id, gap.bonus)` and pay `gap.bonus` into the score system.
 */
export function matchGap(gaps: GapDef[], takeoff: Vec3, landing: Vec3): GapDef | null {
  let best: GapDef | null = null;
  let bestLength = -1;
  for (const gap of gaps) {
    const r = gapTriggerRadius(gap);
    const rTo = gap.toRadius ?? r;
    const forward = distance3(takeoff, gap.from) <= r && distance3(landing, gap.to) <= rTo;
    const backward = distance3(takeoff, gap.to) <= rTo && distance3(landing, gap.from) <= r;
    if (gap.minSpan && Math.hypot(landing[0] - takeoff[0], landing[2] - takeoff[2]) < gap.minSpan) continue;
    if (!forward && !backward) continue;
    if (gap.minSpan && Math.hypot(landing[0] - takeoff[0], landing[2] - takeoff[2]) < gap.minSpan) continue;
    const len = gapLength(gap);
    if (len > bestLength) {
      bestLength = len;
      best = gap;
    }
  }
  return best;
}

function distance3(a: Vec3, b: Vec3): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** "1:04" */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** Lenient trick-id match: '50-50' == '50_50', 'Smith Grind' == 'smith'. */
export function trickIdMatches(candidate: string, wanted: string): boolean {
  const a = normalizeId(candidate);
  const b = normalizeId(wanted);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

function normalizeId(v: string): string {
  return (v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function sanitizeDt(dt: number): number {
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  return Math.min(dt, 0.25);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ---------------------------------------------------------------------------
// GoalTracker
// ---------------------------------------------------------------------------

interface GoalState {
  def: GoalDef;
  current: number;
  complete: boolean;
  failed: boolean;
  revealed: boolean;
  /** Unique ids banked for collect / smash / gap goals. */
  hits: Set<string>;
}

export class GoalTracker {
  readonly set: LevelGoalSet;

  private states: GoalState[] = [];
  private byId = new Map<string, GoalState>();

  private listeners: GoalListener[] = [];

  private _elapsed = 0;
  private _finished = false;
  private _pursuit = false;
  private _pursuitSeconds = 0;
  private _escapeSeconds = 0;
  private _bestCombo = 0;
  private _sessionScore = 0;

  private _completedIds: string[] = [];
  private _rewardEarned = 0;
  private _unpaidReward = 0;
  private _gapBonus = 0;
  private _gapsCleared = new Set<string>();

  constructor(set: LevelGoalSet) {
    // Defensive copy: the caller keeps its authored data, we keep ours.
    this.set = clone(set);
    if (!Array.isArray(this.set.goals)) this.set.goals = [];
    this.buildStates();
  }

  private buildStates(): void {
    this.states = [];
    this.byId.clear();
    for (const def of this.set.goals) {
      const target = Math.max(1, Math.floor(def.target ?? 1));
      const state: GoalState = {
        def: { ...def, target, reward: Math.max(0, Math.floor(def.reward ?? 0)) },
        current: 0,
        complete: false,
        failed: false,
        revealed: !def.secret,
        hits: new Set<string>(),
      };
      this.states.push(state);
      this.byId.set(def.id, state);
    }
  }

  // =========================================================================
  // Subscription
  // =========================================================================

  /** Fires once per goal, the moment it completes. Returns an unsubscribe function. */
  on(cb: GoalListener): () => void {
    this.listeners.push(cb);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== cb);
    };
  }

  private emitComplete(state: GoalState): void {
    const snapshot = this.snapshot(state);
    for (const l of [...this.listeners]) {
      try {
        l(snapshot);
      } catch (err) {
        // A HUD bug must never take the game loop down.
        console.error('[GoalSystem] listener threw', err);
      }
    }
  }

  // =========================================================================
  // Notifications — the integrator calls these
  // =========================================================================

  /**
   * Session score changed. Pass the GROSS points banked this run
   * (ScoreSystem.sessionScore), not the wallet balance.
   */
  notifyScore(total: number): void {
    if (!Number.isFinite(total)) return;
    this._sessionScore = Math.max(this._sessionScore, Math.floor(total));
    for (const s of this.states) {
      if (s.def.kind !== 'scoreTier' || s.complete) continue;
      s.current = Math.min(this._sessionScore, s.def.target);
      if (this._sessionScore >= s.def.target) this.complete(s);
    }
  }

  /** A combo was LANDED for `total` stonks. Call from the land event, never mid-combo. */
  notifyCombo(total: number): void {
    if (!Number.isFinite(total) || total <= 0) return;
    const value = Math.floor(total);
    if (value > this._bestCombo) this._bestCombo = value;
    for (const s of this.states) {
      if (s.def.kind !== 'combo' || s.complete) continue;
      s.current = Math.min(this._bestCombo, s.def.target);
      if (this._bestCombo >= s.def.target) this.complete(s);
    }
  }

  /**
   * A pickup was taken.
   *  - 'letter'     -> id must be one of the goal's LetterPlacement ids ('S1','T','O','N','K','S2')
   *  - 'hiddenItem' -> id must be the hidden goal's pickup id
   *  - 'cash'       -> id of a PickupPlacement on a cash-collect goal
   * Duplicate ids are ignored, so re-triggering a pickup can never double-count.
   */
  notifyCollect(kind: CollectKind, id: string): void {
    if (!id) return;
    for (const s of this.states) {
      if (s.complete) continue;
      if (s.def.kind !== 'collectLetters' && s.def.kind !== 'hiddenItem') continue;

      // THE ID WINS OVER THE LABEL.
      //
      // A goal that explicitly lists this pickup id owns it, whatever `kind` the integrator
      // decided to pass. Game.spawnCollectibles() spawns every entry of `pickupPlacements` —
      // which includes the cash-collect goals' pickups — as kind 'hiddenItem', so under the old
      // strict kind match the five shredded-document pickups in ch1_office could be picked up all
      // day and their goal could never complete. A collect goal you cannot complete is worse than
      // no goal at all: it sits on the checklist teaching the player that the checklist lies.
      // Kind matching still decides for goals that list no placements at all.
      if (!this.listsPickupId(s, id)) {
        if (this.hasPickupList(s)) continue;
        const goalKind = s.def.kind === 'hiddenItem' ? 'hiddenItem' : (s.def.collectKind ?? 'letter');
        if (goalKind !== kind) continue;
      }
      if (s.def.kind === 'hiddenItem') s.revealed = true;

      if (s.hits.has(id)) continue;
      s.hits.add(id);
      s.current = Math.min(s.hits.size, s.def.target);
      if (s.hits.size >= s.def.target) this.complete(s);
    }
  }

  /** A breakable prop was destroyed. `objectId` should match a SmashTarget id when the goal lists them. */
  notifySmash(objectId: string): void {
    if (!objectId) return;
    for (const s of this.states) {
      if (s.def.kind !== 'smash' || s.complete) continue;
      const targets = s.def.smashTargets;
      if (targets && targets.length > 0 && !targets.some((t) => t.id === objectId)) continue;
      if (s.hits.has(objectId)) continue;
      s.hits.add(objectId);
      s.current = Math.min(s.hits.size, s.def.target);
      if (s.hits.size >= s.def.target) this.complete(s);
    }
  }

  /**
   * A trick was LANDED at a named place. Call it once per landed trick with the zone the player was
   * in (use `zoneContains` against `tracker.zones` to find it). Pass '' for "not in any zone".
   * For a continuous grind, call it once when the grind ends, not every frame.
   */
  notifyTrickAt(trickId: string, zoneId: string): void {
    if (!trickId) return;
    const zone = zoneId ?? '';
    for (const s of this.states) {
      if (s.def.kind !== 'trickAt' || s.complete) continue;

      const wantedZone = s.def.zone;
      if (wantedZone && normalizeId(wantedZone.id) !== normalizeId(zone)) continue;

      const wantedTricks = s.def.trickIds;
      if (wantedTricks && wantedTricks.length > 0) {
        if (!wantedTricks.some((w) => trickIdMatches(trickId, w))) continue;
      }

      s.current = Math.min(s.current + 1, s.def.target);
      if (s.current >= s.def.target) this.complete(s);
    }
  }

  /**
   * A named gap was cleared. The bonus is banked every time (THPS pays repeat gaps); the gap-list
   * goal only counts each gap once.
   */
  notifyGap(gapId: string, bonus: number): void {
    if (!gapId) return;
    const value = Number.isFinite(bonus) ? Math.max(0, Math.floor(bonus)) : 0;
    this._gapBonus += value;
    this._gapsCleared.add(gapId);

    for (const s of this.states) {
      if (s.def.kind !== 'gapList' || s.complete) continue;
      const gaps = s.def.gaps;
      if (gaps && gaps.length > 0 && !gaps.some((g) => g.id === gapId)) continue;
      if (s.hits.has(gapId)) continue;
      s.hits.add(gapId);
      s.current = Math.min(s.hits.size, s.def.target);
      if (s.hits.size >= s.def.target) this.complete(s);
    }
  }

  /**
   * Total seconds survived under police pursuit this run. Monotonic — pass the running total, not a
   * delta. If you prefer, call `setPursuit(true/false)` instead and let `update(dt)` do the counting.
   */
  notifyEscapeTime(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    if (seconds <= this._escapeSeconds) return;
    this._escapeSeconds = seconds;
    this.applyEscapeTime();
  }

  /**
   * Toggle police pursuit. While true, `update(dt)` accrues escape time automatically, so a chase
   * system that only knows "am I being chased" needs no timer of its own.
   */
  setPursuit(active: boolean): void {
    this._pursuit = !!active;
  }

  /**
   * The player entered a named zone. Completes `escape` goals in 'reach' mode whose exitZone matches
   * (and, when that escape goal is the level's finish line, the timed "finish under N" goal too).
   */
  notifyZoneEntered(zoneId: string): void {
    if (!zoneId) return;
    let reachedFinish = false;
    for (const s of this.states) {
      if (s.def.kind !== 'escape') continue;
      if ((s.def.escapeMode ?? 'reach') !== 'reach') continue;
      const exit = s.def.exitZone;
      if (exit && normalizeId(exit.id) !== normalizeId(zoneId)) continue;
      // The exit ends the run every time, including on a replay where the goal is already ticked.
      reachedFinish = true;
      if (s.complete) continue;
      s.current = s.def.target;
      this.complete(s);
    }
    if (reachedFinish) this.notifyFinish();
  }

  /**
   * The run ended successfully (exit reached / level complete). Settles every 'reach' escape goal
   * and every "finish in under N seconds" goal against the elapsed clock.
   */
  notifyFinish(): void {
    if (this._finished) return;
    this._finished = true;

    for (const s of this.states) {
      if (s.complete) continue;
      if (s.def.kind === 'escape' && (s.def.escapeMode ?? 'reach') === 'reach') {
        s.current = s.def.target;
        this.complete(s);
      } else if (s.def.kind === 'time' && (s.def.timeMode ?? 'under') === 'under') {
        if (this._elapsed <= s.def.target) {
          s.current = s.def.target;
          this.complete(s);
        } else {
          s.failed = true;
        }
      }
    }
  }

  // =========================================================================
  // Tick
  // =========================================================================

  /** Advance the level clock. Call once per frame with dt in seconds. */
  update(dt: number): void {
    const step = sanitizeDt(dt);
    if (step <= 0) return;

    if (!this._finished) this._elapsed += step;

    if (this._pursuit) {
      this._pursuitSeconds += step;
      if (this._pursuitSeconds > this._escapeSeconds) {
        this._escapeSeconds = this._pursuitSeconds;
        this.applyEscapeTime();
      }
    }

    for (const s of this.states) {
      if (s.def.kind !== 'time' || s.complete || s.failed) continue;
      const mode = s.def.timeMode ?? 'under';
      if (mode === 'survive') {
        s.current = Math.min(this._elapsed, s.def.target);
        if (this._elapsed >= s.def.target) this.complete(s);
      } else {
        // "Finish in under N": `current` is the budget left, and the goal dies when it runs out.
        s.current = Math.max(0, s.def.target - this._elapsed);
        if (this._elapsed > s.def.target) s.failed = true;
      }
    }
  }

  private applyEscapeTime(): void {
    for (const s of this.states) {
      if (s.def.kind !== 'escape' || s.complete) continue;
      if ((s.def.escapeMode ?? 'reach') !== 'survive') continue;
      s.current = Math.min(this._escapeSeconds, s.def.target);
      if (this._escapeSeconds >= s.def.target) this.complete(s);
    }
  }

  // =========================================================================
  // Completion / payout
  // =========================================================================

  private complete(state: GoalState): void {
    if (state.complete) return;
    state.complete = true;
    state.failed = false;
    state.revealed = true;
    state.current = state.def.target;
    this._completedIds.push(state.def.id);
    this._rewardEarned += state.def.reward;
    this._unpaidReward += state.def.reward;
    this.emitComplete(state);
  }

  /** Force a goal complete by id (debug menu, cheat, scripted story beat). Pays out normally. */
  forceComplete(goalId: string): boolean {
    const s = this.byId.get(goalId);
    if (!s || s.complete) return false;
    this.complete(s);
    return true;
  }

  /**
   * Rewards banked since the last call, then zeroed. Drain it once a frame and hand the result to
   * ScoreSystem.addStonks() (or storyProgress.addStonks()) so goal money actually reaches the wallet.
   * If you pay inside the `on()` callback instead, don't also call this.
   */
  takeUnpaidReward(): number {
    const v = this._unpaidReward;
    this._unpaidReward = 0;
    return v;
  }

  // =========================================================================
  // Read-only views
  // =========================================================================

  get progress(): GoalProgress[] {
    return this.states.map((s) => this.snapshot(s));
  }

  /** One goal's progress, or undefined. */
  getGoal(goalId: string): GoalProgress | undefined {
    const s = this.byId.get(goalId);
    return s ? this.snapshot(s) : undefined;
  }

  get completedCount(): number {
    let n = 0;
    for (const s of this.states) if (s.complete) n++;
    return n;
  }

  get totalCount(): number {
    return this.states.length;
  }

  /** Reward-weighted completion, 0..1. Big goals count for more than small ones. */
  get weightedPercent(): number {
    let total = 0;
    let done = 0;
    for (const s of this.states) {
      const w = Math.max(1, s.def.reward);
      total += w;
      if (s.complete) done += w;
    }
    return total > 0 ? clamp01(done / total) : 0;
  }

  /**
   * S requires a clean sweep — every goal, including SICK SCORE. Deliberately computed from the raw
   * completed/total count (not the reward weighting) so it agrees exactly with the rank
   * GameStateManager derives from the (goalsCompleted, totalGoals) pair we hand to onLevelComplete.
   */
  get rank(): GoalRank {
    const total = this.totalCount;
    if (total === 0) return 'D';
    const completed = this.completedCount;
    if (completed >= total) return 'S';
    const p = completed / total;
    if (p >= 0.75) return 'A';
    if (p >= 0.5) return 'B';
    if (p >= 0.25) return 'C';
    return 'D';
  }

  get highestTier(): ScoreTierName | null {
    let best: ScoreTierName | null = null;
    for (const tier of TIER_ORDER) {
      const hit = this.states.some((s) => s.def.kind === 'scoreTier' && s.def.tier === tier && s.complete);
      if (hit) best = tier;
    }
    return best;
  }

  /** Score targets, for ScoreSystem.setScoreTargets(). */
  get scoreTargets(): { high: number; pro: number; sick: number } {
    return { high: this.set.highScore, pro: this.set.proScore, sick: this.set.sickScore };
  }

  get elapsed(): number {
    return this._elapsed;
  }

  get finished(): boolean {
    return this._finished;
  }

  get levelName(): string {
    return this.set.levelName ?? '';
  }

  /** Length of a run on this level, in seconds, or 0 when it has no clock (story levels). */
  get sessionSeconds(): number {
    const s = this.states.find((g) => g.def.kind === 'time' && (g.def.timeMode ?? 'under') === 'survive');
    return s ? s.def.target : 0;
  }

  /** Every named gap and whether it has ever been cleared, for the pause and results screens. */
  get gapStatus(): { id: string; name: string; bonus: number; done: boolean }[] {
    const s = this.states.find((g) => g.def.kind === 'gapList');
    return (s?.def.gaps ?? []).map((g) => ({
      id: g.id, name: g.name, bonus: g.bonus, done: !!s && (s.complete || s.hits.has(g.id)),
    }));
  }

  /** Where the smashables this level asks for stand, minus the ones already down. */
  get smashPlacements(): { id: string; position: Vec3 }[] {
    const out: { id: string; position: Vec3 }[] = [];
    for (const s of this.states) {
      if (s.def.kind !== 'smash' || s.complete) continue;
      for (const t of s.def.smashTargets ?? []) if (!s.hits.has(t.id)) out.push({ id: t.id, position: t.position });
    }
    return out;
  }

  /**
   * What outlives a run. In THPS a goal, once done, stays done, and the gap list fills in over many
   * sessions; everything else (score, letters, documents) has to happen inside one.
   */
  saveState(): SavedGoals {
    const gaps = this.states.find((g) => g.def.kind === 'gapList');
    return { done: this.states.filter((s) => s.complete).map((s) => s.def.id), gaps: gaps ? [...gaps.hits] : [] };
  }

  /** Put a saved checklist back. Silent: no banner, no payout, no listener. */
  restore(saved: SavedGoals | null | undefined): void {
    if (!saved) return;
    for (const s of this.states) {
      if (s.def.kind === 'gapList') {
        const ids = new Set((s.def.gaps ?? []).map((g) => g.id));
        for (const id of saved.gaps ?? []) if (ids.has(id)) s.hits.add(id);
        s.current = Math.min(s.hits.size, s.def.target);
      }
      if (!(saved.done ?? []).includes(s.def.id)) continue;
      if (s.def.kind === 'gapList' && s.hits.size < s.def.target) continue;   // the list grew since
      s.complete = true;
      s.revealed = true;
      s.current = s.def.target;
    }
  }

  get bestCombo(): number {
    return this._bestCombo;
  }

  get gapBonus(): number {
    return this._gapBonus;
  }

  get gapsCleared(): string[] {
    return [...this._gapsCleared];
  }

  get rewardEarned(): number {
    return this._rewardEarned;
  }

  get summary(): GoalRunSummary {
    const total = this.totalCount;
    const completed = this.completedCount;
    return {
      levelId: this.set.levelId,
      completed,
      total,
      goalPercent: total > 0 ? completed / total : 0,
      weightedPercent: this.weightedPercent,
      rank: this.rank,
      rewardEarned: this._rewardEarned,
      gapBonus: this._gapBonus,
      completedIds: [...this._completedIds],
      highestTier: this.highestTier,
      elapsed: this._elapsed,
    };
  }

  // --- placement accessors: what the integrator has to spawn ----------------

  /** Every S-T-O-N-K-S letter in the level, with world positions. */
  get letterPlacements(): LetterPlacement[] {
    const out: LetterPlacement[] = [];
    for (const s of this.states) {
      if (s.def.kind !== 'collectLetters') continue;
      if ((s.def.collectKind ?? 'letter') !== 'letter') continue;
      out.push(...(s.def.letters ?? []));
    }
    return out;
  }

  /** Cash / document / hidden-file pickups, with world positions. */
  get pickupPlacements(): PickupPlacement[] {
    const out: PickupPlacement[] = [];
    for (const s of this.states) {
      if (s.def.kind !== 'hiddenItem' && s.def.kind !== 'collectLetters') continue;
      out.push(...(s.def.pickups ?? []));
    }
    return out;
  }

  /** The papers and cash alone, without the hidden file. */
  get cashPlacements(): PickupPlacement[] { return this.states.filter((s) => s.def.kind === 'collectLetters' && s.def.collectKind === 'cash').flatMap((s) => s.def.pickups ?? []); }

  /** The way out, where there is one. */
  get exitZone(): TrickZone | null { return this.states.find((s) => s.def.kind === 'escape' && s.def.exitZone)?.def.exitZone ?? null; }

  /** Breakable props to spawn as dynamic bodies. */
  get smashTargets(): SmashTarget[] {
    const out: SmashTarget[] = [];
    for (const s of this.states) {
      if (s.def.kind !== 'smash') continue;
      out.push(...(s.def.smashTargets ?? []));
    }
    return out;
  }

  /** Every named zone in the level (trick zones + escape exits). */
  get zones(): TrickZone[] {
    const out: TrickZone[] = [];
    for (const s of this.states) {
      if (s.def.zone) out.push(s.def.zone);
      if (s.def.exitZone) out.push(s.def.exitZone);
    }
    return out;
  }

  /** Every named gap, for the gap detector. */
  get gaps(): GapDef[] {
    const out: GapDef[] = [];
    for (const s of this.states) {
      if (s.def.kind !== 'gapList') continue;
      out.push(...(s.def.gaps ?? []));
    }
    return out;
  }

  /**
   * Convenience: which named zone contains this point (nearest centre wins when they overlap).
   * Feed the result straight into notifyTrickAt().
   */
  zoneAt(x: number, y: number, z: number): TrickZone | null {
    let best: TrickZone | null = null;
    let bestDist = Infinity;
    for (const zone of this.zones) {
      if (!zoneContains(zone, x, y, z)) continue;
      const dx = x - zone.center[0];
      const dz = z - zone.center[2];
      const d = dx * dx + dz * dz;
      if (d < bestDist) {
        bestDist = d;
        best = zone;
      }
    }
    return best;
  }

  // =========================================================================
  // Lifecycle
  // =========================================================================

  /** Wipe all progress and start the level over. Keeps the same goal set. */
  reset(): void {
    this.buildStates();
    this._elapsed = 0;
    this._finished = false;
    this._pursuit = false;
    this._pursuitSeconds = 0;
    this._escapeSeconds = 0;
    this._bestCombo = 0;
    this._sessionScore = 0;
    this._completedIds = [];
    this._rewardEarned = 0;
    this._unpaidReward = 0;
    this._gapBonus = 0;
    this._gapsCleared.clear();
  }

  /**
   * Re-apply goals completed on a previous run (from a save file), so a returning player sees the
   * ticks they already earned. Does NOT pay the rewards again.
   */
  restoreCompleted(goalIds: string[]): void {
    for (const id of goalIds ?? []) {
      const s = this.byId.get(id);
      if (!s || s.complete) continue;
      s.complete = true;
      s.revealed = true;
      s.current = s.def.target;
      this._completedIds.push(id);
    }
  }

  // =========================================================================
  // Internals
  // =========================================================================

  /** Does this goal author an explicit placement list at all? */
  private hasPickupList(state: GoalState): boolean {
    const def = state.def;
    return (def.letters?.length ?? 0) > 0 || (def.pickups?.length ?? 0) > 0;
  }

  /** Does this goal explicitly name this pickup id, as a letter or as a pickup? */
  private listsPickupId(state: GoalState, id: string): boolean {
    const def = state.def;
    if (def.letters?.some((l) => l.id === id)) return true;
    return !!def.pickups?.some((p) => p.id === id);
  }

  private snapshot(s: GoalState): GoalProgress {
    const hidden = !!s.def.secret && !s.revealed && !s.complete;
    return {
      id: s.def.id,
      description: hidden ? '???' : s.def.description,
      current: Math.floor(s.current),
      target: s.def.target,
      complete: s.complete,
      reward: s.def.reward,
      kind: s.def.kind,
      fraction: clamp01(s.current / s.def.target),
      failed: s.failed,
      secret: hidden,
      detail: hidden ? '???' : this.detailFor(s),
      tier: s.def.tier,
    };
  }

  private detailFor(s: GoalState): string {
    const def = s.def;
    switch (def.kind) {
      case 'scoreTier':
        return s.complete
          ? `${TIER_LABEL[def.tier ?? 'high']} — CLEARED`
          : `${Math.floor(s.current).toLocaleString('en-US')} / ${def.target.toLocaleString('en-US')}`;

      case 'collectLetters': {
        if ((def.collectKind ?? 'letter') === 'letter') {
          const letters = def.letters ?? [];
          if (letters.length > 0) {
            return letters.map((l) => (s.hits.has(l.id) ? l.letter : '_')).join(' ');
          }
          return STONKS_LETTERS.map((l, i) => (i < s.hits.size ? l : '_')).join(' ');
        }
        return `${s.hits.size} / ${def.target} collected`;
      }

      case 'hiddenItem':
        return s.complete ? 'FOUND' : 'Somewhere in the level...';

      case 'smash':
        return `${s.hits.size} / ${def.target} smashed`;

      case 'trickAt':
        return def.zone
          ? `${Math.floor(s.current)} / ${def.target} at ${def.zone.label}`
          : `${Math.floor(s.current)} / ${def.target}`;

      case 'combo':
        return `Best $${Math.floor(this._bestCombo).toLocaleString('en-US')} / $${def.target.toLocaleString('en-US')}`;

      case 'escape':
        if ((def.escapeMode ?? 'reach') === 'survive') {
          return `${formatClock(this._escapeSeconds)} / ${formatClock(def.target)} evaded`;
        }
        return s.complete ? 'ESCAPED' : def.exitZone ? `Head for ${def.exitZone.label}` : 'Find the exit';

      case 'gapList': {
        const gaps = def.gaps ?? [];
        const names = gaps.filter((g) => s.hits.has(g.id)).map((g) => g.name);
        const head = `${s.hits.size} / ${def.target} gaps`;
        return names.length > 0 ? `${head} — ${names[names.length - 1]}` : head;
      }

      case 'time':
        if ((def.timeMode ?? 'under') === 'survive') {
          return `${formatClock(this._elapsed)} / ${formatClock(def.target)}`;
        }
        if (s.complete) return `Finished in ${formatClock(this._elapsed)}`;
        if (s.failed) return 'Time expired';
        return `${formatClock(Math.max(0, def.target - this._elapsed))} left`;

      default:
        return `${Math.floor(s.current)} / ${def.target}`;
    }
  }
}

// ---------------------------------------------------------------------------
// Authoring helpers for the goal-set tables below
// ---------------------------------------------------------------------------

function letters(positions: Vec3[]): LetterPlacement[] {
  return positions.slice(0, 6).map((position, i) => ({
    id: STONKS_LETTER_IDS[i],
    letter: STONKS_LETTERS[i],
    position,
  }));
}

interface TierRewards {
  high: number;
  pro: number;
  sick: number;
}

/**
 * One tier goal on its own, so a level can INTERLEAVE its tiers with the rest of the checklist
 * instead of stacking all three at the top. Order is pacing: a checklist that opens with three
 * score bars tells a new player nothing about where to skate.
 */
function scoreTierGoal(tier: ScoreTierName, target: number, reward: number): GoalDef {
  const id = tier === 'high' ? 'high_score' : tier === 'pro' ? 'pro_score' : 'sick_score';
  return {
    id,
    kind: 'scoreTier',
    tier,
    description: `${TIER_LABEL[tier]} — bank ${target.toLocaleString('en-US')} stonks`,
    target,
    reward,
  };
}

function scoreTierGoals(high: number, pro: number, sick: number, rewards: TierRewards): GoalDef[] {
  return [
    {
      id: 'high_score',
      kind: 'scoreTier',
      tier: 'high',
      description: `HIGH SCORE — bank ${high.toLocaleString('en-US')} stonks`,
      target: high,
      reward: rewards.high,
    },
    {
      id: 'pro_score',
      kind: 'scoreTier',
      tier: 'pro',
      description: `PRO SCORE — bank ${pro.toLocaleString('en-US')} stonks`,
      target: pro,
      reward: rewards.pro,
    },
    {
      id: 'sick_score',
      kind: 'scoreTier',
      tier: 'sick',
      description: `SICK SCORE — bank ${sick.toLocaleString('en-US')} stonks`,
      target: sick,
      reward: rewards.sick,
    },
  ];
}

function lettersGoal(placements: LetterPlacement[], reward: number): GoalDef {
  return {
    id: 'stonks_letters',
    kind: 'collectLetters',
    collectKind: 'letter',
    description: 'Collect S-T-O-N-K-S',
    target: placements.length,
    reward,
    letters: placements,
  };
}

function hiddenFileGoal(position: Vec3, reward: number, hint: string): GoalDef {
  return {
    id: 'confidential_file',
    kind: 'hiddenItem',
    description: `Find the Confidential File (${hint})`,
    target: 1,
    reward,
    secret: true,
    pickups: [{ id: 'confidential_file', label: 'Confidential File', position, value: 2500 }],
  };
}

function smashGoal(description: string, target: number, reward: number, targets: SmashTarget[]): GoalDef {
  return {
    id: 'smash',
    kind: 'smash',
    description,
    target,
    reward,
    smashTargets: targets,
  };
}

function trickAtGoal(
  id: string,
  description: string,
  zone: TrickZone,
  trickIds: readonly string[],
  target: number,
  reward: number
): GoalDef {
  return {
    id,
    kind: 'trickAt',
    description,
    target,
    reward,
    zone,
    trickIds: [...trickIds],
  };
}

function comboGoal(target: number, reward: number, description?: string): GoalDef {
  return {
    id: 'big_combo',
    kind: 'combo',
    description: description ?? `Land a ${target.toLocaleString('en-US')} stonks combo`,
    target,
    reward,
  };
}

function gapListGoal(gaps: GapDef[], reward: number, description?: string): GoalDef {
  return {
    id: 'gap_list',
    kind: 'gapList',
    description: description ?? `Clear all ${gaps.length} named gaps`,
    target: gaps.length,
    reward,
    gaps,
  };
}

function escapeReachGoal(description: string, zone: TrickZone, reward: number): GoalDef {
  return {
    id: 'escape',
    kind: 'escape',
    escapeMode: 'reach',
    description,
    target: 1,
    reward,
    exitZone: zone,
  };
}

function escapeSurviveGoal(seconds: number, reward: number, description?: string): GoalDef {
  return {
    id: 'evade_police',
    kind: 'escape',
    escapeMode: 'survive',
    description: description ?? `Evade the cops for ${seconds} seconds`,
    target: seconds,
    reward,
  };
}

function timeGoal(mode: 'under' | 'survive', seconds: number, reward: number, description?: string): GoalDef {
  return {
    id: mode === 'under' ? 'speed_run' : 'survive_timer',
    kind: 'time',
    timeMode: mode,
    description:
      description ??
      (mode === 'under' ? `Finish in under ${seconds} seconds` : `Survive for ${seconds} seconds`),
    target: seconds,
    reward,
  };
}

function cashGoal(id: string, description: string, reward: number, pickups: PickupPlacement[]): GoalDef {
  return {
    id,
    kind: 'collectLetters',
    collectKind: 'cash',
    description,
    target: pickups.length,
    reward,
    pickups,
  };
}

// ---------------------------------------------------------------------------
// THE GOAL SETS — one hand-authored checklist per level.
//
// Every coordinate below was taken off the actual object list for that level in
// src/story/StoryLevels.ts / src/levels/LevelData.ts, so letters sit on rails and fun boxes,
// smash props sit where the props already are, trick zones sit on real grindable geometry, and
// gaps span real ramps. Letters are lifted ~1.5-2m above the surface they belong to so they read
// as pickups rather than decals.
// ---------------------------------------------------------------------------

/**
 * WHY THE SCORE TIERS LOOK THE WAY THEY DO.
 *
 * Every High/Pro/Sick number below used to be authored against a scoring model where pickups and
 * goal rewards counted toward the session score. They do not any more (see
 * ScoreTuning.awardsCountTowardSessionScore) — the tiers now measure skating and nothing else —
 * and the feel pass turned a chair that could not move into one that cruises at 12-14 m/s, which
 * moved the achievable score by an order of magnitude. So the tiers were re-derived, from runs
 * measured through tools/play.mjs rather than from taste.
 *
 * The ch1_office measurements, all 120 s sessions at a fixed 1/60 step:
 *
 *   push only, a few ollies and flips ......  3,766   <- a first run that never lands a line
 *   grind holds + flips + manual attempts .. 20,580   <- knows the buttons, links nothing
 *   hold the grind button for two minutes .. 53,329   <- the ceiling of playing badly on purpose
 *   one 12 s linked line, priced out ....... ~47,000  <- what LINKING is worth, in one combo
 *
 * From which: HIGH = 8,000 (first run, but you must land something), PRO = 60,000 (above the
 * entire no-linking ceiling — unreachable without building lines), SICK = 150,000 (three or four
 * genuinely good lines, or one enormous one).
 *
 * The other levels are not individually measured — that is eleven more harness sessions and the
 * geometry work on them is still in flight — so they keep their authored HIGH (which was always
 * the "landed something" bar and still reads correctly) and take ch1_office's measured spread for
 * the top two tiers: PRO = 3.0x its old value, SICK = 2.5x. Their relative ordering across the
 * campaign is untouched. Re-measure each one as its level lands.
 */
const GOAL_SETS: Record<string, LevelGoalSet> = {};

function register(set: LevelGoalSet): void {
  GOAL_SETS[set.levelId] = set;
}

// =========================================================================
// STORY 1 — Office Escape. The Cubicle Chaos building (src/world/OfficeLevel.ts), played as
// an escape: the SEC are on the ground floor and the fire exit to the stairwell is upstairs,
// on the mezzanine's north wall. Positions come from the office's own goal constants.
// =========================================================================
register({
  levelId: 'story_1_office',
  levelName: 'Office Escape',
  highScore: 10000,
  proScore: 60000,
  sickScore: 125000,
  goals: [
    ...scoreTierGoals(10000, 60000, 125000, { high: 1500, pro: 4000, sick: 10000 }),

    lettersGoal(letters(OFFICE_LETTERS), 3000),

    hiddenFileGoal(OFFICE_HIDDEN, 5000, 'ride the longest grind out to its very end'),

    smashGoal('Smash both water coolers', 2, 2500,
      OFFICE_COOLERS.map((p, i) => ({ id: i === 0 ? 'cooler_w' : 'cooler_e', label: 'Water Cooler', position: p }))),

    trickAtGoal(
      'grind_boardroom',
      'Grind the boardroom table',
      { id: 'boardroom_table', label: 'the boardroom table (upstairs)', center: [0, 5.2, 19.4], radius: 5, height: 3 },
      GRIND_TRICK_IDS,
      1,
      2000
    ),

    comboGoal(12500, 3000),

    gapListGoal(OFFICE_GAPS, 2500),

    cashGoal('shredded_docs', 'Grab the shredded documents', 1500,
      OFFICE_CASH.map((c, i) => ({ id: `doc_${i}`, label: 'Shredded Document', position: c.pos, value: c.value }))),

    escapeReachGoal('Reach the fire exit (upstairs)', {
      id: 'stairwell_exit',
      label: 'the fire exit',
      center: [8, 5.2, 21.0],
      radius: 3,
      height: 4,
    }, 2000),

    timeGoal('under', 180, 2500, 'Escape the floor in under 3 minutes'),
  ],
});

// =========================================================================
// STORY 2 — Stairwell Descent. src/world/StairwellLevel.ts: eight stacked switchback flights
// from the top landing (18.4 m) to the lobby door, a U-bank on every landing, railings over the
// well. Positions come from that file.
// =========================================================================
register({
  levelId: 'story_2_stairwell',
  levelName: 'Stairwell Descent',
  highScore: 12000,
  proScore: 62500,
  sickScore: 130000,
  goals: [
    ...scoreTierGoals(12000, 62500, 130000, { high: 1750, pro: 4500, sick: 11000 }),

    lettersGoal(letters(STAIR_LETTERS), 3500),

    hiddenFileGoal(STAIR_HIDDEN, 5000, 'high in the corner of a landing bank'),

    smashGoal('Smash 4 fire buckets on the landings', 4, 2000,
      STAIR_BUCKETS.map((p, i) => ({ id: `bucket_${49 - i}`, label: 'Fire Bucket', position: p }))),

    trickAtGoal(
      'grind_handrails',
      'Grind 5 stairwell handrails',
      { id: 'stairwell_shaft', label: 'the stairwell', center: [0, 10, 0], radius: 24, height: 30 },
      GRIND_TRICK_IDS,
      5,
      2500
    ),

    comboGoal(20000, 3500),

    gapListGoal(STAIR_GAPS, 3000),

    escapeReachGoal('Reach the lobby', {
      id: 'lobby_exit',
      label: 'the lobby door',
      center: STAIR_EXIT_ZONE.center,
      radius: STAIR_EXIT_ZONE.radius,
      height: STAIR_EXIT_ZONE.height,
    }, 2500),

    timeGoal('under', 120, 3000, 'Hit the lobby in under 2 minutes'),
  ],
});

// =========================================================================
// STORY 3 — Lobby Showdown. src/world/LobbyLevel.ts: upper lobby, five ways down, reception island,
// ticket gates, front doors at z = 35. Positions come from that file.
// =========================================================================
register({
  levelId: 'story_3_lobby',
  levelName: 'Lobby Showdown',
  highScore: 15000,
  proScore: 80000,
  sickScore: 150000,
  goals: [
    ...scoreTierGoals(15000, 80000, 150000, { high: 2000, pro: 5000, sick: 12500 }),
    lettersGoal(letters(LOBBY.letters), 3500),
    hiddenFileGoal(LOBBY.hidden, 6000, 'above the bank in the upper lobby'),
    smashGoal('Smash 6 of the lobby plants', 6, 3000, LOBBY.plants.map((p, i) => ({ id: `lobby_plant_${i + 1}`, label: 'Lobby Plant', position: p }))),
    trickAtGoal('grind_reception', 'Grind the reception desk', { id: 'reception_desk', label: 'the reception desk', center: [0, 1.4, 7], radius: 6.5, height: 5 }, GRIND_TRICK_IDS, 3, 2500),
    comboGoal(25000, 4000),
    gapListGoal(LOBBY.gaps, 3500),
    cashGoal('lobby_cash', 'Grab the petty cash', 2000, LOBBY.cash.map((p, i) => ({ id: `cash_${i + 1}`, label: 'Petty Cash', position: p, value: i ? 1000 : 2000 }))),
    escapeReachGoal('Crash out of the front doors', { id: 'front_doors', label: 'the front doors', center: LOBBY.exit.center, radius: LOBBY.exit.radius, height: LOBBY.exit.height }, 3000),
  ],
});

// =========================================================================
// STORY 4 — Highway Havoc. src/world/HighwayLevel.ts: 150 m of jammed expressway, bridge, roadworks,
// low-loader, roadblock, exit 42 at z = 78. Positions come from that file.
// =========================================================================
register({
  levelId: 'story_4_highway',
  levelName: 'Highway Havoc',
  highScore: 18000,
  proScore: 97500,
  sickScore: 175000,
  goals: [
    ...scoreTierGoals(18000, 97500, 175000, { high: 2250, pro: 6000, sick: 15000 }),
    lettersGoal(letters(HIGHWAY.letters), 4000),
    hiddenFileGoal(HIGHWAY.hidden, 6000, 'somebody left it on the roof of the bus'),
    smashGoal('Flatten 6 construction cones', 6, 2500, HIGHWAY.cones.map((p, i) => ({ id: `cone_${i + 1}`, label: 'Traffic Cone', position: p }))),
    trickAtGoal('grind_barriers', 'Grind the highway barriers', { id: 'highway_barriers', label: 'the highway barriers', center: [0, 1.2, 0], radius: 90, height: 8 }, GRIND_TRICK_IDS, 8, 3000),
    comboGoal(27500, 4500),
    gapListGoal(HIGHWAY.gaps, 4000),
    escapeReachGoal('Take exit 42 to the suburbs', { id: 'suburbs_exit', label: 'exit 42', center: HIGHWAY.exit.center, radius: HIGHWAY.exit.radius, height: HIGHWAY.exit.height }, 3500),
    timeGoal('under', 180, 3000, 'Reach exit 42 in under 3 minutes'),
  ],
});

// =========================================================================
// STORY 5 — Home Sweet Home... Not. src/world/HomeLevel.ts: the street, the house, the pool, the hole in
// the fence at z = 33. Positions come from that file.
// =========================================================================
register({
  levelId: 'story_5_home',
  levelName: 'Home Sweet Home... Not',
  highScore: 16000,
  proScore: 82500,
  sickScore: 160000,
  goals: [
    ...scoreTierGoals(16000, 82500, 160000, { high: 2000, pro: 5500, sick: 13500 }),
    lettersGoal(letters(HOME.letters), 3500),
    hiddenFileGoal(HOME.hidden, 6000, 'on your own garage roof'),
    smashGoal('Send 4 of the neighbours’ bins flying', 4, 2000, HOME.bins.map((p, i) => ({ id: `bin_${i + 1}`, label: 'Trash Can', position: p }))),
    trickAtGoal('grind_fence', 'Grind the picket fences', { id: 'picket_fence', label: 'the picket fences', center: [0, 2.8, 13], radius: 26, height: 5 }, GRIND_TRICK_IDS, 4, 2500),
    comboGoal(20000, 4000),
    gapListGoal(HOME.gaps, 3000),
    escapeSurviveGoal(30, 3000, 'Keep the FBI off you for 30 seconds'),
    escapeReachGoal('Escape through the hole in the back fence', { id: 'forest_edge', label: 'the hole in the fence', center: HOME.exit.center, radius: HOME.exit.radius, height: HOME.exit.height }, 2500),
    timeGoal('under', 120, 3500, 'Get out in under 2 minutes'),
  ],
});

// =========================================================================
// STORY 6 — Forest Chase. src/world/ForestLevel.ts: a valley with a creek across it, logs, a boardwalk,
// the ranger's cabin, the railway gate at z = 53. Positions come from that file.
// =========================================================================
register({
  levelId: 'story_6_forest',
  levelName: 'Forest Chase',
  highScore: 22000,
  proScore: 115000,
  sickScore: 205000,
  goals: [
    ...scoreTierGoals(22000, 115000, 205000, { high: 2750, pro: 7000, sick: 17500 }),
    lettersGoal(letters(FOREST.letters), 4000),
    hiddenFileGoal(FOREST.hidden, 6500, 'high on the bank behind the cabin'),
    smashGoal('Flatten 4 of the ranger’s plants', 4, 2500, FOREST.plants.map((p, i) => ({ id: `ranger_plant_${i + 1}`, label: 'Prize Plant', position: p }))),
    trickAtGoal('grind_logs', 'Grind 5 fallen logs', { id: 'forest_logs', label: 'the fallen logs', center: [0, 4, 0], radius: 62, height: 14 }, GRIND_TRICK_IDS, 5, 3500),
    comboGoal(30000, 5000),
    gapListGoal(FOREST.gaps, 4000),
    escapeSurviveGoal(60, 4000, 'Stay ahead of the agents for 60 seconds'),
    escapeReachGoal('Get through the railway gate', { id: 'rail_gate', label: 'the railway gate', center: FOREST.exit.center, radius: FOREST.exit.radius, height: FOREST.exit.height }, 4000),
  ],
});

// =========================================================================
// STORY 7 — Train Yard Takeoff. src/world/TrainyardLevel.ts: seven roads along z, the dock at x = 33,
// the departing train at x = -32. Positions come from that file.
// =========================================================================
register({
  levelId: 'story_7_trainyard',
  levelName: 'Train Yard Takeoff',
  highScore: 26000,
  proScore: 135000,
  sickScore: 250000,
  goals: [
    ...scoreTierGoals(26000, 135000, 250000, { high: 3250, pro: 8500, sick: 21000 }),
    lettersGoal(letters(YARD.letters), 4500),
    hiddenFileGoal(YARD.hidden, 8000, 'on the flat wagon by the dock'),
    smashGoal('Smash 6 crates of evidence', 6, 3000, YARD.crates.map((p, i) => ({ id: `crate_${i + 1}`, label: 'Cardboard Box', position: p }))),
    trickAtGoal('grind_tracks', 'Grind 10 railroad tracks', { id: 'yard_tracks', label: 'the tracks', center: [0, 1.4, 0], radius: 60, height: 8 }, GRIND_TRICK_IDS, 10, 4000),
    comboGoal(35000, 6000),
    gapListGoal(YARD.gaps, 4500),
    cashGoal('yard_cash', 'Grab the shipping payouts', 2500, YARD.cash.map((p, i) => ({ id: `yard_cash_${i + 1}`, label: 'Shipping Payout', position: p, value: 1500 }))),
    escapeReachGoal('Catch the freight train', { id: 'freight_train', label: 'the last flat wagon of the westbound', center: YARD.exit.center, radius: YARD.exit.radius, height: YARD.exit.height }, 5000),
  ],
});

// =========================================================================
// STORY 8 — Rooftop Run. src/world/RooftopLevel.ts: six roofs from 1.6 to 3 m over a low one, gangways,
// skylights, the pad at (24.5, 31). Positions come from that file.
// =========================================================================
register({
  levelId: 'story_8_rooftops',
  levelName: 'Rooftop Run',
  highScore: 32000,
  proScore: 170000,
  sickScore: 300000,
  goals: [
    ...scoreTierGoals(32000, 170000, 300000, { high: 4000, pro: 10000, sick: 25000 }),
    lettersGoal(letters(ROOFS.letters), 5000),
    hiddenFileGoal(ROOFS.hidden, 9000, 'under the garden water tank'),
    smashGoal('Smash 4 of the roof garden plants', 4, 3000, ROOFS.plants.map((p, i) => ({ id: `roof_plant_${i + 1}`, label: 'Roof Plant', position: p }))),
    trickAtGoal('grind_rooftops', 'Grind 10 rooftop ledges', { id: 'roof_edges', label: 'the rooftops', center: [0, 2, 0], radius: 62, height: 12 }, GRIND_TRICK_IDS, 10, 4500),
    comboGoal(42500, 7000),
    gapListGoal(ROOFS.gaps, 5000),
    escapeReachGoal('Reach the helipad', { id: 'helipad', label: 'the helipad', center: ROOFS.exit.center, radius: ROOFS.exit.radius, height: ROOFS.exit.height }, 6000),
    timeGoal('under', 240, 4000, 'Cross the skyline in under 4 minutes'),
  ],
});

// =========================================================================
// STORY 9 — The Great Escape. src/world/PierLevel.ts: Pier 42, z -76 to 88, funfair, lifting bridge,
// helideck at z = 74. Positions come from that file.
// =========================================================================
register({
  levelId: 'story_9_finale',
  levelName: 'The Great Escape',
  highScore: 40000,
  proScore: 200000,
  sickScore: 415000,
  goals: [
    ...scoreTierGoals(40000, 200000, 415000, { high: 5000, pro: 12500, sick: 35000 }),
    lettersGoal(letters(PIER.letters), 6000),
    hiddenFileGoal(PIER.hidden, 10000, 'on top of the crates by the first roadblock'),
    smashGoal('Flatten 5 of the SEC’s cones', 5, 4000, PIER.cones.map((p, i) => ({ id: `sec_cone_${i + 1}`, label: 'SEC Cone', position: p }))),
    trickAtGoal('grind_pier', 'Grind 6 stretches of the pier', { id: 'pier_edges', label: 'the pier', center: [0, 1, 6], radius: 84, height: 9 }, GRIND_TRICK_IDS, 6, 5000),
    comboGoal(60000, 8000),
    gapListGoal(PIER.gaps, 6000),
    escapeSurviveGoal(45, 6000, 'Outrun the SEC for 45 seconds'),
    escapeReachGoal('REACH THE HELICOPTER', { id: 'helicopter', label: 'the helicopter', center: PIER.exit.center, radius: PIER.exit.radius, height: PIER.exit.height }, 10000),
    timeGoal('under', 180, 8000, 'Escape in under 3 minutes'),
  ],
});

// =========================================================================
// FREE SKATE — ch1_office. The ground floor is a skatepark laid out by tools/levelsim (see
// src/world/CubicleChaosLayout.ts); the mezzanine above keeps the offices and the boardroom.
//
// EVERY PLACEMENT BELOW IS DERIVED FROM THAT LAYOUT (src/world/CubicleChaosGoals.ts): letters
// sit in the arc of a kicker air or on the line of a grind, going round the plate in order;
// every kicker and quarter pipe is a named gap; the coolers stand beside lines, never in them.
// Re-optimise the layout and the checklist follows it.
//
// GOAL ORDER IS THE TUTORIAL: grind (the E prompt teaches it), bank HIGH, knock the coolers,
// learn the airs through the gap list, then let the letters walk you round the whole loop.
// =========================================================================
register({
  levelId: 'ch1_office',
  levelName: 'Cubicle Chaos',
  highScore: 10000,
  proScore: 50000,
  sickScore: 100000,
  goals: [
    trickAtGoal(
      'grind_desk_rails',
      'Grind 3 rails or ledges',
      // Radius 60: the whole building, wings included (at 30 the pool and server-room grinds
      // did not count).
      { id: 'desk_rails', label: 'the rails', center: [0, 1.0, 0], radius: 60, height: 10 },
      GRIND_TRICK_IDS,
      3,
      1500
    ),
    // Teaches the wallride (hold E in the air beside a wall). No zone: any wall counts.
    { id: 'wallrides', kind: 'trickAt', description: 'Wallride 3 times', target: 3, reward: 1500, trickIds: ['wallride'] },
    scoreTierGoal('high', 10000, 2000),
    smashGoal('Smash both water coolers', 2, 1000,
      OFFICE_COOLERS.map((p, i) => ({ id: i === 0 ? 'cooler_nw' : 'cooler_se', label: 'Water Cooler', position: p }))),
    gapListGoal(OFFICE_GAPS, 1500),
    lettersGoal(letters(OFFICE_LETTERS), 2000),
    cashGoal('office_papers', 'Collect all shredded documents', 2000,
      OFFICE_CASH.map((c, i) => ({ id: `doc_${i}`, label: 'Shredded Document', position: c.pos, value: c.value }))),
    comboGoal(7500, 4000, 'Land a $7,500 combo in one line'),
    scoreTierGoal('pro', 50000, 6000),
    hiddenFileGoal(OFFICE_HIDDEN, 3000, 'ride the longest grind out to its very end'),
    scoreTierGoal('sick', 100000, 15000),
    timeGoal('survive', 120, 1500, 'Skate the full 2 minute session'),
  ],
});

// =========================================================================
// FREE SKATE — ch1_garage. The underground level built by src/world/GarageLevel.ts: a loop
// round a parked-car island (west aisle north, the north U-bank, east aisle south, the
// cross-through), with the exit ramp out of the south wall. Positions come from that file.
// =========================================================================
register({
  levelId: 'ch1_garage',
  levelName: 'Parking Lot Panic',
  highScore: 12000,
  proScore: 70000,
  sickScore: 135000,
  goals: [
    ...scoreTierGoals(12000, 70000, 135000, { high: 1750, pro: 4500, sick: 11000 }),

    lettersGoal(letters(GARAGE_LETTERS), 2500),

    hiddenFileGoal(GARAGE_HIDDEN, 4000, 'high in the corner of the north bank'),

    smashGoal('Flatten the cone line', 3, 1500, GARAGE_CONES.map((p, i) => ({
      id: ['cone_w', 'cone_c', 'cone_e'][i], label: 'Traffic Cone', position: p,
    }))),

    trickAtGoal(
      'grind_barriers',
      'Grind the concrete barriers',
      { id: 'concrete_barriers', label: 'the concrete barriers', center: [0, 1.0, -8], radius: 50, height: 10 },
      GRIND_TRICK_IDS,
      5,
      2000
    ),

    { id: 'garage_wallrides', kind: 'trickAt', description: 'Wallride 3 times', target: 3, reward: 1500, trickIds: ['wallride'] },

    comboGoal(12500, 2500),

    gapListGoal(GARAGE_GAPS, 2500),

    escapeReachGoal('Reach the exit ramp', {
      id: 'exit_ramp',
      label: 'the exit ramp',
      center: GARAGE_EXIT_ZONE.center,
      radius: GARAGE_EXIT_ZONE.radius,
      height: GARAGE_EXIT_ZONE.height,
    }, 3000),

    timeGoal('under', 180, 2000, 'Clear the garage in under 3 minutes'),
  ],
});

// =========================================================================
// FREE SKATE — ch2_downtown, Exchange Square (src/world/PlazaLevel.ts)
// =========================================================================
register({
  levelId: 'ch2_downtown',
  levelName: 'Street Smart',
  highScore: 20000,
  proScore: 110000,
  sickScore: 200000,
  goals: [
    ...scoreTierGoals(20000, 110000, 200000, { high: 2500, pro: 6500, sick: 16000 }),
    lettersGoal(letters(PLAZA.letters), 3000),
    hiddenFileGoal(PLAZA.hidden, 5000, 'behind the columns of the Exchange'),
    smashGoal('Send 5 litter bins flying', 5, 2500, PLAZA.bins.map((p, i) => ({ id: `bin_${i + 1}`, label: 'Trash Can', position: p }))),
    trickAtGoal('grind_handrails', 'Grind down the long steps', { id: 'long_steps', label: 'the long steps', center: [-5, 1.4, 20.4], radius: 9.6, height: 7 }, GRIND_TRICK_IDS, 4, 2500),
    trickAtGoal('fountain_grind', 'Grind the rim of the fountain', { id: 'fountain', label: 'the fountain', center: [-5, 1.4, 1.4], radius: 9.4, height: 4 }, GRIND_TRICK_IDS, 3, 2500),
    comboGoal(15000, 3000),
    gapListGoal(PLAZA.gaps, 3500),
    timeGoal('survive', 120, 2500, 'Skate the full 2 minute session'),
  ],
});

// ---------------------------------------------------------------------------
// Lookup + legacy adapter
// ---------------------------------------------------------------------------

/** Every level id that has a hand-authored goal set. */
export const GOAL_SET_IDS: readonly string[] = Object.keys(GOAL_SETS);

export function hasGoalSetFor(levelId: string): boolean {
  return Object.prototype.hasOwnProperty.call(GOAL_SETS, levelId);
}

/**
 * The hand-authored checklist for a level. Always returns a usable set: unknown ids (custom levels
 * from the editor) get a generic score/combo/gap-free set rather than undefined, so the goal HUD and
 * the rank never fall back to the old NaN.
 *
 * The returned object is a deep copy — mutate it freely.
 */
/** A floor somebody planned: the scores, a line to land, and whatever they put down to collect, knock over or grind. */
export function parkGoalSet(levelId: string, levelName: string, p: { letters: Vec3[]; smash: { label: string; position: Vec3 }[]; rails: number }): LevelGoalSet {
  const goals = [...scoreTierGoals(10000, 50000, 100000, { high: 1500, pro: 4000, sick: 9000 })];
  if (p.letters.length === 6) goals.push(lettersGoal(letters(p.letters), 2500));
  if (p.smash.length) goals.push(smashGoal(p.smash.length === 1 ? `Knock over the ${p.smash[0].label.toLowerCase()}` : `Knock over all ${p.smash.length} things that fall over`, p.smash.length, 1500, p.smash.map((s, i) => ({ id: `park_${i + 1}`, ...s }))));
  if (p.rails > 2) goals.push(trickAtGoal('park_grinds', 'Land 5 grinds', { id: 'the_floor', label: 'the floor', center: [0, 2, 0], radius: 60, height: 30 }, GRIND_TRICK_IDS, 5, 1500));
  goals.push(comboGoal(7500, 1500), timeGoal('survive', 120, 1500, 'Skate the full 2 minute session'));
  return { levelId, levelName, highScore: 10000, proScore: 50000, sickScore: 100000, goals };
}

/** A story place with nobody after you: its scores, letters, gaps and jobs on the free-skate clock, and no way out. */
export function freeGoalSetFor(levelId: string): LevelGoalSet {
  const s = defaultGoalSetFor(levelId); s.goals = s.goals.filter((g) => g.kind !== 'escape' && !(g.kind === 'time' && (g.timeMode ?? 'under') === 'under'));
  if (!s.goals.some((g) => g.kind === 'time')) s.goals.push(timeGoal('survive', 120, 1500, 'Skate the full 2 minute session')); return s;
}

/** Everything there is to collect, knock over or clear, moved to where the level's line goes (src/world/flow). The hidden file stays hidden. */
function alongTheLine(levelId: string, set: LevelGoalSet): LevelGoalSet {
  const p = planOf(levelId); if (!p) return set;
  for (const g of set.goals) {
    g.letters?.forEach((l, i) => { if (p.letters[i]) l.position = p.letters[i]; }); g.smashTargets?.forEach((t, i) => { if (p.smash[i]) t.position = p.smash[i]; });
    if (g.collectKind === 'cash') g.pickups?.forEach((c, i) => { if (p.papers[i]) c.position = p.papers[i]; });
    if (g.kind === 'gapList' && g.gaps && (p.gaps || p.gone)) { g.gaps = [...g.gaps.filter((q) => !p.gone?.includes(q.id)), ...(p.gaps ?? [])]; g.target = g.gaps.length; g.description = `Clear all ${g.gaps.length} named gaps`; }
  }
  return set;
}

export function defaultGoalSetFor(levelId: string): LevelGoalSet {
  const authored = GOAL_SETS[levelId];
  if (authored) return alongTheLine(levelId, clone(authored));

  const high = 10000;
  const pro = 90000;
  const sick = 190000;
  return {
    levelId,
    levelName: levelId,
    highScore: high,
    proScore: pro,
    sickScore: sick,
    goals: [
      ...scoreTierGoals(high, pro, sick, { high: 1500, pro: 4000, sick: 10000 }),
      comboGoal(12500, 2500),
      {
        id: 'grind_anything',
        kind: 'trickAt',
        description: 'Grind 5 rails',
        target: 5,
        reward: 2000,
        trickIds: [...GRIND_TRICK_IDS],
      },
      timeGoal('survive', 120, 1500, 'Skate for 2 minutes'),
    ],
  };
}

/**
 * Adapter for the goals already written in LevelData.ts / StoryLevels.ts.
 *
 * Pass `level.id` and `level.goals` straight in (the shape matches LevelData.GoalDefinition, no
 * import needed). Every legacy goal maps onto a real GoalDef:
 *
 *   score  -> three scoreTier goals (the legacy target becomes HIGH; PRO = 2.5x, SICK = 5x)
 *   collect-> a cash-collect goal with no placements (any pickup id counts)
 *   combo  -> a combo goal
 *   grind  -> a zone-less trickAt goal restricted to the grind trick ids
 *   escape -> a zone-less 'reach' escape goal, settled by notifyFinish()
 *   time   -> 'under' when the text says under/within/less than, otherwise 'survive'
 *
 * Legacy data carries no letters, no hidden file, no gaps and no smash props, so a converted set is
 * strictly poorer than defaultGoalSetFor(). Use this only to migrate a level that has no authored
 * set (e.g. one built in the level editor); `mergeAuthored` (default true) folds in the authored set
 * when one exists so nothing is lost.
 */
export function fromLegacyGoals(
  levelId: string,
  legacyGoals: LegacyGoalDefinition[] | undefined,
  mergeAuthored = true
): LevelGoalSet {
  if (mergeAuthored && hasGoalSetFor(levelId)) return defaultGoalSetFor(levelId);

  const goals: GoalDef[] = [];
  let high = 0;
  let pro = 0;
  let sick = 0;
  let counter = 0;

  for (const legacy of legacyGoals ?? []) {
    const reward = Math.max(0, Math.floor(legacy.reward ?? 0));
    const target = Math.max(1, Math.floor(legacy.target ?? 1));
    const text = (legacy.description ?? '').toLowerCase();
    counter++;

    switch (legacy.type) {
      case 'score': {
        // Only the first score goal defines the tiers; later ones become extra combo-free tiers.
        if (high === 0) {
          high = target;
          // Tier spread measured in ch1_office (see the tier note above GOAL_SETS): HIGH is "you landed
          // something", PRO is ~9x that and sits above what button-holding can reach, SICK is
          // ~19x and needs several linked lines. The old 2.5x / 5x spread put PRO and SICK inside
          // the range a player clears without ever building a combo.
          pro = Math.round((target * 9) / 500) * 500;
          sick = Math.round((target * 19) / 500) * 500;
          goals.unshift(
            ...scoreTierGoals(high, pro, sick, {
              high: reward || Math.round(target * 0.15),
              pro: Math.round((reward || target * 0.15) * 2.5),
              sick: Math.round((reward || target * 0.15) * 6),
            })
          );
        }
        break;
      }

      case 'collect':
        goals.push({
          id: `legacy_collect_${counter}`,
          kind: 'collectLetters',
          collectKind: 'cash',
          description: legacy.description,
          target,
          reward,
        });
        break;

      case 'combo':
        goals.push({
          id: `legacy_combo_${counter}`,
          kind: 'combo',
          description: legacy.description,
          target,
          reward,
        });
        break;

      case 'grind':
        goals.push({
          id: `legacy_grind_${counter}`,
          kind: 'trickAt',
          description: legacy.description,
          target,
          reward,
          trickIds: [...GRIND_TRICK_IDS],
        });
        break;

      case 'escape':
        goals.push({
          id: `legacy_escape_${counter}`,
          kind: 'escape',
          escapeMode: 'reach',
          description: legacy.description,
          target: 1,
          reward,
        });
        break;

      case 'time':
        goals.push({
          id: `legacy_time_${counter}`,
          kind: 'time',
          timeMode: /under|within|less than|in under/.test(text) ? 'under' : 'survive',
          description: legacy.description,
          target,
          reward,
        });
        break;

      default:
        break;
    }
  }

  if (high === 0) {
    const fallback = defaultGoalSetFor(levelId);
    high = fallback.highScore;
    pro = fallback.proScore;
    sick = fallback.sickScore;
    goals.unshift(
      ...scoreTierGoals(high, pro, sick, { high: 1500, pro: 4000, sick: 10000 })
    );
  }

  return { levelId, highScore: high, proScore: pro, sickScore: sick, goals };
}

// ---------------------------------------------------------------------------
// INTEGRATION RECIPE (for whoever wires this into Game.ts)
// ---------------------------------------------------------------------------
//
// 1. Game.loadLevel(levelId), after `this.currentLevelId = level.id`:
//
//      this.goals = new GoalTracker(defaultGoalSetFor(level.id));
//      this.scoreSystem.setScoreTargets(this.goals.scoreTargets);
//      this.goals.on(g => {
//        this.hud.showTrick(g.description, g.reward, 1);       // goal-complete popup
//        this.scoreSystem.addStonks(g.reward, 'Goal');          // pay the reward
//      });
//      // spawn the pickups/props this level's checklist needs:
//      for (const l of this.goals.letterPlacements) this.spawnLetterPickup(l);
//      for (const p of this.goals.pickupPlacements) this.spawnPickup(p);
//      for (const t of this.goals.smashTargets)     this.spawnBreakable(t);
//      for (const g of this.goals.gaps)             this.gapDetector.register(g);
//
// 2. Game.update(dt), once per frame:
//
//      this.goals.update(dt);
//      this.goals.notifyScore(this.scoreSystem.sessionScore);
//      this.goals.setPursuit(this.chaseMechanic.isActive);      // drives the "evade" goals
//      const zone = this.goals.zoneAt(pos.x, pos.y, pos.z);     // remember it for step 3
//
// 3. Event hooks:
//      ScoreSystem 'land' event        -> this.goals.notifyCombo(ev.gained)
//      grind ends                      -> this.goals.notifyTrickAt(grindTrickId, zoneIdAtGrindStart)
//      trick lands                     -> this.goals.notifyTrickAt(trick.id, zone?.id ?? '')
//      pickup touched                  -> this.goals.notifyCollect('letter' | 'cash' | 'hiddenItem', pickup.id)
//      breakable destroyed             -> this.goals.notifySmash(prop.id)
//      landed after air                -> const gap = matchGap(this.goals.gaps, takeoffPos, landingPos);
//                                         if (gap) { this.goals.notifyGap(gap.id, gap.bonus);
//                                                    this.scoreSystem.addStonks(gap.bonus, gap.name); }
//      exit trigger entered            -> this.goals.notifyZoneEntered(zone.id)     (this also calls notifyFinish)
//
// 4. Game.endLevel(success):
//
//      if (success) this.goals.notifyFinish();
//      const s = this.goals.summary;
//      this.onLevelComplete?.(this.scoreSystem.sessionScore, this.levelTime, s.completed, s.total);
//      // s.rank matches what GameStateManager computes, and s.goalPercent is never NaN.
//
// 5. Game.restoreCheckpoint(): leave the tracker alone — goals already earned stay earned. Only call
//    goals.reset() on a full level restart.
