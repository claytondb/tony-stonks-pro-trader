/**
 * Story Progress System
 * Tracks player progression through story mode, currency, and upgrades
 */

export interface PlayerUpgrades {
  speed: number;        // 0-5 levels
  jumpHeight: number;   // 0-5 levels
  spinSpeed: number;    // 0-5 levels
  grindBalance: number; // 0-5 levels
  manualBalance: number; // 0-5 levels
}

export interface LevelProgress {
  unlocked: boolean;
  completed: boolean;
  bestScore: number;
  bestTime: number;
  stonksEarned: number;
  checkpointReached: number; // -1 = none, 0+ = checkpoint index
}

export interface StoryState {
  currentChapter: number;
  currentLevel: string;
  totalStonks: number;
  lifetimeStonks: number;  // Never decreases (for unlocks)
  upgrades: PlayerUpgrades;
  levelProgress: Record<string, LevelProgress>;
  storyFlags: Record<string, boolean>;  // For story branching
}

const STORAGE_KEY = 'tony-stonks-story-progress';

// Default starting state
function getDefaultState(): StoryState {
  return {
    currentChapter: 1,
    currentLevel: 'story_1_office',
    totalStonks: 0,
    lifetimeStonks: 0,
    upgrades: {
      speed: 0,
      jumpHeight: 0,
      spinSpeed: 0,
      grindBalance: 0,
      manualBalance: 0
    },
    levelProgress: {
      // Level 1 always unlocked
      'story_1_office': {
        unlocked: true,
        completed: false,
        bestScore: 0,
        bestTime: 0,
        stonksEarned: 0,
        checkpointReached: -1
      }
    },
    storyFlags: {}
  };
}

// Upgrade costs (stonks)
export const UPGRADE_COSTS: Record<keyof PlayerUpgrades, number[]> = {
  speed:        [1000, 2500, 5000, 10000, 25000],
  jumpHeight:   [1000, 2500, 5000, 10000, 25000],
  spinSpeed:    [750, 2000, 4000, 8000, 20000],
  grindBalance: [1500, 3000, 6000, 12000, 30000],
  manualBalance:[1500, 3000, 6000, 12000, 30000]
};

// What each step does. Kept modest on purpose: the levels, their gaps and the measured THPS handling are all built for the chair as it
// comes, and a chair 75% faster (as this table used to say) would overshoot every one of them. Full marks is a better ride, not another game.
export const UPGRADE_EFFECTS: Record<keyof PlayerUpgrades, number[]> = {
  speed:        [1.0, 1.03, 1.06, 1.09, 1.12, 1.15],   // times his pushing speed and his top speed
  jumpHeight:   [1.0, 1.03, 1.06, 1.09, 1.12, 1.15],   // times the kick of an ollie; a third higher at the top
  spinSpeed:    [1.0, 1.06, 1.12, 1.18, 1.24, 1.3],
  grindBalance: [0.5, 0.46, 0.42, 0.38, 0.34, 0.3],    // how fast it tips: lower is easier
  manualBalance:[0.5, 0.46, 0.42, 0.38, 0.34, 0.3]
};

/**
 * Story Progress Manager - singleton
 */
class StoryProgressManager {
  private state: StoryState;
  
  constructor() {
    this.state = this.load();
  }
  
  /**
   * Load progress from localStorage
   */
  private load(): StoryState {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Merge with defaults to handle new fields
        const d = getDefaultState();
        return { ...d, ...parsed, upgrades: { ...d.upgrades, ...parsed.upgrades } };
      }
    } catch (e) {
      console.warn('Failed to load story progress:', e);
    }
    return getDefaultState();
  }
  
  /**
   * Save progress to localStorage
   */
  save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (e) {
      console.warn('Failed to save story progress:', e);
    }
  }
  
  /**
   * Reset all progress (new game)
   */
  reset(): void {
    this.state = getDefaultState();
    this.save();
  }
  
  /**
   * Get current state
   */
  getState(): StoryState {
    return { ...this.state };
  }
  
  /**
   * Get total stonks (currency)
   */
  getStonks(): number {
    return this.state.totalStonks;
  }
  
  /**
   * Add stonks (from tricks, level completion, etc.)
   */
  addStonks(amount: number): void {
    this.state.totalStonks += amount;
    this.state.lifetimeStonks += amount;
    this.save();
  }
  
  /**
   * Spend stonks (returns false if not enough)
   */
  spendStonks(amount: number): boolean {
    if (this.state.totalStonks < amount) return false;
    this.state.totalStonks -= amount;
    this.save();
    return true;
  }
  
  /**
   * Get upgrade level
   */
  getUpgradeLevel(upgrade: keyof PlayerUpgrades): number {
    return this.state.upgrades[upgrade];
  }
  
  /**
   * Get upgrade effect value
   */
  getUpgradeEffect(upgrade: keyof PlayerUpgrades): number {
    const level = this.state.upgrades[upgrade];
    return UPGRADE_EFFECTS[upgrade][level];
  }
  
  /**
   * Get cost for next upgrade level
   */
  getUpgradeCost(upgrade: keyof PlayerUpgrades): number | null {
    const level = this.state.upgrades[upgrade];
    if (level >= 5) return null; // Max level
    return UPGRADE_COSTS[upgrade][level];
  }
  
  /**
   * Purchase upgrade (returns false if can't afford or max level)
   */
  purchaseUpgrade(upgrade: keyof PlayerUpgrades): boolean {
    const cost = this.getUpgradeCost(upgrade);
    if (cost === null) return false;
    if (!this.spendStonks(cost)) return false;
    
    this.state.upgrades[upgrade]++;
    this.save();
    return true;
  }
  
  /**
   * Check if level is unlocked
   */
  isLevelUnlocked(levelId: string): boolean {
    return this.state.levelProgress[levelId]?.unlocked ?? false;
  }
  
  /**
   * Check if level is completed
   */
  isLevelCompleted(levelId: string): boolean {
    return this.state.levelProgress[levelId]?.completed ?? false;
  }
  
  /**
   * Unlock a level
   */
  unlockLevel(levelId: string): void {
    if (!this.state.levelProgress[levelId]) {
      this.state.levelProgress[levelId] = {
        unlocked: true,
        completed: false,
        bestScore: 0,
        bestTime: 0,
        stonksEarned: 0,
        checkpointReached: -1
      };
    } else {
      this.state.levelProgress[levelId].unlocked = true;
    }
    this.save();
  }
  
  /**
   * Complete a level and unlock next
   */
  completeLevel(levelId: string, score: number, time: number, stonksEarned: number, nextLevelId?: string): void {
    if (!this.state.levelProgress[levelId]) {
      this.state.levelProgress[levelId] = {
        unlocked: true,
        completed: false,
        bestScore: 0,
        bestTime: 0,
        stonksEarned: 0,
        checkpointReached: -1
      };
    }
    
    const progress = this.state.levelProgress[levelId];
    progress.completed = true;
    
    if (score > progress.bestScore) {
      progress.bestScore = score;
    }
    if (time < progress.bestTime || progress.bestTime === 0) {
      progress.bestTime = time;
    }
    progress.stonksEarned += stonksEarned;
    
    // Unlock next level
    if (nextLevelId) {
      this.unlockLevel(nextLevelId);
    }
    
    this.save();
  }
  
  /**
   * Save checkpoint progress
   */
  setCheckpoint(levelId: string, checkpointIndex: number): void {
    if (!this.state.levelProgress[levelId]) {
      this.state.levelProgress[levelId] = {
        unlocked: true,
        completed: false,
        bestScore: 0,
        bestTime: 0,
        stonksEarned: 0,
        checkpointReached: checkpointIndex
      };
    } else {
      const current = this.state.levelProgress[levelId].checkpointReached;
      if (checkpointIndex > current) {
        this.state.levelProgress[levelId].checkpointReached = checkpointIndex;
      }
    }
    this.save();
  }
  
  /**
   * Get last checkpoint for level
   */
  getCheckpoint(levelId: string): number {
    return this.state.levelProgress[levelId]?.checkpointReached ?? -1;
  }
  
  /**
   * Set a story flag (for branching narrative)
   */
  setFlag(flag: string, value: boolean = true): void {
    this.state.storyFlags[flag] = value;
    this.save();
  }
  
  /**
   * Check a story flag
   */
  getFlag(flag: string): boolean {
    return this.state.storyFlags[flag] ?? false;
  }
  
  /**
   * Set current level (for continue)
   */
  setCurrentLevel(levelId: string): void {
    this.state.currentLevel = levelId;
    this.save();
  }
  
  /**
   * Get current level
   */
  getCurrentLevel(): string {
    return this.state.currentLevel;
  }
}

// Export singleton
export const storyProgress = new StoryProgressManager();
