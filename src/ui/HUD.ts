/**
 * HUD - Heads Up Display
 *
 * Visual language (see refs/scene-outside2.png, refs/scene-office3.png):
 *   chunky rounded panels, dark translucent backing, light outline, bold condensed type,
 *   gold + green accents.
 *
 * Layout
 *   top-left      STONKS hero counter + gain/loss ticker
 *   top-centre    COMBO readout — the most important element on screen
 *   top-right     WANTED stars, then the GOAL panel
 *   right-centre  MANUAL balance meter (VERTICAL — matches the W/S axis that corrects it)
 *   bottom-centre GRIND balance meter (HORIZONTAL — matches the A/D axis) above the minimap
 *   bottom-left   SPEED bar (+ controls hint while learning)
 *   bottom-right  BOOST bar
 *
 * Everything is sized off a single CSS unit `--u`, `clamp(11px, 1.55vh, 16px)`, so the whole
 * HUD scales with viewport height with no JS resize handler:
 *   1600x900  -> u = 13.95px
 *   1920x1080 -> u = 16.00px
 */

import { keyLabel, THPSControls, type ControlAction } from '../input/THPSControls';
import type { ComboState, ScoreEvent } from '../gameplay/ScoreSystem';
import { TIER_LABEL, type GoalProgress } from '../gameplay/GoalSystem';
import { LineReadout } from './LineReadout';
import { BalanceArcs } from './BalanceArc';

const STORAGE_KEY_HAS_PLAYED = 'tonyStonks_hasPlayed';

/** Segments in the special bar. */
const BOOST_SEGMENTS = 8;
/** WANTED is a four-star system, driven by PoliceSquad.heatLevel (0..1). */
const WANTED_STARS = 4;

// ---------------------------------------------------------------------------
// THE ATTENTION BUDGET
// ---------------------------------------------------------------------------
/**
 * There is ONE attention budget and every widget spends from it. As speed rises
 * the total amount of stuff on screen must stay flat or go DOWN — going fast in
 * a Tony Hawk game is calm, and the world carries the speed, not the UI.
 *
 * So the reference material (goal list, minimap, controls) steps back as the
 * player commits to a line, and the hero elements (STONKS, the combo readout,
 * the speed bar) stay exactly as they are. Nothing brightens with speed.
 */
/** Below this the HUD is fully lit; above CALM_FULL it is fully stepped back. */
const CALM_START = 8;    // m/s
const CALM_FULL = 11;    // m/s
/** How far the reference panels recede at full calm. */
const GOALS_MIN_OPACITY = 0;      // a ghost of a list is clutter; it comes back when you slow down
const MAP_MIN_OPACITY = 0;        // likewise: nobody reads a map at eleven metres a second
const HINT_MIN_OPACITY = 0.18;
/** Above this the transient popups go terse: points only, shorter, rate-limited. */
const BUSY_SPEED = 12;   // m/s
const BANNER_HOLD_CALM = 2000;  // ms
const BANNER_HOLD_BUSY = 1100;  // ms
const DELTA_HOLD_CALM = 1500;   // ms
const DELTA_HOLD_BUSY = 700;    // ms

/**
 * Who currently owns the one centre-stage slot under the combo card. Exactly one
 * of these can be on screen at a time, ever; the priority order is
 * banner > trick > spin, and it is enforced in renderStage().
 */
type StageOwner = 'none' | 'spin' | 'trick' | 'banner';


/** Minimap backing-store size in device pixels. */
const MAP_W = 340;
const MAP_H = 236;

/** Which balance axis the player is fighting. Mirrors BalanceSystem's BalanceMode. */
export type HUDBalanceMode = 'none' | 'manual' | 'noseManual' | 'grind' | 'lip';

/** One level object flattened to its XZ footprint, for the minimap. */
export interface MinimapFootprint {
  x: number;
  z: number;
  w: number;
  d: number;
  /** Long + thin => draw as a rail. */
  rail: boolean;
}

/** Something worth finding, drawn on the minimap where it actually is (world x/z). */
export interface MinimapMarker {
  x: number;
  z: number;
  kind: 'letter' | 'document' | 'cooler';
  /** The letter itself, for 'letter'. */
  text?: string;
}

interface GoalRow {
  root: HTMLElement;
  box: HTMLElement;
  text: HTMLElement;
  detail: HTMLElement;
  bar: HTMLElement | null;
  isTier: boolean;
}

export class HUD {
  private container: HTMLElement;
  private scoreElement!: HTMLElement;
  private scoreValue!: HTMLElement;
  private deltaElement!: HTMLElement;
  private clockElement!: HTMLElement;
  private clockTime!: HTMLElement;
  private clockTag!: HTMLElement;
  private clockText = '';
  /** Seconds spent actually skating this session, and seconds spent stopped: see goalsExpanded(). */
  private rollingFor = 0;
  private stoppedFor = 0;
  private lastGoals: GoalProgress[] = [];
  private goalTouched = new Map<string, { value: number; at: number }>();
  private goalsWereExpanded = true;
  private mapMarkers: MinimapMarker[] = [];
  private mapCops: { x: number; z: number }[] = [];

  private line!: LineReadout;
  private arcs!: BalanceArcs;
  private specialMeter!: HTMLElement;
  private specialSegments: HTMLElement[] = [];

  private controlsHint!: HTMLElement;
  private spinCounterElement!: HTMLElement;
  private goalsElement!: HTMLElement;
  private goalsCount!: HTMLElement;
  private goalsTiers!: HTMLElement;
  private goalsList!: HTMLElement;
  private goalPopup!: HTMLElement;
  private wantedElement!: HTMLElement;
  private wantedStarEls: HTMLElement[] = [];

  private mapWrap!: HTMLElement;
  private mapCanvas!: HTMLCanvasElement;
  private mapCtx!: CanvasRenderingContext2D;
  private mapStatic: HTMLCanvasElement | null = null;
  private mapTransform: { ox: number; oz: number; s: number } | null = null;
  private mapPlayer = { x: 0, z: 0, yaw: 0 };
  private mapDirty = false;

  private currentScore = 0;
  private displayedScore = 0;
  private specialAmount = 0;
  private controlsHidden = false;
  private goalRows = new Map<string, GoalRow>();
  private goalOrderSig = '';
  private goalPopupTimer: ReturnType<typeof setTimeout> | null = null;
  private deltaTimer: ReturnType<typeof setTimeout> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private wantedStars = -1;
  /** True until the first real setScore(), so the opening balance is not reported as a gain. */
  private suppressDelta = true;

  private balanceMode: HUDBalanceMode = 'none';
  private balanceVisible = false;

  // ---- attention budget ----------------------------------------------------
  /** Last speed reported by the game, m/s. */
  private speed = 0;
  /** 0 = parked and reading the HUD, 1 = committed to a line. */
  private calm = 0;
  /** Seconds he has been slow for. The panels come back when he has stopped, not at the top of every ramp. */
  private slowFor = 9;
  /** Last calm actually written to the DOM, so a settled frame writes nothing. */
  private appliedCalm = -1;
  /** Redraw budget for the minimap: it is the only canvas the HUD repaints. */
  private mapAccum = 0;
  /** Centre-stage arbitration. Exactly one tenant may be visible. */
  private stageOwner: StageOwner = 'none';
  private spinWanted = false;
  private bannerUntil = 0;
  /** A bank/bail banner already states the number; the ticker must not repeat it. */
  private skipNextDelta = false;
  /** Is a combo line open right now — the card is already naming every trick. */
  private comboOpenNow = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.createElements();
  }

  private createElements(): void {
    // Inject styles
    const style = document.createElement('style');
    style.textContent = `
      .hud-container {
        --u: clamp(11px, 1.55vh, 16px);
        --gold: #FFC01E;
        --green: #3BE38B;
        --red: #FF5A3C;
        --ink: rgba(255,255,255,0.92);
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        font-family: 'Kanit', 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif;
        font-stretch: condensed;
        color: var(--ink);
        text-shadow: 0 calc(var(--u) * 0.12) calc(var(--u) * 0.2) rgba(0,0,0,0.85);
        -webkit-font-smoothing: antialiased;
      }

      body[data-game-state]:not([data-game-state="playing"]) .hud-container { visibility: hidden; }

      /* ---- shared chunky panel ------------------------------------------ */
      .hud-panel {
        background: linear-gradient(180deg, rgba(26,29,38,0.88) 0%, rgba(9,10,14,0.93) 100%);
        border: calc(var(--u) * 0.15) solid rgba(255,255,255,0.24);
        border-radius: calc(var(--u) * 0.85);
        box-shadow:
          0 calc(var(--u) * 0.25) calc(var(--u) * 0.9) rgba(0,0,0,0.55),
          inset 0 calc(var(--u) * 0.09) 0 rgba(255,255,255,0.14);
      }

      /* ---- STONKS hero counter (top-left) -------------------------------- */
      .hud-stonks {
        position: absolute;
        top: calc(var(--u) * 1.0);
        left: calc(var(--u) * 1.1);
        display: flex;
        align-items: center;
        gap: calc(var(--u) * 0.65);
        padding: calc(var(--u) * 0.42) calc(var(--u) * 1.05) calc(var(--u) * 0.42) calc(var(--u) * 0.42);
        transition: border-color 0.2s ease-out, box-shadow 0.2s ease-out;
      }
      .hud-stonks.gain {
        border-color: rgba(59,227,139,0.85);
        box-shadow: 0 0 calc(var(--u) * 1.1) rgba(59,227,139,0.5),
                    inset 0 calc(var(--u) * 0.09) 0 rgba(255,255,255,0.14);
      }
      .hud-stonks.loss {
        border-color: rgba(255,90,60,0.9);
        box-shadow: 0 0 calc(var(--u) * 1.1) rgba(255,90,60,0.55),
                    inset 0 calc(var(--u) * 0.09) 0 rgba(255,255,255,0.14);
      }
      .hud-coin {
        width: calc(var(--u) * 2.15);
        height: calc(var(--u) * 2.15);
        flex: 0 0 auto;
        border-radius: 50%;
        background: radial-gradient(circle at 34% 28%, #FFEFAF 0%, #FFC01E 52%, #C88300 100%);
        border: calc(var(--u) * 0.13) solid rgba(120,76,0,0.9);
        box-shadow: inset 0 calc(var(--u) * -0.14) calc(var(--u) * 0.2) rgba(120,76,0,0.55);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: calc(var(--u) * 1.25);
        font-weight: 900;
        color: #6B4400;
        text-shadow: 0 1px 0 rgba(255,255,255,0.45);
      }
      .hud-stonks-text { display: flex; flex-direction: column; line-height: 1; }
      .hud-stonks-label {
        font-size: calc(var(--u) * 0.66);
        font-weight: 800;
        letter-spacing: calc(var(--u) * 0.16);
        color: var(--green);
        margin-bottom: calc(var(--u) * 0.13);
      }
      .hud-stonks-value {
        font-size: calc(var(--u) * 1.95);
        font-weight: 900;
        letter-spacing: calc(var(--u) * 0.01);
        color: #FFFFFF;
        font-variant-numeric: tabular-nums;
        transition: color 0.15s, transform 0.1s ease-out;
        transform-origin: left center;
      }
      .hud-stonks-value.gain { color: var(--green); }
      .hud-stonks-value.loss { color: var(--red); }

      /* rising / falling delta ticker */
      /* ---- session clock (under the money) -------------------------------- */
      .hud-clock {
        position: absolute;
        top: calc(var(--u) * 4.7);
        left: calc(var(--u) * 1.1);
        display: none;
        align-items: baseline;
        gap: calc(var(--u) * 0.5);
        padding: calc(var(--u) * 0.1) calc(var(--u) * 0.75) calc(var(--u) * 0.16);
        font-variant-numeric: tabular-nums;
      }
      .hud-clock.active { display: flex; }
      .hud-clock-time { font-size: calc(var(--u) * 1.5); font-weight: 900; line-height: 1.15; }
      .hud-clock-tag {
        font-size: calc(var(--u) * 0.66); font-weight: 800; letter-spacing: calc(var(--u) * 0.12);
        color: rgba(255,255,255,0.6);
      }
      .hud-clock.low .hud-clock-time { color: var(--gold); }
      .hud-clock.over { border-color: var(--red); }
      .hud-clock.over .hud-clock-time, .hud-clock.over .hud-clock-tag { color: var(--red); }

      .hud-delta {
        position: absolute;
        top: calc(var(--u) * 7.6);
        left: calc(var(--u) * 1.6);
        font-size: calc(var(--u) * 1.1);
        font-weight: 900;
        letter-spacing: calc(var(--u) * 0.04);
        font-variant-numeric: tabular-nums;
        opacity: 0;
        transform: translateY(0);
        transition: opacity 0.35s ease-out, transform 0.35s ease-out;
        white-space: nowrap;
      }
      .hud-delta.up { color: var(--green); text-shadow: 0 0 calc(var(--u) * 0.6) rgba(59,227,139,0.6), 0 2px 3px rgba(0,0,0,0.9); }
      .hud-delta.down { color: var(--red); text-shadow: 0 0 calc(var(--u) * 0.6) rgba(255,90,60,0.6), 0 2px 3px rgba(0,0,0,0.9); }
      .hud-delta.show { opacity: 1; }
      .hud-delta.show.up { transform: translateY(calc(var(--u) * -0.5)); }
      .hud-delta.show.down { transform: translateY(calc(var(--u) * 0.5)); }

      /* ---- WANTED (top-right) ------------------------------------------- */
      .hud-wanted {
        position: absolute;
        top: calc(var(--u) * 1.0);
        right: calc(var(--u) * 1.1);
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: calc(var(--u) * 0.28);
        opacity: 0;
        transition: opacity 0.25s ease-out;
      }
      .hud-wanted.active { opacity: 1; }
      .hud-wanted-stars {
        display: flex;
        gap: calc(var(--u) * 0.2);
        padding: calc(var(--u) * 0.24) calc(var(--u) * 0.55);
      }
      .hud-star {
        font-size: calc(var(--u) * 1.5);
        line-height: 1;
        color: #444B57;
        text-shadow: 0 1px 0 rgba(0,0,0,0.8);
        transition: color 0.2s, text-shadow 0.2s;
      }
      .hud-star.on {
        color: var(--gold);
        text-shadow: 0 0 calc(var(--u) * 0.5) rgba(255,150,0,0.9), 0 1px 0 rgba(0,0,0,0.8);
      }
      .hud-wanted-tag {
        padding: calc(var(--u) * 0.12) calc(var(--u) * 0.7) calc(var(--u) * 0.2);
        font-size: calc(var(--u) * 0.9);
        font-weight: 900;
        letter-spacing: calc(var(--u) * 0.16);
        color: #FFFFFF;
      }
      .hud-wanted.hot .hud-wanted-tag { animation: wantedPulse 0.7s infinite; }
      @keyframes wantedPulse { 0%,100% { color: #FFFFFF; } 50% { color: var(--red); } }

      /* ---- GOAL PANEL (top-right, under WANTED) -------------------------- */
      /* The biggest block of standing text on screen, and it is reference
         material: you read it between lines, never during one. It fades out as
         the player commits to speed (see applyCalm) — 0.4 s, slow enough that
         it reads as the HUD stepping back rather than as a flicker. */
      .hud-goals {
        position: absolute;
        top: calc(var(--u) * 6.4);
        right: calc(var(--u) * 1.1);
        width: calc(var(--u) * 22);
        padding: calc(var(--u) * 0.55) calc(var(--u) * 0.7) calc(var(--u) * 0.55);
        text-align: left;
        transition: opacity 0.4s ease-out;
      }
      .hud-goals.compact { width: calc(var(--u) * 18.5); }
      .hud-jobs { display: none; margin-bottom: calc(var(--u) * 0.6); padding: calc(var(--u) * 0.55) calc(var(--u) * 0.7); border-radius: calc(var(--u) * 0.4); background: rgba(255,74,46,.2); border-left: calc(var(--u) * 0.25) solid #ff5a3c; }
      .hud-jobs.on { display: block; }
      .hud-jobs.open { background: rgba(46,230,124,.2); border-color: var(--green); }
      .hud-jobs b { display: block; font-weight: 800; letter-spacing: .06em; font-size: calc(var(--u) * 1.15); color: #ffb4a4; }
      .hud-jobs.open b { color: var(--green); }
      .hud-jobs div { display: flex; gap: calc(var(--u) * 0.8); justify-content: space-between; font-size: calc(var(--u) * 1.2); line-height: 1.35; margin-top: calc(var(--u) * 0.2); }
      .hud-jobs div.done { color: var(--green); }
      .hud-jobs span:last-child { white-space: nowrap; font-weight: 700; }
      .hud-goals.jobs .hud-goals-tiers, .hud-goals.compact.jobs .hud-goals-list { display: none !important; }
      .hud-goals.compact .hud-goals-tiers::before { display: none; }
      .hud-goals.compact .hud-goals-tiers { margin-bottom: calc(var(--u) * 0.25); }
      .hud-goals-head {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        margin-bottom: calc(var(--u) * 0.4);
      }
      .hud-goals-title {
        font-size: calc(var(--u) * 0.72);
        font-weight: 900;
        letter-spacing: calc(var(--u) * 0.18);
        color: rgba(255,255,255,0.6);
      }
      .hud-goals-count {
        font-size: calc(var(--u) * 0.82);
        font-weight: 900;
        color: var(--gold);
        font-variant-numeric: tabular-nums;
      }

      /* score tiers get their own gold-tinted block, visually separate from objectives */
      .hud-goals-tiers {
        background: linear-gradient(180deg, rgba(255,192,30,0.14), rgba(255,140,0,0.06));
        border: 1px solid rgba(255,192,30,0.4);
        border-radius: calc(var(--u) * 0.5);
        padding: calc(var(--u) * 0.34) calc(var(--u) * 0.48) calc(var(--u) * 0.42);
        margin-bottom: calc(var(--u) * 0.5);
      }
      .hud-goals-tiers::before {
        content: 'PRICE TARGETS';
        display: block;
        font-size: calc(var(--u) * 0.62);
        font-weight: 900;
        letter-spacing: calc(var(--u) * 0.14);
        color: rgba(255,214,120,0.95);
        margin-bottom: calc(var(--u) * 0.28);
      }
      .hud-tier {
        display: grid;
        grid-template-columns: calc(var(--u) * 0.95) minmax(0, 1fr) auto;
        column-gap: calc(var(--u) * 0.35);
        align-items: baseline;
      }
      .hud-tier + .hud-tier { margin-top: calc(var(--u) * 0.32); }
      .hud-tier-box {
        font-size: calc(var(--u) * 0.8);
        font-weight: 900;
        line-height: 1;
        color: rgba(255,192,30,0.5);
        text-align: center;
      }
      .hud-tier-name {
        font-size: calc(var(--u) * 0.88);
        font-weight: 900;
        letter-spacing: calc(var(--u) * 0.05);
        color: #FFF0CC;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .hud-tier-detail {
        font-size: calc(var(--u) * 0.74);
        color: rgba(255,255,255,0.66);
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      .hud-tier-bar {
        grid-column: 2 / 4;
        height: calc(var(--u) * 0.3);
        margin-top: calc(var(--u) * 0.16);
        background: rgba(0,0,0,0.6);
        border-radius: 99px;
        overflow: hidden;
        box-shadow: inset 0 0 0 1px rgba(255,255,255,0.1);
      }
      .hud-tier-bar > i {
        display: block;
        height: 100%;
        width: 0%;
        border-radius: 99px;
        background: linear-gradient(90deg, #FFC01E, #FF8A00);
        transition: width 0.25s ease-out;
      }
      .hud-tier.done .hud-tier-box { color: var(--green); }
      .hud-tier.done .hud-tier-name { color: var(--green); }
      .hud-tier.done .hud-tier-detail { color: var(--green); opacity: 0.85; }
      .hud-tier.done .hud-tier-bar > i { background: linear-gradient(90deg, #3BE38B, #17A96A); }

      /* one objective per row: tick | description | progress. Three columns, so a long
         description can never run under its own value. */
      .hud-goal {
        display: grid;
        grid-template-columns: calc(var(--u) * 0.95) minmax(0, 1fr) auto;
        column-gap: calc(var(--u) * 0.35);
        align-items: start;
        padding: calc(var(--u) * 0.24) 0;
        border-top: 1px solid rgba(255,255,255,0.08);
      }
      .hud-goal:first-child { border-top: none; }
      .hud-goal-box {
        font-size: calc(var(--u) * 0.8);
        font-weight: 900;
        line-height: 1.22;
        color: rgba(255,255,255,0.28);
        text-align: center;
      }
      .hud-goal-text {
        font-size: calc(var(--u) * 0.84);
        line-height: 1.18;
        color: rgba(255,255,255,0.88);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        overflow-wrap: anywhere;
        min-width: 0;
      }
      .hud-goal-detail {
        font-size: calc(var(--u) * 0.72);
        line-height: 1.38;
        color: rgba(255,255,255,0.55);
        white-space: nowrap;
        text-align: right;
        font-variant-numeric: tabular-nums;
        max-width: calc(var(--u) * 8.6);
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .hud-goal.done { background: rgba(59,227,139,0.09); border-radius: calc(var(--u) * 0.3); }
      .hud-goal.done .hud-goal-box { color: var(--green); }
      .hud-goal.done .hud-goal-text { color: var(--green); }
      .hud-goal.done .hud-goal-detail { color: var(--green); opacity: 0.8; }
      .hud-goal.failed .hud-goal-box { color: #FF7A66; }
      .hud-goal.failed .hud-goal-text,
      .hud-goal.failed .hud-goal-detail { color: #FF7A66; opacity: 0.6; text-decoration: line-through; }
      .hud-goal.secret .hud-goal-text { color: rgba(255,255,255,0.45); letter-spacing: 0.15em; }

      /* ---- MINIMAP (bottom-centre) ---------------------------------------- */
      /* Bottom right, over the BOOST bar. It used to sit bottom centre with the grind prompt
         stacked on top of it: a panel exactly where the chair is and where it comes down. */
      .hud-map {
        position: absolute;
        bottom: calc(var(--u) * 1.1);
        right: calc(var(--u) * 1.1);
        padding: calc(var(--u) * 0.25);
        opacity: 0;
        transition: opacity 0.4s ease-out;
      }
      .hud-map.active { opacity: 1; }
      .hud-map canvas {
        display: block;
        width: calc(var(--u) * 11.5);
        height: calc(var(--u) * 8);
        border-radius: calc(var(--u) * 0.5);
        background: rgba(0,0,0,0.42);
      }

      /* ---- THE CENTRE STAGE ----------------------------------------------
         Spin counter, trick popup and banner all live in ONE slot, directly
         under the combo card. Two of them can never be on screen at once (see
         renderStage), and the slot sits at 14% of frame height so no transient
         text ever lands in the 30%..62% band the player reads the direction of
         travel out of. Before this they sat at 30% / 41% / 52% — three separate
         pieces of text stacked over the chair, at exactly the moment the player
         most needed to see where they were going. */
      /* A zero-size anchor: all three tenants are absolutely positioned on the
         same point, so whichever one is showing sits at exactly the same height
         and a hidden one never reserves space that pushes the next one down. */
      .hud-stage {
        position: absolute;
        top: calc(var(--u) * 10.2);
        left: 50%;
        width: 0;
        height: 0;
      }
      .hud-stage > * {
        position: absolute;
        top: 0;
        left: 0;
        transform: translateX(-50%);
        text-align: center;
        white-space: nowrap;
      }
      .hud-spin-counter {
        font-size: calc(var(--u) * 2.6);
        font-weight: 900;
        color: var(--gold);
        text-shadow: 0 0 calc(var(--u) * 1.2) rgba(255,192,30,0.8), 0 3px 6px rgba(0,0,0,0.9);
        opacity: 0;
        transition: opacity 0.15s ease-out;
        letter-spacing: calc(var(--u) * 0.2);
      }
      .hud-spin-counter.active { opacity: 1; animation: spinPulse 0.15s ease-out; }
      @keyframes spinPulse {
        0% { transform: translateX(-50%) scale(1.3); }
        100% { transform: translateX(-50%) scale(1); }
      }

      .hud-goal-popup {
        font-size: calc(var(--u) * 2.1);
        font-weight: 900;
        letter-spacing: calc(var(--u) * 0.08);
        color: var(--green);
        opacity: 0;
        transform: translateX(-50%) scale(0.7);
        transition: opacity 0.25s ease-out, transform 0.25s ease-out;
      }
      .hud-goal-popup.show { opacity: 1; transform: translateX(-50%) scale(1); }
      .hud-goal-popup small {
        display: block;
        font-size: calc(var(--u) * 1.05);
        color: var(--gold);
        font-weight: 600;
        letter-spacing: 0;
        margin-top: calc(var(--u) * 0.2);
      }

      /* ---- SPECIAL, under the score ---------------------------------------- */
      .hud-bar {
        position: absolute;
        top: calc(var(--u) * 6.7);
        left: calc(var(--u) * 1.1);
        padding: calc(var(--u) * 0.36) calc(var(--u) * 0.6) calc(var(--u) * 0.5);
        border-radius: calc(var(--u) * 0.5);
      }
      .hud-clock:not(.active) ~ .hud-bar { top: calc(var(--u) * 4.5); }      /* no clock in this level: close the gap */
      .hud-bar-label {
        font-size: calc(var(--u) * 0.85);
        font-weight: 900;
        letter-spacing: calc(var(--u) * 0.13);
        color: #FFFFFF;
        margin-bottom: calc(var(--u) * 0.22);
      }
      .hud-bar-track {
        display: flex;
        gap: calc(var(--u) * 0.13);
        width: calc(var(--u) * 13);
        height: calc(var(--u) * 1.35);
        padding: calc(var(--u) * 0.16);
        background: rgba(0,0,0,0.72);
        border-radius: calc(var(--u) * 0.28);
        box-shadow: 0 0 0 calc(var(--u) * 0.1) rgba(255,255,255,0.72);
      }
      .hud-seg {
        flex: 1;
        border-radius: calc(var(--u) * 0.08);
        background: rgba(255,255,255,0.07);
        transition: background 0.12s linear;
      }
      .hud-seg.on { background: var(--green); }
      .hud-seg.on.warm { background: var(--gold); }
      .hud-seg.on.hot { background: var(--red); }
      .hud-seg.boost.on { background: linear-gradient(180deg, #FFD75E, #FF9A00); }
      .hud-bar.full { border-color: rgba(255,215,0,0.9); animation: boostGlow 0.6s infinite alternate ease-in-out; }
      @keyframes boostGlow {
        from { box-shadow: 0 0 calc(var(--u) * 0.6) rgba(255,192,30,0.5); }
        to   { box-shadow: 0 0 calc(var(--u) * 1.4) rgba(255,192,30,0.95); }
      }

      /* ---- controls hint -------------------------------------------------- */
      .hud-controls {
        position: absolute;
        bottom: calc(var(--u) * 4.4);
        left: calc(var(--u) * 1.1);
        font-size: calc(var(--u) * 0.72);
        color: rgba(255,255,255,0.62);
        line-height: 1.55;
        padding: calc(var(--u) * 0.4) calc(var(--u) * 0.7);
        max-width: calc(var(--u) * 22);
        transition: opacity 0.4s ease-out;
      }
    `;
    document.head.appendChild(style);

    // Create HUD container
    const hud = document.createElement('div');
    hud.className = 'hud-container';

    // ---- STONKS hero counter (top-left) ---------------------------------
    this.scoreElement = document.createElement('div');
    this.scoreElement.className = 'hud-stonks hud-panel';
    this.scoreElement.innerHTML = `
      <div class="hud-coin">$</div>
      <div class="hud-stonks-text">
        <div class="hud-stonks-label">STONKS</div>
        <div class="hud-stonks-value">$0</div>
      </div>
    `;
    this.scoreValue = this.scoreElement.querySelector('.hud-stonks-value') as HTMLElement;
    hud.appendChild(this.scoreElement);

    this.clockElement = document.createElement('div');
    this.clockElement.className = 'hud-clock hud-panel';
    this.clockElement.innerHTML = '<div class="hud-clock-time">2:00</div><div class="hud-clock-tag"></div>';
    this.clockTime = this.clockElement.querySelector('.hud-clock-time') as HTMLElement;
    this.clockTag = this.clockElement.querySelector('.hud-clock-tag') as HTMLElement;
    hud.appendChild(this.clockElement);

    this.deltaElement = document.createElement('div');
    this.deltaElement.className = 'hud-delta';
    hud.appendChild(this.deltaElement);

    // ---- WANTED stars (top-right) ---------------------------------------
    this.wantedElement = document.createElement('div');
    this.wantedElement.className = 'hud-wanted';
    const starRow = document.createElement('div');
    starRow.className = 'hud-wanted-stars hud-panel';
    for (let i = 0; i < WANTED_STARS; i++) {
      const s = document.createElement('span');
      s.className = 'hud-star';
      s.textContent = '★';
      starRow.appendChild(s);
      this.wantedStarEls.push(s);
    }
    const wantedTag = document.createElement('div');
    wantedTag.className = 'hud-wanted-tag hud-panel';
    wantedTag.textContent = 'WANTED';
    this.wantedElement.appendChild(starRow);
    this.wantedElement.appendChild(wantedTag);
    hud.appendChild(this.wantedElement);

    // ---- Goal panel (top-right, under WANTED) ---------------------------
    this.goalsElement = document.createElement('div');
    this.goalsElement.className = 'hud-goals hud-panel';
    this.goalsElement.style.display = 'none';
    this.goalsElement.innerHTML = `
      <div class="hud-goals-head">
        <div class="hud-goals-title">GOALS</div>
        <div class="hud-goals-count">0/0</div>
      </div>
      <div class="hud-jobs"></div>
      <div class="hud-goals-tiers"></div>
      <div class="hud-goals-list"></div>
    `;
    this.goalsCount = this.goalsElement.querySelector('.hud-goals-count') as HTMLElement;
    this.goalsTiers = this.goalsElement.querySelector('.hud-goals-tiers') as HTMLElement;
    this.goalsList = this.goalsElement.querySelector('.hud-goals-list') as HTMLElement;
    hud.appendChild(this.goalsElement);

    this.line = new LineReadout(hud);
    this.arcs = new BalanceArcs(hud);

    // ---- Minimap (bottom-centre) ----------------------------------------
    this.mapWrap = document.createElement('div');
    this.mapWrap.className = 'hud-map hud-panel';
    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.width = MAP_W;
    this.mapCanvas.height = MAP_H;
    this.mapWrap.appendChild(this.mapCanvas);
    this.mapCtx = this.mapCanvas.getContext('2d') as CanvasRenderingContext2D;
    hud.appendChild(this.mapWrap);

    // ---- THE CENTRE STAGE ------------------------------------------------
    // One slot, three tenants, never more than one on screen. See renderStage().
    const stage = document.createElement('div');
    stage.className = 'hud-stage';

    this.spinCounterElement = document.createElement('div');
    this.spinCounterElement.className = 'hud-spin-counter';
    stage.appendChild(this.spinCounterElement);

    this.goalPopup = document.createElement('div');
    this.goalPopup.className = 'hud-goal-popup';
    stage.appendChild(this.goalPopup);

    hud.appendChild(stage);

    // ---- SPECIAL bar (top left, under the score) ------------------------------
    this.specialMeter = document.createElement('div');
    this.specialMeter.className = 'hud-bar hud-panel';
    const boostCol = document.createElement('div');
    const boostLabel = document.createElement('div');
    boostLabel.className = 'hud-bar-label';
    boostLabel.textContent = 'SPECIAL';
    const boostTrack = document.createElement('div');
    boostTrack.className = 'hud-bar-track';
    for (let i = 0; i < BOOST_SEGMENTS; i++) {
      const seg = document.createElement('div');
      seg.className = 'hud-seg boost';
      boostTrack.appendChild(seg);
      this.specialSegments.push(seg);
    }
    boostCol.appendChild(boostLabel);
    boostCol.appendChild(boostTrack);
    this.specialMeter.appendChild(boostCol);
    hud.appendChild(this.specialMeter);

    // ---- Controls hint ---------------------------------------------------
    this.controlsHint = document.createElement('div');
    this.controlsHint.className = 'hud-controls hud-panel';
    { const c = new THPSControls(); this.setTrickKeys((a) => keyLabel(c.getBindings().keyboard[a][0] ?? '')); c.dispose(); }
    const hasPlayed = localStorage.getItem(STORAGE_KEY_HAS_PLAYED) === 'true';
    if (hasPlayed) {
      this.controlsHint.style.display = 'none';
      this.controlsHidden = true;
    }
    hud.appendChild(this.controlsHint);

    this.container.appendChild(hud);
  }

  // -------------------------------------------------------------------------
  // Score
  // -------------------------------------------------------------------------

  /**
   * Pure display sink for the banked balance.
   *
   * This ASSIGNS. It is deliberately the only thing it does: ScoreSystem is the single
   * authority on what the number is, and the HUD's job is to render it. Nothing in this
   * class may add to `currentScore` — that was the old bug where the grind loop's
   * per-frame setScore() stomped the combo points the combo path had just added.
   */
  setScore(score: number): void {
    if (!Number.isFinite(score)) return;

    const delta = score - this.currentScore;
    if (this.suppressDelta) {
      this.suppressDelta = false;
      this.displayedScore = score;
      this.scoreValue.textContent = '$' + Math.round(score).toLocaleString();
    } else if (this.skipNextDelta) {
      // A bank or a bail has just put the very same number on the centre stage.
      // Printing it a second time under the hero counter is two things competing
      // to tell the player one thing. The counter still rolls to the new value.
      this.skipNextDelta = false;
    } else if (Math.abs(delta) >= 1) {
      this.showDelta(delta);
    }

    this.currentScore = score;
  }

  /** Flash the rising/falling ticker under the hero counter. */
  private showDelta(delta: number): void {
    const up = delta > 0;
    const amount = Math.abs(Math.round(delta)).toLocaleString();
    this.deltaElement.textContent = `${up ? '▲ +$' : '▼ −$'}${amount}`;
    this.deltaElement.className = 'hud-delta';
    void this.deltaElement.offsetWidth;
    this.deltaElement.className = `hud-delta show ${up ? 'up' : 'down'}`;

    this.scoreValue.classList.remove('gain', 'loss');
    this.scoreValue.classList.add(up ? 'gain' : 'loss');
    this.scoreElement.classList.remove('gain', 'loss');
    this.scoreElement.classList.add(up ? 'gain' : 'loss');

    if (this.deltaTimer) clearTimeout(this.deltaTimer);
    this.deltaTimer = setTimeout(() => {
      this.deltaElement.classList.remove('show');
    }, this.speed > BUSY_SPEED ? DELTA_HOLD_BUSY : DELTA_HOLD_CALM);

    if (this.flashTimer) clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => {
      this.scoreValue.classList.remove('gain', 'loss');
      this.scoreElement.classList.remove('gain', 'loss');
    }, 850);
  }

  /**
   * Update the SPEED bar (segmented, bottom-left) — and, because this is the one
   * per-frame call that knows how fast the player is going, drive the whole HUD's
   * attention budget from it.
   *
   * The speed bar itself is deliberately the ONLY element that gets louder with
   * speed: it is the one widget whose entire job is to report speed. Everything
   * else pays for it by receding.
   *
   * @param speed - current speed (0–20 typical)
   */
  setSpeed(speed: number): void {
    this.speed = Number.isFinite(speed) ? speed : 0;
    const want = Math.max(0, Math.min(1, (this.speed - CALM_START) / (CALM_FULL - CALM_START)));
    if (want >= this.calm) { this.calm = want; if (want > 0) this.slowFor = 0; } else if (this.slowFor > 1.6) this.calm = want;
    this.applyCalm();
  }

  /** Speed the HUD is budgeting against. Read by tools/hud-shot.mjs. */
  get attentionSpeed(): number { return this.speed; }
  /** 0 = everything lit, 1 = reference panels stepped back. */
  get attentionCalm(): number { return this.calm; }

  /**
   * Push the calm level into the DOM. Quantised, so a settled frame writes
   * nothing at all; the CSS transitions do the 0.4 s crossfade.
   *
   * Speed is not the only thing that makes the reference panels the wrong thing
   * to be looking at. An open combo or a live balance meter means the player is
   * committed and every glance is spoken for, so those hush the panels outright
   * — which is also what stops the goal list sharing pixels with the manual
   * meter on the right-hand side.
   */
  private applyCalm(): void {
    const busy = this.comboOpenNow || this.balanceVisible ? 1 : 0;
    const c = Math.max(this.calm, busy);
    if (Math.abs(c - this.appliedCalm) < 0.02) return;
    this.appliedCalm = c;

    const goals = (1 - c * (1 - GOALS_MIN_OPACITY)).toFixed(3);
    if (this.goalsElement.style.opacity !== goals) this.goalsElement.style.opacity = goals;

    // Only touch the map's opacity once it has something to show; without a
    // layout the `.active` class is absent and the inline value would reveal an
    // empty panel.
    if (this.mapStatic) {
      const map = (1 - c * (1 - MAP_MIN_OPACITY)).toFixed(3);
      if (this.mapWrap.style.opacity !== map) this.mapWrap.style.opacity = map;
    }

    if (!this.controlsHidden) {
      const hint = (1 - c * (1 - HINT_MIN_OPACITY)).toFixed(3);
      if (this.controlsHint.style.opacity !== hint) this.controlsHint.style.opacity = hint;
    }
  }

  /**
   * Update displayed score (called each frame for smooth counting).
   * Counts BOTH ways: a bail's loss ticks down visibly instead of snapping, so the player
   * actually sees the money leave.
   */
  update(dt: number): void {
    this.slowFor = this.speed > CALM_START ? 0 : this.slowFor + dt;
    if (this.displayedScore !== this.currentScore) {
      const diff = this.currentScore - this.displayedScore;
      const mag = Math.abs(diff);
      // Losses tick roughly twice as fast as gains: painful, but not a long wait.
      const speed = Math.max(10, mag * (diff < 0 ? 6 : 3));
      const step = Math.max(1, Math.round(speed * dt));

      const prevScore = this.displayedScore;
      this.displayedScore =
        diff > 0
          ? Math.min(this.currentScore, this.displayedScore + step)
          : Math.max(this.currentScore, this.displayedScore - step);
      this.scoreValue.textContent = '$' + Math.round(this.displayedScore).toLocaleString();

      if (mag > 100 && this.displayedScore !== prevScore) {
        const scale = 1 + Math.min(0.12, step / 500);
        this.scoreValue.style.transform = `scale(${scale})`;
        setTimeout(() => { this.scoreValue.style.transform = 'scale(1)'; }, 50);
      }
    }

    if (this.speed > 2.5) { this.rollingFor += dt; this.stoppedFor = 0; } else if (this.speed < 0.8) this.stoppedFor += dt;
    if (this.lastGoals.length > 0 && this.goalsExpanded() !== this.goalsWereExpanded) this.applyGoalFilter(this.lastGoals);

    // Expiry for the centre stage. The timers are only a backstop; this is the
    // path that actually hands the slot back.
    this.renderStage();

    // Minimap redraw budget. The map is the only canvas the HUD repaints, and a
    // 60 Hz arrow twitching inside a panel the player has stopped looking at is
    // pure motion cost. Once it has faded back it repaints at 10 Hz instead.
    if (this.mapDirty) {
      this.mapAccum += dt;
      if (this.calm < 0.5 || this.mapAccum >= 0.1) {
        this.mapAccum = 0;
        this.drawMinimap();
      }
    }
  }

  // -------------------------------------------------------------------------
  // The centre stage
  // -------------------------------------------------------------------------

  /**
   * Decide which of the three centre-stage tenants is on screen and hide the
   * other two. Banner beats trick popup beats spin counter, always.
   *
   * This is the whole answer to "too much happening at once" in the middle of
   * the frame: before, a 540° readout, a trick name and a BANKED banner could be
   * on screen simultaneously at three different heights, all of them over the
   * chair. Now the slot holds one thing.
   */
  private renderStage(): void {
    const now = performance.now();
    const owner: StageOwner =
      now < this.bannerUntil ? 'banner'
        : this.spinWanted ? 'spin'
          : 'none';
    if (owner === this.stageOwner) return;
    this.stageOwner = owner;

    this.goalPopup.classList.toggle('show', owner === 'banner');
    this.spinCounterElement.classList.toggle('active', owner === 'spin');
  }

  /** The open line, straight from ScoreSystem. Display only: this never touches the banked score. */
  setComboState(state: ComboState | null): void {
    const open = !!state && state.open && state.tricks.length > 0;
    this.line.live(open ? { points: state!.base, multiplier: state!.multiplier, tricks: state!.tricks.map((t) => t.name) } : null);
    if (open !== this.comboOpenNow) { this.comboOpenNow = open; this.applyCalm(); }
  }

  /**
   * React to a ScoreSystem event. Popups and flashes only — the score value itself
   * arrives through setScore(), so there is exactly one path into the number.
   */
  onScoreEvent(event: ScoreEvent): void {
    switch (event.type) {
      case 'trick':
        break;

      case 'land':
        if (event.gained > 0) { this.line.banked(event.gained, event.tricks.map((t) => t.name)); this.skipNextDelta = true; }
        break;

      case 'bail':
        this.line.lost(event.forfeited, event.tricks?.map((t) => t.name) ?? []);
        break;

      case 'tierReached':
        this.showGoalBanner(event.label, '', '#FFC01E');
        break;

      case 'balanceChanged':
        break;
    }
  }

  // -------------------------------------------------------------------------
  // Goals
  // -------------------------------------------------------------------------

  /**
   * Render the level checklist. Cheap to call every frame: rows are built once and then
   * only their text / classes / progress bars are touched.
   *
   * Layout contract: every row is a three-column grid — `tick | description | progress`.
   * The tick lives in its own fixed column so completing a goal never reflows the text,
   * and the description is clamped to two lines so it can never run under its own value.
   */
  setGoals(goals: GoalProgress[]): void {
    if (!goals || goals.length === 0) {
      this.goalsElement.style.display = 'none';
      this.goalOrderSig = '';
      this.goalRows.clear();
      this.goalsTiers.innerHTML = '';
      this.goalsList.innerHTML = '';
      return;
    }
    this.goalsElement.style.display = '';
    this.lastGoals = goals;
    const now = performance.now();
    for (const g of goals) {
      const seen = this.goalTouched.get(g.id);
      if (!seen) this.goalTouched.set(g.id, { value: g.current, at: 0 });
      else if (seen.value !== g.current) { seen.value = g.current; seen.at = now; }
    }

    const orderSig = goals.map((g) => g.id + (g.kind === 'scoreTier' ? 'T' : '')).join('|');
    if (orderSig !== this.goalOrderSig) {
      this.goalOrderSig = orderSig;
      this.rebuildGoalRows(goals);
    }

    let done = 0;
    for (const g of goals) {
      if (g.complete) done++;
      const row = this.goalRows.get(g.id);
      if (!row) continue;

      const hidden = g.secret && !g.complete;
      const label = row.isTier
        ? (g.tier ? TIER_LABEL[g.tier] : g.description)
        : hidden
          ? '? ? ?'
          : g.description;
      if (row.text.textContent !== label) row.text.textContent = label;

      const mark = g.complete ? '✔' : (!row.isTier && g.failed ? '✕' : row.isTier ? '◆' : '□');
      if (row.box.textContent !== mark) row.box.textContent = mark;

      const detail = hidden ? '' : (g.detail ?? '');
      if (row.detail.textContent !== detail) row.detail.textContent = detail;

      const base = row.isTier ? 'hud-tier' : 'hud-goal';
      const cls =
        base +
        (g.complete ? ' done' : '') +
        (!g.complete && g.failed ? ' failed' : '') +
        (!row.isTier && hidden ? ' secret' : '');
      if (row.root.className !== cls) row.root.className = cls;

      if (row.bar) {
        const pct = Math.round(Math.max(0, Math.min(1, g.fraction)) * 100);
        const w = pct + '%';
        if (row.bar.style.width !== w) row.bar.style.width = w;
      }
    }

    this.applyGoalFilter(goals);

    const countText = `${done}/${goals.length}`;
    if (this.goalsCount.textContent !== countText) this.goalsCount.textContent = countText;
  }

  /**
   * The whole checklist is reading matter: it is up at the start, when you stop, and in the pause
   * menu. While you are skating it shrinks to a tracker, because thirteen rows down the right-hand
   * third of the screen is thirteen rows over the line you are about to take: the next score tier,
   * and the three goals that moved most recently or are closest to done.
   */
  private goalsExpanded(): boolean {
    return this.rollingFor < 6 || this.stoppedFor > 1.5;
  }

  private applyGoalFilter(goals: GoalProgress[]): void {
    const expanded = this.goalsExpanded();
    this.goalsWereExpanded = expanded;
    this.goalsElement.classList.toggle('compact', !expanded);
    const show = new Set<string>();
    if (expanded) for (const g of goals) show.add(g.id);
    else {
      const tier = goals.find((g) => g.kind === 'scoreTier' && !g.complete);
      if (tier) show.add(tier.id);
      const now = performance.now();
      const recent = (g: GoalProgress) => {
        const at = this.goalTouched.get(g.id)?.at ?? 0;
        return at > 0 && now - at < 12000 && g.kind !== 'time' ? at : 0;
      };
      goals.filter((g) => g.kind !== 'scoreTier' && g.kind !== 'time' && !g.secret
          && (!g.complete || (recent(g) > 0 && now - recent(g) < 4000)))
        .sort((a, b) => recent(b) - recent(a) || b.fraction - a.fraction)
        .slice(0, 3).forEach((g) => show.add(g.id));
    }
    for (const [id, row] of this.goalRows) {
      const d = show.has(id) ? '' : 'none';
      if (row.root.style.display !== d) row.root.style.display = d;
    }
  }

  private rebuildGoalRows(goals: GoalProgress[]): void {
    this.goalRows.clear();
    this.goalsTiers.innerHTML = '';
    this.goalsList.innerHTML = '';

    const tiers = goals.filter((g) => g.kind === 'scoreTier');
    const others = goals.filter((g) => g.kind !== 'scoreTier');
    this.goalsTiers.style.display = tiers.length > 0 ? '' : 'none';

    for (const g of tiers) {
      const root = document.createElement('div');
      root.className = 'hud-tier';
      const box = document.createElement('div');
      box.className = 'hud-tier-box';
      box.textContent = '◆';
      const name = document.createElement('div');
      name.className = 'hud-tier-name';
      const detail = document.createElement('div');
      detail.className = 'hud-tier-detail';
      const barWrap = document.createElement('div');
      barWrap.className = 'hud-tier-bar';
      const bar = document.createElement('i');
      barWrap.appendChild(bar);
      root.appendChild(box);
      root.appendChild(name);
      root.appendChild(detail);
      root.appendChild(barWrap);
      this.goalsTiers.appendChild(root);
      this.goalRows.set(g.id, { root, box, text: name, detail, bar, isTier: true });
    }

    for (const g of others) {
      const root = document.createElement('div');
      root.className = 'hud-goal';
      const box = document.createElement('div');
      box.className = 'hud-goal-box';
      box.textContent = '□';
      const text = document.createElement('div');
      text.className = 'hud-goal-text';
      const detail = document.createElement('div');
      detail.className = 'hud-goal-detail';
      root.appendChild(box);
      root.appendChild(text);
      root.appendChild(detail);
      this.goalsList.appendChild(root);
      this.goalRows.set(g.id, { root, box, text, detail, bar: null, isTier: false });
    }
  }

  /** What has to be done before the exit opens, over everything else on the panel; then how far it is. Null where there is no exit. */
  setJobs(jobs: { text: string; have: number; need: number; done: boolean }[] | null, metres = -1): void {
    const el = this.goalsElement.querySelector('.hud-jobs') as HTMLElement, open = !!jobs && jobs.every((j) => j.done);
    const html = !jobs ? '' : open ? `<b>THE EXIT IS OPEN</b><div><span>Follow the arrow</span><span>${metres > 0 ? `${Math.round(metres)} m` : ''}</span></div>`
      : `<b>HODL UNTIL THESE ARE DONE</b>${jobs.map((j) => `<div class="${j.done ? 'done' : ''}"><span>${j.done ? '✔' : '□'} ${j.text}</span><span>${j.done ? '' : j.need >= 1000 ? `$${j.have.toLocaleString()}` : `${j.have}/${j.need}`}</span></div>`).join('')}`;
    if (html === this.jobsHtml) return; this.jobsHtml = html; el.innerHTML = html; el.classList.toggle('on', !!jobs); el.classList.toggle('open', open); this.goalsElement.classList.toggle('jobs', !!jobs);
  }
  private jobsHtml = '';

  /** Big centred banner when a goal completes. */
  showGoalComplete(goal: GoalProgress): void {
    this.showGoalBanner('GAINS SECURED', `${goal.description}  +$${goal.reward.toLocaleString()}`, '#3BE38B');
  }

  /**
   * The session clock. `null` hides it (free skate, story levels). `overtime` is THPS's grace: time
   * is up, but the line you are in the middle of still counts.
   */
  setClock(seconds: number | null, overtime = false): void {
    if (seconds === null) {
      if (this.clockText !== 'off') { this.clockText = 'off'; this.clockElement.classList.remove('active'); }
      return;
    }
    const s = Math.max(0, Math.ceil(seconds));
    const text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}|${overtime ? 1 : 0}`;
    if (text === this.clockText) return;
    this.clockText = text;
    this.clockElement.classList.add('active');
    this.clockElement.classList.toggle('low', !overtime && s <= 15);
    this.clockElement.classList.toggle('over', overtime);
    this.clockTime.textContent = text.split('|')[0];
    this.clockTag.textContent = overtime ? 'HODL YOUR LINE' : '';
  }

  /** The same centre banner for one-off events: an arrest, time up. */
  showCallout(title: string, sub: string, color = '#FFC01E'): void {
    this.showGoalBanner(title, sub, color);
  }

  private showGoalBanner(title: string, sub: string, color: string): void {
    this.goalPopup.style.color = color;
    this.goalPopup.textContent = title;
    if (sub) {
      const small = document.createElement('small');
      small.textContent = sub;
      this.goalPopup.appendChild(small);
    }
    // The banner outranks everything else on the centre stage, and taking the
    // slot also evicts whatever trick popup was still fading there.
    const hold = this.speed > BUSY_SPEED ? BANNER_HOLD_BUSY : BANNER_HOLD_CALM;
    this.bannerUntil = performance.now() + hold;
    this.goalPopup.classList.remove('show');
    void this.goalPopup.offsetWidth;   // restart the entry transition on a re-fire
    this.stageOwner = 'none';
    this.renderStage();
    if (this.goalPopupTimer) clearTimeout(this.goalPopupTimer);
    this.goalPopupTimer = setTimeout(() => this.renderStage(), hold + 20);
  }

  // -------------------------------------------------------------------------
  // Wanted level
  // -------------------------------------------------------------------------

  /**
   * Drive the WANTED row straight from PoliceSquad.heatLevel (0..1).
   * Four stars; anything above zero heat shows at least one.
   */
  setHeat(heat01: number): void {
    if (!Number.isFinite(heat01)) return;
    const h = Math.max(0, Math.min(1, heat01));
    this.applyStars(h <= 0.001 ? 0 : Math.max(1, Math.ceil(h * WANTED_STARS)));
  }

  /** Legacy entry point: a star count. Values above 4 are rescaled onto the four-star row. */
  setWanted(stars: number): void {
    if (!Number.isFinite(stars)) return;
    const n = Math.max(0, Math.round(stars));
    this.applyStars(n <= 0 ? 0 : Math.min(WANTED_STARS, Math.ceil((n / 5) * WANTED_STARS)));
  }

  private applyStars(n: number): void {
    const lit = Math.max(0, Math.min(WANTED_STARS, n));
    if (lit === this.wantedStars) return;
    this.wantedStars = lit;
    for (let i = 0; i < this.wantedStarEls.length; i++) {
      this.wantedStarEls[i].classList.toggle('on', i < lit);
    }
    this.wantedElement.classList.toggle('active', lit > 0);
    this.wantedElement.classList.toggle('hot', lit >= 3);
  }

  private songCard?: HTMLElement; private songTimer = 0;
  /** What just came on, for five seconds, under the special meter. */
  showSong(title: string, by: string): void {
    if (!this.songCard) {
      const el = this.songCard = document.createElement('div'); el.className = 'hud-song';
      const style = document.createElement('style');
      style.textContent = `.hud-song { position:absolute; left:calc(var(--u)*1.1); top:calc(var(--u)*11.6); display:flex; align-items:center; gap:calc(var(--u)*.7); padding:calc(var(--u)*.5) calc(var(--u)*1.1) calc(var(--u)*.55) calc(var(--u)*.8); background:rgba(8,13,22,.9); border-left:calc(var(--u)*.35) solid #FFC01E; font-family:'Kanit',sans-serif; color:#fff; opacity:0; transform:translateX(calc(var(--u)*-2)); transition:opacity .25s, transform .25s; pointer-events:none; z-index:6; }
        .hud-song.on { opacity:1; transform:none; } .hud-song b { display:block; font-size:calc(var(--u)*1.35); font-weight:800; line-height:1.15; } .hud-song span { font-size:calc(var(--u)*1.05); color:rgba(255,255,255,.75); }
        .hud-song kbd { font:700 calc(var(--u)*.95)/1 'Kanit',sans-serif; color:#10151d; background:#fff; border-radius:calc(var(--u)*.25); padding:calc(var(--u)*.28) calc(var(--u)*.5); margin-left:calc(var(--u)*.6); }`;
      (this.controlsHint?.parentElement ?? document.body).append(style, el);
    }
    const el = this.songCard; el.innerHTML = '<div><b></b><span></span></div><kbd>M</kbd><span>Next song</span>';
    el.querySelector('b')!.textContent = title; el.querySelector('span')!.textContent = by;
    requestAnimationFrame(() => el.classList.add('on')); window.clearTimeout(this.songTimer); this.songTimer = window.setTimeout(() => el.classList.remove('on'), 5000);
  }

  /**
   * Update the BOOST (special) meter, 0..1.
   */
  setSpecial(amount: number): void {
    this.specialAmount = Math.min(1, Math.max(0, amount));
    const lit = Math.round(this.specialAmount * BOOST_SEGMENTS);
    for (let i = 0; i < this.specialSegments.length; i++) {
      this.specialSegments[i].classList.toggle('on', i < lit);
    }
    this.specialMeter.classList.toggle('full', this.specialAmount >= 1);
  }

  // -------------------------------------------------------------------------
  // Balance
  // -------------------------------------------------------------------------

  /**
   * Tell the HUD which balance the player is currently fighting, so it can show the meter
   * whose ORIENTATION matches the axis that corrects it: a manual is the vertical (↑/↓)
   * axis, a grind is the horizontal (←/→) axis.
   *
   * Safe to call every frame. Pass 'none' to hide.
   */
  setBalanceMode(mode: HUDBalanceMode): void {
    if (mode === this.balanceMode) return;
    this.balanceMode = mode;


    this.applyBalanceVisibility();
  }

  /**
   * Show/hide the balance meter. Which meter appears is decided by setBalanceMode();
   * with no mode set this falls back to the horizontal (grind) meter.
   */
  setBalanceVisible(visible: boolean): void {
    if (visible === this.balanceVisible) return;
    this.balanceVisible = visible;
    this.applyBalanceVisibility();
    this.applyCalm();
  }

  private get upright(): boolean { return this.balanceMode === 'manual' || this.balanceMode === 'noseManual'; }
  private applyBalanceVisibility(): void { this.arcs.show(!this.balanceVisible ? null : this.upright ? 'beside' : 'over'); }

  /** 0 = left / nose-down edge, 0.5 = centre, 1 = right / tail-down edge. */
  setBalance(position: number): void { this.arcs.set(position, this.upright); }
  /** Where his head is, in percent of the screen. */
  followHead(x: number, y: number): void { this.arcs.follow(Math.max(12, Math.min(88, x)), Math.max(24, Math.min(76, y))); }

  // -------------------------------------------------------------------------
  // Minimap
  // -------------------------------------------------------------------------

  /**
   * Hand the HUD the level's XZ footprints once, at load. Everything static is baked into
   * an offscreen canvas here so the per-frame cost is one drawImage plus a triangle.
   */
  setMinimapLayout(prints: MinimapFootprint[]): void {
    this.mapStatic = null;
    this.mapTransform = null;
    this.mapWrap.classList.remove('active');
    this.mapWrap.style.opacity = '';
    this.appliedCalm = -1;      // re-apply the fade once there is a map to fade
    if (!prints || prints.length === 0) return;
    // The map is drawn rotated 180 degrees (screen-up = world +z, screen-right = world -x),
    // which is what the heading arrow below was always drawn for: with the chair's +z forward,
    // facing into the level is UP on the map. The footprints used to be drawn unrotated, so
    // the arrow and the map disagreed about which way was which.
    prints = prints.map((p) => ({ ...p, x: -p.x, z: -p.z }));

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of prints) {
      minX = Math.min(minX, p.x - p.w / 2);
      maxX = Math.max(maxX, p.x + p.w / 2);
      minZ = Math.min(minZ, p.z - p.d / 2);
      maxZ = Math.max(maxZ, p.z + p.d / 2);
    }
    if (!isFinite(minX) || maxX - minX < 1 || maxZ - minZ < 1) return;

    const spanX = (maxX - minX) * 1.06;
    const spanZ = (maxZ - minZ) * 1.06;
    const s = Math.min(MAP_W / spanX, MAP_H / spanZ);
    const ox = MAP_W / 2 - ((minX + maxX) / 2) * s;
    const oz = MAP_H / 2 - ((minZ + maxZ) / 2) * s;
    this.mapTransform = { ox, oz, s };

    // Anything covering a big share of the level is the floor or a wall — skip it.
    const areaCap = spanX * spanZ * 0.16;

    const off = document.createElement('canvas');
    off.width = MAP_W;
    off.height = MAP_H;
    const ctx = off.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, MAP_W, MAP_H);
    for (const p of prints) {
      if (p.w * p.d > areaCap) continue;
      const w = Math.max(1.5, p.w * s);
      const h = Math.max(1.5, p.d * s);
      const x = ox + p.x * s - w / 2;
      const y = oz + p.z * s - h / 2;
      ctx.fillStyle = p.rail ? 'rgba(255,192,30,0.75)' : 'rgba(190,205,230,0.34)';
      ctx.fillRect(x, y, w, h);
    }

    this.mapStatic = off;
    this.mapWrap.classList.add('active');
    this.mapDirty = true;
  }

  /** What is still out there to find, and the officers who are after you right now. */
  setMinimapMarkers(markers: MinimapMarker[]): void {
    this.mapMarkers = markers;
    this.mapDirty = true;
  }

  setMinimapCops(cops: { x: number; z: number }[]): void {
    this.mapCops = cops;
  }

  /** Per-frame player position in world space plus heading (radians, THREE yaw). */
  setMinimapPlayer(x: number, z: number, yaw: number): void {
    this.mapPlayer.x = -x;
    this.mapPlayer.z = -z;
    this.mapPlayer.yaw = yaw;
    this.mapDirty = true;
  }

  private drawMinimap(): void {
    this.mapDirty = false;
    const t = this.mapTransform;
    const ctx = this.mapCtx;
    if (!t || !this.mapStatic || !ctx) return;

    ctx.clearRect(0, 0, MAP_W, MAP_H);
    ctx.drawImage(this.mapStatic, 0, 0);

    // Markers and officers. World coordinates arrive unrotated; the map is drawn rotated 180.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const m of this.mapMarkers) {
      const mx = t.ox - m.x * t.s, my = t.oz - m.z * t.s;
      if (m.kind === 'letter') {
        ctx.font = '900 24px Kanit, Arial, sans-serif';
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.strokeText(m.text ?? '?', mx, my);
        ctx.fillStyle = '#3BE38B'; ctx.fillText(m.text ?? '?', mx, my);
      } else {
        ctx.fillStyle = m.kind === 'cooler' ? '#5FC8FF' : '#FFFFFF';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3;
        ctx.beginPath();
        if (m.kind === 'cooler') ctx.arc(mx, my, 5.5, 0, Math.PI * 2); else ctx.rect(mx - 4, my - 5, 8, 10);
        ctx.stroke(); ctx.fill();
      }
    }
    for (const c of this.mapCops) {
      ctx.beginPath(); ctx.arc(t.ox - c.x * t.s, t.oz - c.z * t.s, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#FF5A3C'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fill();
    }

    const px = t.ox + this.mapPlayer.x * t.s;
    const py = t.oz + this.mapPlayer.z * t.s;
    // A THREE object with rotation.y = yaw points its local -Z at this world direction.
    const fx = -Math.sin(this.mapPlayer.yaw);
    const fz = -Math.cos(this.mapPlayer.yaw);
    const r = 11;

    ctx.beginPath();
    ctx.moveTo(px + fx * r, py + fz * r);
    ctx.lineTo(px - fx * r * 0.65 - fz * r * 0.6, py - fz * r * 0.65 + fx * r * 0.6);
    ctx.lineTo(px - fx * r * 0.65 + fz * r * 0.6, py - fz * r * 0.65 - fx * r * 0.6);
    ctx.closePath();
    ctx.fillStyle = '#3BE38B';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fill();
  }

  // -------------------------------------------------------------------------

  /**
   * Reset HUD for new level
   */
  reset(): void {
    this.setGrindPrompt('none');
    this.currentScore = 0;
    this.displayedScore = 0;
    this.specialAmount = 0;
    this.suppressDelta = true;

    this.scoreValue.textContent = '$0';
    this.scoreValue.classList.remove('gain', 'loss');
    this.scoreElement.classList.remove('gain', 'loss');
    this.deltaElement.className = 'hud-delta';

    this.setSpeed(0);
    this.setSpecial(0);

    this.line.reset();
    this.comboOpenNow = false;

    this.speed = 0;
    this.calm = 0;
    this.slowFor = 9;
    this.appliedCalm = -1;
    this.skipNextDelta = false;
    this.spinWanted = false;
    this.bannerUntil = 0;
    this.stageOwner = 'none';
    this.goalPopup.classList.remove('show');
    this.spinCounterElement.classList.remove('active');

    this.balanceVisible = false;
    this.balanceMode = 'none';
    this.arcs.show(null);

    this.spinCounterElement.classList.remove('active');
    this.spinCounterElement.textContent = '';

    this.goalOrderSig = '';
    this.goalRows.clear();
    this.goalTouched.clear();
    this.lastGoals = [];
    this.rollingFor = 0;
    this.stoppedFor = 0;
    this.goalsTiers.innerHTML = '';
    this.goalsList.innerHTML = '';
    this.goalsElement.style.display = 'none';
    this.goalPopup.classList.remove('show');
    this.setClock(null);
    this.mapMarkers = [];
    this.mapCops = [];

    this.wantedStars = -1;
    this.applyStars(0);

    // Last, once every hush input above has been cleared.
    this.applyCalm();
  }

  /**
   * Update spin counter display
   * Shows "180", "360", "540", etc. during air spins
   * Pass 0 to hide the counter
   */
  setSpinCounter(degrees: number): void {
    if (degrees >= 180) {
      const displayDegrees = Math.floor(degrees / 180) * 180;
      const newText = `${displayDegrees}°`;
      if (this.spinCounterElement.textContent !== newText) {
        this.spinCounterElement.textContent = newText;
      }
      this.spinWanted = true;
    } else {
      this.spinWanted = false;
    }
    // The spin counter is the lowest-priority tenant of the centre stage: it is
    // live information, but a trick popup or a bank banner outranks it.
    this.renderStage();
  }

  /**
   * Hide controls hint and mark player as having played
   * Called on first input to remember the player knows the controls
   */
  private grindPrompt?: HTMLElement;
  private grindPromptMode: 'none' | 'ollie' | 'grind' | 'wall' | 'out' | 'revert' = 'none';
  private grindPromptGlyph = 'E';
  /**
   * Contextual "how do I grind" coaching, shown near a rail until the player has landed a
   * few grinds. 'ollie' = rail in reach but too high to lock onto from where you are;
   * 'grind' = press/hold E now and you lock on.
   */
  /** The first-run hint names whichever keys Options has picked. */
  setTrickKeys(key: (a: ControlAction) => string): void {
    if (!this.controlsHint) return;
    const k = { flip: key('flip'), grab: key('grab'), grind: key('grind'), spin: `${key('spinLeft')}/${key('spinRight')}`, revert: key('revert') };
    this.arcs?.setKeys(key('turnLeft'), key('turnRight'), key('brake'), key('push'));
    const w = key('push'), s = key('brake'), a = key('turnLeft'), d = key('turnRight'), jump = key('ollie').toUpperCase();
    this.controlsHint.innerHTML = `
      ${w} - Push &nbsp; ${s} - Brake &nbsp; ${a}/${d} - Turn<br>
      ${jump} - Ollie (HODL, then let go) &nbsp; ${k.grind} - Grind a rail, or Wallride (in the air beside a wall)<br>
      ${k.flip} - Flip &nbsp; ${k.grab} - Grab (HODL) &nbsp; + ${w}/${a}/${s}/${d} for different tricks<br>
      ${k.spin} - Spin &nbsp; ${k.revert} - Revert &nbsp; ${w} then ${s} - Manual &nbsp; (two trick buttons in a manual: balance tricks)<br>
      Balance: ${a}/${d} on a grind, ${w}/${s} in a manual<br>
      ${a}, ${d} then ${k.flip} - Special (meter full) &nbsp; ESC - Pause and the full list
    `;
  }

  setGrindPrompt(mode: 'none' | 'ollie' | 'grind' | 'wall' | 'out' | 'revert', glyph = 'E'): void {
    if (mode !== 'out' && mode !== 'revert' && (this.comboOpenNow || this.line?.showing)) mode = 'none';      // the line he is on has that spot, and whoever has a line open knows the button
    if (mode === this.grindPromptMode && glyph === this.grindPromptGlyph) return;
    this.grindPromptMode = mode;
    this.grindPromptGlyph = glyph;
    if (!this.grindPrompt) {
      const el = document.createElement('div');
      el.className = 'hud-grind-prompt';
      el.style.cssText = 'position:absolute;right:24%;bottom:calc(var(--u,10px)*2.2);'
        + 'font-family:Kanit,sans-serif;font-weight:700;letter-spacing:0.04em;color:#fff;'
        + 'font-size:calc(var(--u,10px)*1.25);padding:calc(var(--u,10px)*0.35) calc(var(--u,10px)*0.9);'
        + 'background:rgba(10,14,20,0.62);border:2px solid #FFD23F;border-radius:999px;'
        + 'pointer-events:none;opacity:0;transition:opacity 0.15s ease-out;white-space:nowrap;'
        + 'text-shadow:0 1px 2px rgba(0,0,0,0.6)';
      (this.controlsHint?.parentElement ?? document.body).appendChild(el);
      this.grindPrompt = el;
    }
    const key = (k: string) => `<span style="display:inline-block;min-width:1.4em;padding:0 0.35em;margin:0 0.15em;`
      + `border-radius:0.25em;background:#FFD23F;color:#111;text-align:center">${k}</span>`;
    if (mode === 'ollie') this.grindPrompt.innerHTML = `Press ${key(glyph)} to hop on the rail`;
    else if (mode === 'grind') this.grindPrompt.innerHTML = `HODL ${key(glyph)} to GRIND`;
    else if (mode === 'wall') this.grindPrompt.innerHTML = `HODL ${key(glyph)} to WALLRIDE`;
    else if (mode === 'out') this.grindPrompt.innerHTML = `Press ${key(glyph)} to ride out over the edge`;
    else if (mode === 'revert') this.grindPrompt.innerHTML = `Press ${key(glyph)} to REVERT and keep the line`;
    this.grindPrompt.style.bottom = `calc(var(--u,10px)*${mode === 'out' || mode === 'revert' ? 9.5 : 2.2})`;      // these two come up while the line is being written below
    this.grindPrompt.style.opacity = mode === 'none' ? '0' : '1';
  }

  hideControlsHint(): void {
    if (this.controlsHidden) return;

    this.controlsHint.style.transition = 'opacity 0.5s ease-out';
    this.controlsHint.style.opacity = '0';
    setTimeout(() => { this.controlsHint.style.display = 'none'; }, 500);

    try {
      localStorage.setItem(STORAGE_KEY_HAS_PLAYED, 'true');
    } catch {
      // localStorage might be unavailable
    }

    this.controlsHidden = true;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

