/**
 * Tony Stonks Pro Trader
 * Main entry point
 */

import '@fontsource/kanit/400.css';
import '@fontsource/kanit/500.css';
import '@fontsource/kanit/600.css';
import '@fontsource/kanit/700.css';
import '@fontsource/kanit/800.css';
import '@fontsource/kanit/900.css';
import { Game } from './game/Game';
import * as MOVES from './tricks/MoveList';
import { GameStateManager, loadSettings, type GameSettings } from './ui/GameStateManager';
import { proceduralSounds } from './audio/ProceduralSounds';
import { soundManager } from './audio/SoundManager';
import { SONGS } from './audio/Songs';
import { loadingMarkup } from './ui/FrontEnd';
import { getLevelById } from './levels/LevelData';
import { getStoryLevelById } from './story/StoryLevels';
import { EditorUI, EditorUIOptions } from './editor/EditorUI';
import { EditorStorage, EditorLevelData } from './editor/EditorStorage';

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
  let editorUI: EditorUI | null = null;
  let isPlayTesting: boolean = false;
  let playTestLevel: EditorLevelData | null = null;
  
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
  /** Load a level, get it ready to draw, and only then let the clock run. A first visit shows its picture meanwhile. */
  const enterLevel = async (id: string, first: boolean): Promise<void> => {
    if (!game) return;
    const mine = ++entries, cover = document.createElement('div'); cover.style.cssText = 'position:fixed;inset:0;z-index:900;pointer-events:none;opacity:.995';      // a hair short of solid, or the browser skips painting what is under it
    game.hold();
    if (first) { cover.innerHTML = loadingMarkup(id, (getLevelById(id) ?? getStoryLevelById(id))?.name ?? ''); document.body.appendChild(cover); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }
    try { game.loadLevel(id); await game.prepare(); } catch (e) { console.error('Level preparation failed; playing on without it', e); }
    cover.remove();
    const state = gameStateManager?.getState(); if (mine !== entries || (state !== 'playing' && state !== 'paused')) return;      // left again before it was ready
    game.start(); if (state === 'paused') game.pause();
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
        
        // Handle editor state transitions
        if (from === 'editor' && to !== 'editor') {
          // Leaving editor - clean up
          if (editorUI) {
            editorUI.dispose();
            editorUI = null;
          }
          canvas.style.display = 'block';
          // Force game to resize in case canvas was hidden
          window.dispatchEvent(new Event('resize'));
        }
        
        if (to === 'editor') {
          // Hide game canvas when in editor (editor has its own canvas)
          canvas.style.display = 'none';
          
          // Recreate editor UI if returning from play test
          if (!editorUI) {
            // Skip autosave prompt if returning from play test (we have the level already)
            const editorOptions: EditorUIOptions = {
              skipAutosaveCheck: !!playTestLevel
            };
            
            editorUI = new EditorUI(uiOverlay, {
              onExit: () => {
                isPlayTesting = false;
                playTestLevel = null;
                gameStateManager?.setState('menu');
              },
              
              onPlayTest: (level: EditorLevelData) => {
                isPlayTesting = true;
                playTestLevel = level;
                gameStateManager?.setPlayTesting(true);
                const gameLevel = EditorStorage.toGameLevel(level);
                game?.loadCustomLevel(gameLevel);
                game?.start();
                gameStateManager?.setState('playing');
              }
            }, editorOptions);
            
            // Load the level we were editing
            if (playTestLevel) {
              editorUI.loadLevel(playTestLevel);
            }
          }
        }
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
      
      onQuit: () => {
        game?.stop();
        
        // If play testing, return to editor
        if (isPlayTesting && playTestLevel) {
          isPlayTesting = false;
          gameStateManager?.setPlayTesting(false);
          gameStateManager?.setState('editor');
          // Editor will be recreated by state change handler
        }
      },
      
      onBackToEditor: () => {
        game?.stop();
        isPlayTesting = false;
        gameStateManager?.setPlayTesting(false);
        gameStateManager?.setState('editor');
        // Editor will be recreated by state change handler with playTestLevel
      },
      
      onFreeSkate: () => game?.continueFreeSkate(),
      getRunDetails: () => game?.getRunDetails() ?? null,
      onSettingsChange: (s) => { applySettings(s); game?.setGraphics(s.graphics); game?.setGameplay(s.gameplay); },

      onSkinChange: async (skin) => {
        await game?.changePlayerSkin(skin);
      },
      
      onOpenEditor: () => {
        // Editor UI is created by the state change handler (to === 'editor')
        // This callback is kept for any additional setup needed when opening editor from menu
      }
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
