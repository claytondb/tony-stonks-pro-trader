/**
 * Tony Stonks Pro Trader
 * Main entry point
 */

import { Box3, Mesh, MeshStandardMaterial, PlaneGeometry, Raycaster } from 'three';
import '@fontsource/kanit/400.css';
import '@fontsource/kanit/500.css';
import '@fontsource/kanit/600.css';
import '@fontsource/kanit/700.css';
import '@fontsource/kanit/800.css';
import '@fontsource/kanit/900.css';
import { Game, splitLevelId } from './game/Game';
import * as MOVES from './tricks/MoveList';
import { GameStateManager, loadSettings, type GameSettings } from './ui/GameStateManager';
import { proceduralSounds } from './audio/ProceduralSounds';
import { soundManager } from './audio/SoundManager';
import { SONGS } from './audio/Songs';
import { loadingMarkup } from './ui/FrontEnd';
import { getLevelById } from './levels/LevelData';
import { getStoryLevelById } from './story/StoryLevels';
import { storyProgress } from './story/StoryProgress';
import * as PARK from './park/Park';
import { PIECES } from './park/Pieces';
import { levelOf } from './park/Sites';

/** The mix was balanced with the music bus at 0.34; that is where the slider's default (70%) sits. */
const MUSIC_FULL = 0.34 / 0.7;
function applySettings(s: GameSettings): void {
  proceduralSounds.setMusicVolume(s.musicVolume * MUSIC_FULL);
  proceduralSounds.setSfxVolume(s.sfxVolume);
}

// Wait for DOM
document.addEventListener('DOMContentLoaded', async () => {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const loading = document.getElementById('loading');
  const uiOverlay = document.getElementById('ui-overlay');
  
  if (!canvas || !uiOverlay) {
    console.error('Required elements not found!');
    return;
  }
  
  let game: Game | null = null;
  let gameStateManager: GameStateManager | null = null;
  
  // Get loading UI elements
  const progressBar = document.getElementById('progress-bar');
  const progressText = document.getElementById('progress-text');
  const loadingStatus = document.getElementById('loading-status');
  
  const updateProgress = (percent: number, status: string) => {
    if (progressBar) progressBar.style.width = `${percent}%`;
    if (progressText) progressText.textContent = `${percent}%`;
    if (loadingStatus) loadingStatus.textContent = status;
  };
  
  let entries = 0;
  /** A picture over everything while something is got ready. A hair short of solid, or the browser skips painting what is under it. */
  const coverUp = async (picture: string, name: string): Promise<HTMLElement> => {
    const cover = document.createElement('div'); cover.style.cssText = 'position:fixed;inset:0;z-index:900;pointer-events:none;opacity:.995';
    cover.innerHTML = loadingMarkup(picture, name); document.body.appendChild(cover); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return cover;
  };
  /** Load a level, get it ready to draw, and only then let the clock run. A first visit shows its picture meanwhile. */
  const enterLevel = async (id: string, first: boolean): Promise<void> => {
    if (!game) return;
    const [real, free] = splitLevelId(id), mine = ++entries, park = real.startsWith('park:') ? PARK.find(real.slice(5)) : null;
    game.hold();
    const cover = first ? await coverUp(park ? levelOf(park.site) : real, park?.name ?? (getLevelById(real) ?? getStoryLevelById(real))?.name ?? '') : null;
    try { game.loadLevel(real, free); await game.prepare(); } catch (e) { console.error('Level preparation failed; playing on without it', e); }
    cover?.remove();
    const state = gameStateManager?.getState(); if (mine !== entries || (state !== 'playing' && state !== 'paused')) return;      // left again before it was ready
    game.start(); if (state === 'paused') game.pause();
  };
  /** The floor planner, on whatever was on the drawing board last. */
  const plan = async (park: PARK.Park): Promise<void> => {
    if (!game || !uiOverlay) return;
    const mine = ++entries, cover = await coverUp(levelOf(park.site), 'Floor planner');
    try {
      if (mine === entries) await game.openPlanner(park, uiOverlay, { ride: (p) => gameStateManager?.ridePark(p), leave: () => gameStateManager?.setState('menu'), open: (p) => { void plan(p); } });
      if (gameStateManager?.getState() !== 'planner') game.closePlanner();      // left again before it was ready
    } finally { cover.remove(); }
  };

  try {
    // Initialize game engine with progress callback
    game = new Game(canvas);
    await game.init(updateProgress);
    
    // Brief delay to show 100% before hiding
    await new Promise(resolve => setTimeout(resolve, 300));
    
    // Hide loading screen
    loading?.classList.add('hidden');
    
    applySettings(loadSettings());
    game.setGraphics(loadSettings().graphics);
    game.setGameplay(loadSettings().gameplay);

    // Create game state manager
    gameStateManager = new GameStateManager(uiOverlay, {
      onStateChange: (from, to) => {
        console.log(`State: ${from} -> ${to}`);
        
        // Show/hide game based on state
        if (to === 'playing') {
          canvas.style.display = 'block';
          game?.resume();
        } else if (from === 'playing' && to !== 'paused') {
          game?.pause();
        }
        
        if (from === 'planner') game?.closePlanner();
        if (to === 'planner') void plan(PARK.draft() ?? PARK.emptyPark('floor'));
      },
      
      onStartGame: (levelId) => { void enterLevel(levelId, true); },
      
      onPause: () => {
        game?.pause();
      },
      
      onResume: () => {
        game?.resume();
      },
      
      onRetry: () => {
        const currentLevel = game?.getCurrentLevelId();
        if (currentLevel) void enterLevel(currentLevel, false);
      },
      
      onQuit: () => { game?.stop(); },
      plannerScreen: () => game?.plannerScreen ?? null,
      onPlannerMenu: () => game?.plannerMenu(),

      onFreeSkate: () => game?.continueFreeSkate(),
      getRunDetails: () => game?.getRunDetails() ?? null,
      onSettingsChange: (s) => { applySettings(s); game?.setGraphics(s.graphics); game?.setGameplay(s.gameplay); },

      onSkinChange: async (skin) => { await game?.changePlayerSkin(skin); },
    });
    
    // Connect game events to state manager
    game.onLevelComplete = (score, time, goalsCompleted, totalGoals, details) => {
      gameStateManager?.endLevel(score, time, goalsCompleted, totalGoals, details);
    };
    
    // Show title screen
    gameStateManager.setState('title');
    
    // Debug: expose to console
    (window as any).game = game;
    (window as any).__MOVES = MOVES;
    (window as any).__sound = { soundManager, proceduralSounds, SONGS };
    (window as any).__bake = () => import('./rendering/LightBaker');   // tools/bake-light.mjs only; its own file, never fetched in play
    (window as any).gameState = gameStateManager;
    (window as any).storyProgress = storyProgress;
    (window as any).__three = { Box3, Mesh, MeshStandardMaterial, PlaneGeometry, Raycaster };
    (window as any).__park = { ...PARK, PIECES };
    
    console.log('🪑 Tony Stonks Pro Trader loaded!');
    console.log('Press SPACE to start!');
    
  } catch (error) {
    console.error('Failed to initialize game:', error);
    if (loading) {
      loading.innerHTML = `
        <div style="color: #FF4444;">
          Failed to load game<br>
          <small>${error}</small>
        </div>
      `;
    }
  }
});
