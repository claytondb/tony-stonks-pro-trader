/**
 * Game State Manager
 * Handles game states: title, menu, playing, paused, results
 */

import { DEFAULT_GRAPHICS, type GraphicsSettings } from '../rendering/Graphics';
import { desktop } from './GraphicsPanel';
import { DEFAULT_GAMEPLAY, type GameplaySettings } from './GameplaySettings';
import { bindOptions, optionsMarkup } from './OptionsScreen';
import { controlRows, trickRows } from './ControlsHelp';
import { getStoryLevelById, storyProgress, STORY_LEVELS, type StoryLevelData } from '../story';
import { bindRows, cardMarkup, creditsMarkup, levelsMarkup, menuMarkup, storyMarkup, titleMarkup, type LevelCard } from './FrontEnd';
import { MenuNav } from './MenuNav';
import { bindShop, canBuy, shopMarkup } from './Shop';
import { getHighScore, loadHighScores, progressOf, updateHighScore, type Rank } from '../gameplay/Records';
import { find as findPark, kept, samples, tryOut, type Park } from '../park/Park';
import { siteById } from '../park/Sites';
import { pauseMarkup, resultsMarkup, type RunDetails } from './SessionScreens';

export type GameState = 
  | 'loading'
  | 'title'
  | 'menu'
  | 'level_select'
  | 'story_select'
  | 'shop'
  | 'options'
  | 'playing'
  | 'paused'
  | 'results'
  | 'story'
  | 'planner';

// Player skin options
export type PlayerSkin = 'tony_stonks' | 'stonks_guy';

export interface GameSettings {
  playerSkin: PlayerSkin;
  musicVolume: number;
  sfxVolume: number;
  graphics: GraphicsSettings;
  gameplay: GameplaySettings;
}

// Load settings from localStorage
export function loadSettings(): GameSettings {
  try {
    const saved = localStorage.getItem('tony-stonks-settings');
    if (saved) {
      const s = { ...getDefaultSettings(), ...JSON.parse(saved) } as GameSettings;
      // Pushing by himself became the way it is played: once, for settings saved before that.
      if (!localStorage.getItem('tony-stonks-autopush')) { s.gameplay = { ...DEFAULT_GAMEPLAY, ...s.gameplay, autoPush: true }; localStorage.setItem('tony-stonks-autopush', '1'); saveSettings(s); }
      return s;
    }
  } catch (e) {
    console.warn('Failed to load settings:', e);
  }
  return getDefaultSettings();
}

// Save settings to localStorage
export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem('tony-stonks-autopush', '1');
    localStorage.setItem('tony-stonks-settings', JSON.stringify(settings));
  } catch (e) {
    console.warn('Failed to save settings:', e);
  }
}

function getDefaultSettings(): GameSettings {
  return {
    playerSkin: 'tony_stonks',
    musicVolume: 0.7,
    sfxVolume: 1.0,
    graphics: { ...DEFAULT_GRAPHICS },
    gameplay: { ...DEFAULT_GAMEPLAY }
  };
}

export interface GameStateCallbacks {
  onStateChange?: (from: GameState, to: GameState) => void;
  onStartGame?: (levelId: string) => void;
  onPause?: () => void;
  onResume?: () => void;
  onRetry?: () => void;
  onQuit?: () => void;
  /** The page open over the floor planner, if one is, for the arrows and the controller. */
  plannerScreen?: () => HTMLElement | null;
  /** Start, on a controller, in the floor planner. */
  onPlannerMenu?: () => void;
  onSkinChange?: (skin: PlayerSkin) => void;
  /** Keep going after the clock ran out, with no clock. */
  onFreeSkate?: () => void;
  /** The run so far, for the pause menu. */
  getRunDetails?: () => RunDetails | null;
  /** Volume (and later, graphics) changed in Options. */
  onSettingsChange?: (settings: GameSettings) => void;
}

interface LevelResult {
  levelId: string;
  score: number;
  time: number;
  goalsCompleted: number;
  totalGoals: number;
  rank: Rank;
  isNewHighScore: boolean;
  previousHighScore: number | null;
}

/** What each of the story's places is like to skate, for the free-skate card. */
const FREE_ABOUT: Record<string, string> = {
  story_2_stairwell: 'Eight flights down, a bank on every landing, and rails the whole way.',
  story_3_lobby: 'Marble banks, a grand staircase and a desk to grind all the way round.',
  story_4_highway: 'A traffic jam at night. Every bonnet is a ramp and the low-loader is down.',
  story_5_home: 'A drained liquidity pool, a ramp to the garage roof and four gardens of fences.',
  story_6_forest: 'A literal bear market: fallen logs, dirt jumps and a creek bed that rides like a half pipe.',
  story_7_trainyard: 'Seven roads of freight, a loading dock, and heaps of ballast in between.',
  story_8_rooftops: 'One rolling roof at all-time highs. Nowhere to go but up, or off.',
  story_9_finale: 'The funfair at sunset, a raised bridge, and the sea on three sides.',
};

export class GameStateManager {
  private state: GameState = 'loading';
  private callbacks: GameStateCallbacks;
  private uiContainer: HTMLElement;
  
  private currentLevelId: string = '';
  private lastResult: LevelResult | null = null;
  private lastDetails: RunDetails | null = null;
  private titleGlitchTimeout: number | null = null;
  /** Where Back on the Options screen goes: the main menu, or the paused game. */
  private optionsFrom: 'menu' | 'paused' = 'menu';
  /** The floor being ridden came straight off the planner, and that is where the way out goes. */
  private fromPlanner = false;
  
  // Persistent background element (stays across menu transitions)
  private backgroundContainer: HTMLElement | null = null;
  // Content container (gets cleared on state change, background stays)
  private contentContainer: HTMLElement | null = null;
  
  constructor(container: HTMLElement, callbacks: GameStateCallbacks = {}) {
    this.uiContainer = container;
    this.callbacks = callbacks;
    
    this.initKeyboardControls();
    this.initContainers();
    new MenuNav({
      screen: () => this.state === 'playing' || this.state === 'loading' ? null : this.state === 'planner' ? this.callbacks.plannerScreen?.() ?? null
        : (this.uiContainer.querySelector<HTMLElement>('#controls-overlay') ?? this.contentContainer),
      togglePause: () => {
        if (this.state === 'title') this.setState('menu');
        else if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
        else if (this.state === 'planner') this.callbacks.onPlannerMenu?.();
      },
      back: () => {
        const back = this.uiContainer.querySelector<HTMLElement>('#close-controls')
          ?? (this.state === 'planner' ? this.callbacks.plannerScreen?.() : this.contentContainer)?.querySelector<HTMLElement>('#back-btn');
        if (back) back.click(); else if (this.state === 'paused') this.resumeGame();
      },
    }, this.uiContainer);
    // A pause that actually pauses: leaving the tab or the window stops the run, not just the picture.
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.pauseGame(); });
    window.addEventListener('blur', () => { if (this.state === 'playing') this.pauseGame(); });
  }

  private pauseGame(): void {
    this.setState('paused');
    this.callbacks.onPause?.();
  }

  private resumeGame(): void {
    this.setState('playing');
    this.callbacks.onResume?.();
  }
  
  private initContainers(): void {
    // Create persistent background that stays across menu states
    this.backgroundContainer = document.createElement('div');
    this.backgroundContainer.id = 'persistent-bg';
    this.backgroundContainer.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: url('./ui/titlebg.png') center center / cover no-repeat;
      background-color: #1a1a2e;
      z-index: 0;
      pointer-events: none;
      display: none;
    `;
    this.uiContainer.appendChild(this.backgroundContainer);
    
    // Create content container that sits on top of background
    this.contentContainer = document.createElement('div');
    this.contentContainer.id = 'ui-content';
    this.contentContainer.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      z-index: 1;
      pointer-events: none;
    `;
    this.uiContainer.appendChild(this.contentContainer);
  }
  

  
  private initKeyboardControls(): void {
    window.addEventListener('keydown', (e) => {
      switch (this.state) {
        case 'title':
          if (e.code === 'Space' || e.code === 'Enter') {
            this.setState('menu');
          }
          break;
          
        case 'playing':
          if (e.code === 'Escape') this.pauseGame();
          break;
          
        case 'paused':
          if (e.code === 'Escape') this.resumeGame();
          break;

        case 'menu':
        case 'level_select':
        case 'story_select':
        case 'shop':
        case 'options':
          if (e.code === 'Escape') this.contentContainer?.querySelector<HTMLElement>('#back-btn')?.click();
          break;
      }
    });
  }
  
  /**
   * Set game state
   */
  setState(newState: GameState): void {
    const oldState = this.state;
    this.state = newState;
    document.body.dataset.gameState = newState;   // the HUD steps out of the way of a menu on this
    
    this.callbacks.onStateChange?.(oldState, newState);
    this.renderUI();
  }
  
  /**
   * Get current state
   */
  getState(): GameState {
    return this.state;
  }
  
  /**
   * Start playing a level
   */
  startLevel(levelId: string): void {
    this.fromPlanner = false; tryOut(null);
    this.play(levelId);
  }

  /** Ride a floor straight off the planner, as it stands, saved or not. */
  ridePark(p: Park): void { this.fromPlanner = true; tryOut(p); this.play(`park:${p.uid}`); }

  private play(levelId: string): void {
    this.currentLevelId = levelId;
    this.setState('playing');
    this.callbacks.onStartGame?.(levelId);
  }
  
  /**
   * End level with results
   */
  endLevel(score: number, time: number, goalsCompleted: number, totalGoals: number, details?: RunDetails): void {
    this.lastDetails = details ?? null;
    // Ranked on the level's own score tiers where it has them (that is what a run is FOR), and on
    // the share of goals done where it does not.
    const goalPercent = totalGoals > 0 ? goalsCompleted / totalGoals : 0;
    const tiers = details ? details.summary.targets : null;
    let rank: LevelResult['rank'];
    if (tiers && tiers.sick > 0) {
      rank = score >= tiers.sick ? 'S' : score >= tiers.pro ? 'A' : score >= tiers.high ? 'B' : score >= tiers.high / 2 ? 'C' : 'D';
    } else if (goalPercent >= 1.0) rank = 'S';
    else if (goalPercent >= 0.75) rank = 'A';
    else if (goalPercent >= 0.5) rank = 'B';
    else if (goalPercent >= 0.25) rank = 'C';
    else rank = 'D';
    
    // Check for high score
    const previousHighScore = getHighScore(this.currentLevelId);
    const isNewHighScore = !details?.assisted && score > 0 && updateHighScore(this.currentLevelId, score, rank);
    
    this.lastResult = {
      levelId: this.currentLevelId,
      score,
      time,
      goalsCompleted,
      totalGoals,
      rank,
      isNewHighScore,
      previousHighScore: previousHighScore?.score ?? null
    };
    
    this.setState('results');
  }
  
  /**
   * Render UI based on current state
   */
  private renderUI(): void {
    // Clear only the content container, leave background intact
    if (this.contentContainer) {
      this.contentContainer.innerHTML = '';
    }
    
    // The picture behind the menus; not behind the game or the planner.
    const menuStates: GameState[] = ['title', 'menu', 'level_select', 'story_select', 'shop', 'options'];
    const showBg = menuStates.includes(this.state) && !(this.state === 'options' && this.optionsFrom === 'paused');
    
    if (this.backgroundContainer) {
      this.backgroundContainer.style.display = showBg ? 'block' : 'none';
    }
    
    // The planner has its own paper round the edge.
    if (this.contentContainer) {
      this.contentContainer.style.display = this.state === 'planner' ? 'none' : 'block';
    }
    
    switch (this.state) {
      case 'loading':
        this.renderLoading();
        break;
      case 'title':
        this.renderTitle();
        break;
      case 'menu':
        this.renderMenu();
        break;
      case 'level_select':
        this.renderLevelSelect();
        break;
      case 'story_select':
        this.renderStorySelect();
        break;
      case 'shop':
        this.renderShop();
        break;
      case 'options':
        this.renderOptions();
        break;
      case 'playing':
        // HUD is handled separately
        break;
      case 'paused':
        this.renderPauseMenu();
        break;
      case 'results':
        this.renderResults();
        break;
      case 'story':
        // Story cutscenes handled separately
        break;
    }
  }
  
  private renderLoading(): void {
    this.contentContainer!.innerHTML = `
      <div style="
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        text-align: center;
        color: #00FF88;
        font-family: 'Kanit', sans-serif;
      ">
        <div style="font-size: 24px; margin-bottom: 20px;">LOADING...</div>
        <div style="
          width: 200px;
          height: 4px;
          background: #333;
          border-radius: 2px;
        ">
          <div style="
            width: 50%;
            height: 100%;
            background: #00FF88;
            border-radius: 2px;
            animation: loading 1s infinite;
          "></div>
        </div>
      </div>
    `;
  }
  
  private renderTitle(): void {
    if (this.titleGlitchTimeout) { clearTimeout(this.titleGlitchTimeout); this.titleGlitchTimeout = null; }
    this.contentContainer!.innerHTML = titleMarkup();
    this.setupLogoGlitch();
    this.contentContainer!.querySelector('#title-start')?.addEventListener('click', () => this.setState('menu'));
  }

  private setupLogoGlitch(): void {
    const triggerGlitch = () => {
      const logo = document.getElementById('logotype');
      const glitchR = document.getElementById('logotype-glitch-r');
      const glitchB = document.getElementById('logotype-glitch-b');
      const container = document.getElementById('logo-container');
      
      if (!logo || !glitchR || !glitchB || !container) return;
      
      // Random glitch intensity
      const intensity = Math.random() * 8 + 4;
      
      // Apply glitch
      container.style.animation = 'glitchShake 0.1s linear';
      
      // Red channel offset
      glitchR.style.opacity = '0.8';
      glitchR.style.transform = `translate(${intensity}px, ${-intensity/2}px)`;
      glitchR.style.filter = 'hue-rotate(-60deg) saturate(2)';
      glitchR.style.mixBlendMode = 'screen';
      
      // Blue channel offset
      glitchB.style.opacity = '0.8';
      glitchB.style.transform = `translate(${-intensity}px, ${intensity/2}px)`;
      glitchB.style.filter = 'hue-rotate(60deg) saturate(2)';
      glitchB.style.mixBlendMode = 'screen';
      
      // Add scan lines effect to main logo
      logo.style.filter = `drop-shadow(0 4px 20px rgba(0,255,136,0.3)) brightness(1.2) contrast(1.1)`;
      
      // Clear glitch after short duration (50-150ms)
      const glitchDuration = Math.random() * 100 + 50;
      setTimeout(() => {
        container.style.animation = '';
        glitchR.style.opacity = '0';
        glitchB.style.opacity = '0';
        logo.style.filter = 'drop-shadow(0 4px 20px rgba(0,255,136,0.3))';
      }, glitchDuration);
    };
    
    // Trigger glitch randomly every 2-5 seconds
    const scheduleNextGlitch = () => {
      const delay = Math.random() * 3000 + 2000; // 2-5 seconds
      this.titleGlitchTimeout = window.setTimeout(() => {
        if (this.state === 'title') {
          triggerGlitch();
          scheduleNextGlitch();
        }
      }, delay);
    };
    
    // Start the glitch cycle
    scheduleNextGlitch();
    
    // Trigger one glitch shortly after load for immediate feedback
    setTimeout(triggerGlitch, 500);
  }
  
  private renderMenu(): void {
    const root = this.contentContainer!;
    root.innerHTML = menuMarkup([
      { label: 'Story', action: 'story', note: 'He bought the dip. The SEC bought a warrant. Escape on an office chair.' },
      { label: 'Free skate', action: 'levels', note: 'Two minutes, a list of goals, and an all-time high to break.' },
      { label: 'Upgrades', action: 'shop', note: `${storyProgress.getStonks() ? '$' + storyProgress.getStonks().toLocaleString('en-US') + ' to spend' : 'Spend your tendies'} on better parts for the chair.` },
      { label: 'Floor planner', action: 'planner', note: 'Build a floor of your own, piece by piece, and ride it straight away.' },
      { label: 'Options', action: 'options', note: 'Controls, camera, assists, sound and graphics.' },
      { label: 'Credits', action: 'credits', note: 'The bagholders.' },
      ...(desktop ? [{ label: 'Quit', action: 'quit', note: 'Paper hands. Back to the desktop, the work one.' }] : []),   // only the Windows app has somewhere to quit to
    ]);
    const note = root.querySelector('.fe-note')!;
    bindRows(root, (row) => { note.textContent = row.dataset.note ?? ''; });
    const go: Record<string, () => void> = {
      story: () => this.setState('story_select'), levels: () => this.setState('level_select'), shop: () => { this.shopFrom = 'menu'; this.setState('shop'); },
      planner: () => this.setState('planner'),
      options: () => { this.optionsFrom = 'menu'; this.setState('options'); },
      credits: () => { root.innerHTML = creditsMarkup(); this.bindBack(); },
      quit: () => { void desktop?.quit(); },
    };
    root.querySelectorAll<HTMLElement>('[data-action]').forEach((b) => b.addEventListener('click', () => go[b.dataset.action!]?.()));
  }

  private bindBack(): void { this.contentContainer!.querySelector('#back-btn')?.addEventListener('click', () => this.setState('menu')); }

  private renderLevelSelect(): void {
    const root = this.contentContainer!, scores = loadHighScores();
    const floors = (list: { uid: string; pic: string }[], part: string, how: string) => list.flatMap((f, i) => { const p = findPark(f.uid); return p ? [{ id: `park:${f.uid}`, name: p.name, pic: f.pic, about: `${siteById(p.site).name}, ${p.pieces.length} pieces. ${how}`, ...(i === 0 ? { part } : {}) }] : []; });
    const levels: LevelCard[] = [
      { id: 'ch1_office', name: 'Cubicle Chaos', about: 'One ramp the length of the wall, a pool next door, and security on every floor.' },
      { id: 'ch1_garage', name: 'Parking Lot Panic', about: "Level B2. Low ceiling, long lanes, other people's cars." },
      { id: 'ch2_downtown', name: 'Street Smart', about: 'Three levels of steps and banks round a drained fountain, with the whole market watching.' },
      ...floors(kept().map((k) => ({ uid: k.uid, pic: k.thumb })), 'Your floors', 'Built by you in the floor planner.'),
      // Everywhere the story has taken him. Its first level is Cubicle Chaos, which is already here.
      ...STORY_LEVELS.filter((l) => l.storyOrder > 1).map((l, i) => ({ id: `${l.id}~free`, name: l.name, about: FREE_ABOUT[l.id] ?? l.subtitle ?? '', locked: !storyProgress.getState().levelProgress[l.id]?.unlocked, ...(i === 0 ? { part: 'From the story' } : {}) })),
      ...floors(samples().map((f) => ({ uid: f.uid, pic: `./ui/levels/${f.uid}.jpg` })), 'From the floor planner', 'Open it in the floor planner to pull it apart.'),
    ].map((l) => ({ ...progressOf(l.id), ...l, best: scores[l.id]?.score ?? null }));
    root.innerHTML = levelsMarkup(levels);
    const card = root.querySelector('#fe-card')!;
    bindRows(root, (row) => { const l = levels.find((q) => q.id === row.dataset.id); if (l) card.innerHTML = cardMarkup(l); });
    root.querySelectorAll<HTMLElement>('.fe-row:not([disabled])').forEach((b) => b.addEventListener('click', () => this.startLevel(b.dataset.id!)));
    this.bindBack();
  }

  private renderStorySelect(): void {
    const root = this.contentContainer!, progress = storyProgress.getState();
    const names: Record<number, string> = { 1: 'Chapter 1. The escape', 2: 'Chapter 2. On the run', 3: 'Chapter 3. The finale' };
    const chapters = [...new Set(STORY_LEVELS.map((l) => l.chapter))].map((c) => ({
      name: names[c] ?? `Chapter ${c}`,
      rows: STORY_LEVELS.filter((l) => l.chapter === c).map((l) => {
        const p = progress.levelProgress[l.id];
        return { id: l.id, order: l.storyOrder, name: l.name, about: l.subtitle || l.description, open: p?.unlocked ?? l.storyOrder === 1, done: p?.completed ?? false, best: p?.bestScore ?? 0 };
      }),
    }));
    root.innerHTML = storyMarkup(chapters, progress.lifetimeStonks);
    bindRows(root, () => undefined);
    root.querySelectorAll<HTMLElement>('.fe-row:not([disabled])').forEach((b) => b.addEventListener('click', () => this.startLevel(b.dataset.id!)));
    this.bindBack();
  }

  /** Off the main menu or off the results, and back to whichever it was. */
  private shopFrom: 'menu' | 'results' = 'menu';
  private renderShop(): void {
    const root = this.contentContainer!; root.innerHTML = shopMarkup(); bindShop(root);
    root.querySelector('#back-btn')?.addEventListener('click', () => this.setState(this.shopFrom));
  }

  private renderOptions(): void {
    const settings = loadSettings(), root = this.contentContainer!;
    root.innerHTML = optionsMarkup(settings);
    bindOptions(root, settings, (patch) => {
      const next = { ...loadSettings(), ...patch };
      saveSettings(next);
      this.callbacks.onSettingsChange?.(next);
    }, (playerSkin) => {
      saveSettings({ ...loadSettings(), playerSkin });
      this.callbacks.onSkinChange?.(playerSkin);
    });
    root.querySelector('#back-btn')?.addEventListener('click', () => this.setState(this.optionsFrom));
  }

  private renderPauseMenu(): void {
    this.contentContainer!.innerHTML = pauseMarkup(this.callbacks.getRunDetails?.() ?? null, this.fromPlanner);

    this.contentContainer!.querySelectorAll('.ss-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-action');
        switch (action) {
          case 'resume':
            this.setState('playing');
            this.callbacks.onResume?.();
            break;
          case 'retry':
            this.callbacks.onRetry?.();
            this.setState('playing');
            break;
          case 'controls':
            this.showControlsOverlay();
            break;
          case 'options':
            this.optionsFrom = 'paused';
            this.setState('options');
            break;
          case 'planner':
            this.callbacks.onQuit?.();
            this.setState('planner');
            break;
          case 'quit':
            this.callbacks.onQuit?.();
            this.setState('menu');
            break;
        }
      });
    });
  }
  
  private showControlsOverlay(): void {
    // Create controls overlay
    const overlay = document.createElement('div');
    overlay.id = 'controls-overlay';
    overlay.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: safe center;
      align-items: center;
      overflow-y: auto;
      box-sizing: border-box;
      padding: 24px 16px;
      background: rgba(0, 0, 0, 0.95);
      z-index: 1000;
      pointer-events: auto;
    `;
    
    overlay.innerHTML = `
      <div style="
        font-size: 36px;
        font-weight: bold;
        color: #00FF88;
        margin-bottom: 30px;
        font-family: 'Kanit', sans-serif;
      ">CONTROLS</div>
      
      <div class="ctl-grid">
        <b>&nbsp;</b><b>KEYBOARD</b><b>CONTROLLER</b>
        ${controlRows(loadSettings().gameplay).map((r) => `<span>${r.action}</span><span>${r.keyboard}</span><span>${r.gamepad}</span>`).join('')}
      </div>
      <h3 class="ctl-h">TRICKS</h3>
      <div class="ctl-grid tricks">
        <b>DIRECTION</b><b>FLIP</b><b>GRAB</b><b>GRIND</b>
        ${trickRows().map((r) => r.map((c) => `<span>${c}</span>`).join('')).join('')}
      </div>
      <style>
        .ctl-grid { display: grid; grid-template-columns: minmax(230px, auto) auto auto; gap: 7px 36px; font: 400 16px 'Kanit', sans-serif; color: #FFD700; max-width: 940px; }
        .ctl-grid.tricks { grid-template-columns: auto auto auto auto; color: #fff; }
        .ctl-grid b { color: #9fb0c0; font-weight: 500; font-size: 13px; }
        .ctl-grid:not(.tricks) span:nth-of-type(3n + 1) { color: #fff; text-align: right; }
        .ctl-grid.tricks span:nth-of-type(4n + 1) { color: #FFD700; }
        .ctl-h { font: 700 22px 'Kanit', sans-serif; color: #00FF88; margin: 26px 0 12px; }
      </style>
      <div style="
        margin-top: 20px;
        padding: 15px 30px;
        background: #222;
        border-radius: 8px;
        color: #888;
        font-size: 14px;
        text-align: center;
      ">
        💡 Chain tricks together for combo multipliers!<br>
        Land safely to bank your points.
      </div>
      
      <button id="close-controls" style="
        margin-top: 30px;
        padding: 15px 50px;
        font-size: 18px;
        background: #00AA66;
        border: 3px solid #00FF88;
        color: #fff;
        cursor: pointer;
        font-family: 'Kanit', sans-serif;
      ">BACK</button>
    `;
    
    this.uiContainer.appendChild(overlay);
    
    overlay.querySelector('#close-controls')?.addEventListener('click', () => {
      overlay.remove();
    });
  }
  
  private nextStoryLevel(): StoryLevelData | undefined { return getStoryLevelById(getStoryLevelById(this.currentLevelId)?.nextLevel ?? ''); }

  private renderResults(): void {
    if (!this.lastResult) return;
    
    this.contentContainer!.innerHTML = resultsMarkup(this.lastDetails, this.lastResult, { next: this.nextStoryLevel()?.name ?? null, shop: canBuy(), planner: this.fromPlanner });

    this.contentContainer!.querySelectorAll('.ss-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-action');
        switch (action) {
          case 'retry':
            this.play(this.currentLevelId);
            break;
          case 'planner':
            this.setState('planner');
            break;
          case 'freeSkate':
            // The run is banked; stay in the level with the clock off, for lines and leftover goals.
            this.setState('playing');
            this.callbacks.onFreeSkate?.();
            break;
          case 'next':
            // Straight on down the story; the list again after the last of it.
            if (this.nextStoryLevel()) this.startLevel(this.nextStoryLevel()!.id);
            else this.setState('story_select');
            break;
          case 'shop':
            this.shopFrom = 'results'; this.setState('shop');
            break;
          case 'menu':
            this.setState('menu');
            break;
        }
      });
    });
  }
}
