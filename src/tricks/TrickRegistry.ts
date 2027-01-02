/**
 * Trick Registry
 * Defines all tricks in the game
 */

export type TrickType = 'flip' | 'grab' | 'grind' | 'manual' | 'special';

export interface TrickDefinition {
  id: string;
  name: string;
  displayName: string;
  type: TrickType;
  basePoints: number;
  duration: number; // ms
  difficulty: number;
}

// All tricks in the game
const tricks: TrickDefinition[] = [
  // Flip tricks
  { id: 'kickflip', name: 'kickflip', displayName: 'Bull Flip', type: 'flip', basePoints: 100, duration: 400, difficulty: 1 },
  { id: 'heelflip', name: 'heelflip', displayName: 'Bear Flip', type: 'flip', basePoints: 100, duration: 400, difficulty: 1 },
  { id: 'pop_shove', name: 'pop_shove', displayName: 'Pump', type: 'flip', basePoints: 100, duration: 350, difficulty: 1 },
  { id: 'fs_shove', name: 'fs_shove', displayName: 'Pump and Dump', type: 'flip', basePoints: 500, duration: 350, difficulty: 1 },
  { id: '360_flip', name: '360_flip', displayName: 'Stock Split 360', type: 'flip', basePoints: 600, duration: 500, difficulty: 2 },
  { id: 'hardflip', name: 'hardflip', displayName: 'Hard Fork', type: 'flip', basePoints: 300, duration: 450, difficulty: 2 },
  { id: 'varial_flip', name: 'varial_flip', displayName: 'Stock Split', type: 'flip', basePoints: 300, duration: 420, difficulty: 2 },
  { id: 'impossible', name: 'impossible', displayName: 'Moonshot', type: 'flip', basePoints: 150, duration: 480, difficulty: 2 },
  
  { id: 'varial_heel', name: 'varial_heel', displayName: 'Reverse Split', type: 'flip', basePoints: 300, duration: 420, difficulty: 2 },
  { id: 'double_kick', name: 'double_kick', displayName: 'Double Bull Flip', type: 'flip', basePoints: 500, duration: 560, difficulty: 2 },
  { id: 'double_heel', name: 'double_heel', displayName: 'Double Bear Flip', type: 'flip', basePoints: 500, duration: 560, difficulty: 2 },
  { id: 'double_impossible', name: 'double_impossible', displayName: 'Double Moonshot', type: 'flip', basePoints: 700, duration: 640, difficulty: 3 },

  // Chair-specific flips
  { id: 'swivel_flip', name: 'swivel_flip', displayName: 'Short Squeeze', type: 'flip', basePoints: 300, duration: 400, difficulty: 1 },
  { id: 'caster_kick', name: 'caster_kick', displayName: 'Rug Pull', type: 'flip', basePoints: 600, duration: 380, difficulty: 1 },
  { id: 'armrest_spin', name: 'armrest_spin', displayName: 'Gamma Squeeze', type: 'flip', basePoints: 600, duration: 450, difficulty: 2 },
  
  // Grab tricks
  { id: 'melon', name: 'melon', displayName: 'Bag Hold', type: 'grab', basePoints: 300, duration: 0, difficulty: 1 },
  { id: 'indy', name: 'indy', displayName: 'HODL', type: 'grab', basePoints: 300, duration: 0, difficulty: 1 },
  { id: 'nosegrab', name: 'nosegrab', displayName: 'Buy the Top', type: 'grab', basePoints: 300, duration: 0, difficulty: 1 },
  { id: 'tailgrab', name: 'tailgrab', displayName: 'Buy the Dip', type: 'grab', basePoints: 300, duration: 0, difficulty: 1 },
  { id: 'benihana', name: 'benihana', displayName: 'Dark Pool', type: 'grab', basePoints: 400, duration: 0, difficulty: 2 },
  { id: 'madonna', name: 'madonna', displayName: 'Green Candle', type: 'grab', basePoints: 400, duration: 0, difficulty: 2 },
  { id: 'airwalk', name: 'airwalk', displayName: 'Touch Grass', type: 'grab', basePoints: 400, duration: 0, difficulty: 2 },
  
  // Chair-specific grabs
  { id: 'coffee_mug', name: 'coffee_mug', displayName: 'Tendies', type: 'grab', basePoints: 350, duration: 0, difficulty: 1 },
  { id: 'keyboard_clutch', name: 'keyboard_clutch', displayName: 'Heavy Bags', type: 'grab', basePoints: 450, duration: 0, difficulty: 1 },
  { id: 'monitor_hug', name: 'monitor_hug', displayName: 'Diamond Hands', type: 'grab', basePoints: 450, duration: 0, difficulty: 2 },
  
  // Grind tricks
  { id: '50_50', name: '50_50', displayName: 'HODL the Line', type: 'grind', basePoints: 100, duration: 0, difficulty: 1 },
  { id: 'nosegrind', name: 'nosegrind', displayName: 'Front Run', type: 'grind', basePoints: 100, duration: 0, difficulty: 1 },
  { id: 'tailslide', name: 'tailslide', displayName: 'Exit Liquidity', type: 'grind', basePoints: 150, duration: 0, difficulty: 1 },
  { id: 'smith', name: 'smith', displayName: 'Margin Grind', type: 'grind', basePoints: 200, duration: 0, difficulty: 2 },
  { id: 'feeble', name: 'feeble', displayName: 'Soft Landing', type: 'grind', basePoints: 200, duration: 0, difficulty: 2 },
  { id: 'crooked', name: 'crooked', displayName: 'Crooked Books', type: 'grind', basePoints: 200, duration: 0, difficulty: 2 },
  { id: 'bluntslide', name: 'bluntslide', displayName: 'Down Bad', type: 'grind', basePoints: 250, duration: 0, difficulty: 2 },
  { id: 'boardslide', name: 'boardslide', displayName: 'Crab Market', type: 'grind', basePoints: 150, duration: 0, difficulty: 1 },
  
  { id: 'noseslide', name: 'noseslide', displayName: 'Side Hustle', type: 'grind', basePoints: 150, duration: 0, difficulty: 1 },
  { id: 'five_o', name: 'five_o', displayName: 'Tail Risk', type: 'grind', basePoints: 100, duration: 0, difficulty: 1 },
  { id: 'overcrook', name: 'overcrook', displayName: 'Stop Loss', type: 'grind', basePoints: 200, duration: 0, difficulty: 2 },

  // Balance tricks, entered from a manual (MoveList.FLATLAND)
  { id: 'bounce_rate', name: 'bounce_rate', displayName: 'Dead Cat Bounce', type: 'manual', basePoints: 500, duration: 0, difficulty: 2 },
  { id: 'wraparound', name: 'wraparound', displayName: 'The Flippening', type: 'manual', basePoints: 500, duration: 0, difficulty: 2 },
  { id: 'bottom_line', name: 'bottom_line', displayName: 'Is This the Bottom?', type: 'manual', basePoints: 750, duration: 0, difficulty: 3 },
  { id: 'recliner', name: 'recliner', displayName: 'Passive Income', type: 'manual', basePoints: 500, duration: 0, difficulty: 2 },
  { id: 'standup', name: 'standup', displayName: 'Ape Strong', type: 'manual', basePoints: 500, duration: 0, difficulty: 2 },
  { id: 'backrest_stall', name: 'backrest_stall', displayName: 'Gas Fees', type: 'manual', basePoints: 600, duration: 0, difficulty: 2 },
  { id: 'side_letter', name: 'side_letter', displayName: 'Sidechain', type: 'manual', basePoints: 600, duration: 0, difficulty: 2 },
  { id: 'hot_desk', name: 'hot_desk', displayName: 'Hot Wallet', type: 'manual', basePoints: 600, duration: 0, difficulty: 2 },
  { id: 'one_foot_out', name: 'one_foot_out', displayName: 'Paper Hands', type: 'manual', basePoints: 550, duration: 0, difficulty: 2 },

  // Manual tricks
  { id: 'manual', name: 'manual', displayName: 'Buy and HODL', type: 'manual', basePoints: 100, duration: 0, difficulty: 1 },
  { id: 'nose_manual', name: 'nose_manual', displayName: 'All In', type: 'manual', basePoints: 100, duration: 0, difficulty: 1 },
  
  // Special tricks
  { id: 'quarterly_report', name: 'quarterly_report', displayName: 'Stonks Only Go Up', type: 'special', basePoints: 5000, duration: 800, difficulty: 3 },
  { id: 'golden_parachute', name: 'golden_parachute', displayName: 'Golden Parachute', type: 'special', basePoints: 4000, duration: 700, difficulty: 3 },
  { id: 'hostile_takeover', name: 'hostile_takeover', displayName: 'Hostile Takeover', type: 'special', basePoints: 4500, duration: 750, difficulty: 3 },
  { id: 'pink_slip', name: 'pink_slip', displayName: 'Wen Moon', type: 'special', basePoints: 3000, duration: 500, difficulty: 3 },
  { id: 'insider_trade', name: 'insider_trade', displayName: 'Insider Trade', type: 'special', basePoints: 4000, duration: 0, difficulty: 3 },
];

// Create lookup map
const trickMap = new Map<string, TrickDefinition>();
for (const trick of tricks) {
  trickMap.set(trick.id, trick);
}

export const TrickRegistry = {
  get(id: string): TrickDefinition | undefined {
    return trickMap.get(id);
  },
  
  getAll(): TrickDefinition[] {
    return [...tricks];
  },
  
  getByType(type: TrickType): TrickDefinition[] {
    return tricks.filter(t => t.type === type);
  }
};
