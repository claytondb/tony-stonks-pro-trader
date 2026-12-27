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
  { id: 'kickflip', name: 'kickflip', displayName: 'Bull Flip', type: 'flip', basePoints: 500, duration: 400, difficulty: 1 },
  { id: 'heelflip', name: 'heelflip', displayName: 'Bear Flip', type: 'flip', basePoints: 500, duration: 400, difficulty: 1 },
  { id: 'pop_shove', name: 'pop_shove', displayName: 'Swivel', type: 'flip', basePoints: 400, duration: 350, difficulty: 1 },
  { id: 'fs_shove', name: 'fs_shove', displayName: '360 Swivel', type: 'flip', basePoints: 400, duration: 350, difficulty: 1 },
  { id: '360_flip', name: '360_flip', displayName: 'Stock Split 360', type: 'flip', basePoints: 1000, duration: 500, difficulty: 2 },
  { id: 'hardflip', name: 'hardflip', displayName: 'Hard Fork', type: 'flip', basePoints: 800, duration: 450, difficulty: 2 },
  { id: 'varial_flip', name: 'varial_flip', displayName: 'Stock Split', type: 'flip', basePoints: 700, duration: 420, difficulty: 2 },
  { id: 'impossible', name: 'impossible', displayName: 'Moonshot', type: 'flip', basePoints: 900, duration: 480, difficulty: 2 },
  
  { id: 'varial_heel', name: 'varial_heel', displayName: 'Reverse Split', type: 'flip', basePoints: 700, duration: 420, difficulty: 2 },
  { id: 'double_kick', name: 'double_kick', displayName: 'Double Bull Flip', type: 'flip', basePoints: 1000, duration: 560, difficulty: 2 },
  { id: 'double_heel', name: 'double_heel', displayName: 'Double Bear Flip', type: 'flip', basePoints: 1000, duration: 560, difficulty: 2 },
  { id: 'double_impossible', name: 'double_impossible', displayName: 'Double Moonshot', type: 'flip', basePoints: 1500, duration: 640, difficulty: 3 },

  // Chair-specific flips
  { id: 'swivel_flip', name: 'swivel_flip', displayName: 'Short Squeeze', type: 'flip', basePoints: 600, duration: 400, difficulty: 1 },
  { id: 'caster_kick', name: 'caster_kick', displayName: 'Caster Kick', type: 'flip', basePoints: 550, duration: 380, difficulty: 1 },
  { id: 'armrest_spin', name: 'armrest_spin', displayName: 'Armrest Spin', type: 'flip', basePoints: 750, duration: 450, difficulty: 2 },
  
  // Grab tricks
  { id: 'melon', name: 'melon', displayName: 'Armrest Grab', type: 'grab', basePoints: 400, duration: 0, difficulty: 1 },
  { id: 'indy', name: 'indy', displayName: 'Seat Grab', type: 'grab', basePoints: 400, duration: 0, difficulty: 1 },
  { id: 'nosegrab', name: 'nosegrab', displayName: 'Headrest Grab', type: 'grab', basePoints: 450, duration: 0, difficulty: 1 },
  { id: 'tailgrab', name: 'tailgrab', displayName: 'Caster Clutch', type: 'grab', basePoints: 450, duration: 0, difficulty: 1 },
  { id: 'benihana', name: 'benihana', displayName: 'Under the Desk', type: 'grab', basePoints: 600, duration: 0, difficulty: 2 },
  { id: 'madonna', name: 'madonna', displayName: 'Corner Office', type: 'grab', basePoints: 700, duration: 0, difficulty: 2 },
  { id: 'airwalk', name: 'airwalk', displayName: 'Casual Friday', type: 'grab', basePoints: 800, duration: 0, difficulty: 2 },
  
  // Chair-specific grabs
  { id: 'coffee_mug', name: 'coffee_mug', displayName: 'Coffee Break', type: 'grab', basePoints: 500, duration: 0, difficulty: 1 },
  { id: 'keyboard_clutch', name: 'keyboard_clutch', displayName: 'Keyboard Clutch', type: 'grab', basePoints: 550, duration: 0, difficulty: 1 },
  { id: 'monitor_hug', name: 'monitor_hug', displayName: 'Monitor Hug', type: 'grab', basePoints: 600, duration: 0, difficulty: 2 },
  
  // Grind tricks
  { id: '50_50', name: '50_50', displayName: 'Base Grind', type: 'grind', basePoints: 300, duration: 0, difficulty: 1 },
  { id: 'nosegrind', name: 'nosegrind', displayName: 'Front Load', type: 'grind', basePoints: 400, duration: 0, difficulty: 1 },
  { id: 'tailslide', name: 'tailslide', displayName: 'Back Office Slide', type: 'grind', basePoints: 400, duration: 0, difficulty: 1 },
  { id: 'smith', name: 'smith', displayName: 'Margin Grind', type: 'grind', basePoints: 500, duration: 0, difficulty: 2 },
  { id: 'feeble', name: 'feeble', displayName: 'Soft Landing', type: 'grind', basePoints: 500, duration: 0, difficulty: 2 },
  { id: 'crooked', name: 'crooked', displayName: 'Crooked Books', type: 'grind', basePoints: 550, duration: 0, difficulty: 2 },
  { id: 'bluntslide', name: 'bluntslide', displayName: 'Blunt Memo', type: 'grind', basePoints: 600, duration: 0, difficulty: 2 },
  { id: 'boardslide', name: 'boardslide', displayName: 'Boardroom Slide', type: 'grind', basePoints: 350, duration: 0, difficulty: 1 },
  
  { id: 'noseslide', name: 'noseslide', displayName: 'Side Hustle', type: 'grind', basePoints: 400, duration: 0, difficulty: 1 },
  { id: 'five_o', name: 'five_o', displayName: 'Tail Risk', type: 'grind', basePoints: 400, duration: 0, difficulty: 1 },
  { id: 'overcrook', name: 'overcrook', displayName: 'Overhang', type: 'grind', basePoints: 550, duration: 0, difficulty: 2 },

  // Balance tricks, entered from a manual (MoveList.FLATLAND)
  { id: 'bounce_rate', name: 'bounce_rate', displayName: 'Bounce Rate', type: 'manual', basePoints: 500, duration: 0, difficulty: 2 },
  { id: 'wraparound', name: 'wraparound', displayName: 'Wraparound', type: 'manual', basePoints: 500, duration: 0, difficulty: 2 },
  { id: 'bottom_line', name: 'bottom_line', displayName: 'The Bottom Line', type: 'manual', basePoints: 750, duration: 0, difficulty: 3 },
  { id: 'recliner', name: 'recliner', displayName: 'Recliner', type: 'manual', basePoints: 500, duration: 0, difficulty: 2 },
  { id: 'standup', name: 'standup', displayName: 'Stand-Up Meeting', type: 'manual', basePoints: 500, duration: 0, difficulty: 2 },
  { id: 'backrest_stall', name: 'backrest_stall', displayName: 'Backrest Stall', type: 'manual', basePoints: 600, duration: 0, difficulty: 2 },
  { id: 'side_letter', name: 'side_letter', displayName: 'Side Letter', type: 'manual', basePoints: 600, duration: 0, difficulty: 2 },
  { id: 'hot_desk', name: 'hot_desk', displayName: 'Hot Desk', type: 'manual', basePoints: 600, duration: 0, difficulty: 2 },
  { id: 'one_foot_out', name: 'one_foot_out', displayName: 'One Foot Out the Door', type: 'manual', basePoints: 550, duration: 0, difficulty: 2 },

  // Manual tricks
  { id: 'manual', name: 'manual', displayName: 'Lean Back', type: 'manual', basePoints: 200, duration: 0, difficulty: 1 },
  { id: 'nose_manual', name: 'nose_manual', displayName: 'Lean In', type: 'manual', basePoints: 250, duration: 0, difficulty: 1 },
  
  // Special tricks
  { id: 'quarterly_report', name: 'quarterly_report', displayName: 'The Quarterly Report', type: 'special', basePoints: 5000, duration: 800, difficulty: 3 },
  { id: 'golden_parachute', name: 'golden_parachute', displayName: 'Golden Parachute', type: 'special', basePoints: 4000, duration: 700, difficulty: 3 },
  { id: 'hostile_takeover', name: 'hostile_takeover', displayName: 'Hostile Takeover', type: 'special', basePoints: 4500, duration: 750, difficulty: 3 },
  { id: 'pink_slip', name: 'pink_slip', displayName: 'Pink Slip', type: 'special', basePoints: 3000, duration: 500, difficulty: 3 },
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
