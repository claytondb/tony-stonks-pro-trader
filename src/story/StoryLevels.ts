/**
 * Story Mode Levels
 * The epic tale of Tony Stonks escaping the SEC
 */

import { LevelData } from '../levels/LevelData';

export interface StoryCheckpoint {
  position: [number, number, number];
  rotation: number;
  name: string;
  dialogue?: string[];
}

export interface StoryLevelData extends LevelData {
  storyOrder: number;
  nextLevel?: string;
  checkpoints: StoryCheckpoint[];
  hasChaseMechanic?: boolean;
  chaseSpeed?: number;
}

const LEVEL_1_OFFICE: StoryLevelData = {
  id: 'story_1_office',
  chapter: 1,
  storyOrder: 1,
  nextLevel: 'story_2_stairwell',
  name: 'Office Escape',
  subtitle: 'The Day Everything Changed',
  description: 'SEC agents have stormed the building! Grab your office chair and GET OUT!',
  
  // Indoor environment — no sky visible, fluorescent lights, carpet floor
  skyColor: '#111111',
  skyColorTop: '#111111',
  skyColorBottom: '#1a1a1a',
  fogColor: '#2a2a2e',
  fogNear: 100,
  fogFar: 350,
  ambientLight: 1.5,
  sunIntensity: 0,
  
  // A 64 m indoor floorplate, not the old 400 m one. The old level put the spawn
  // 150 m from the nearest rail INSIDE a 50x50x22 m cubicle block — the chair was
  // depenetrated straight down through the carpet and the whole probe run was a
  // 26-second fall (median speed 0.0, 100% dead). Everything now sits inside one
  // lap of the combo clock.
  groundSize: 64,
  groundColor: '#8B8B8B',  // Medium gray carpet

  spawnPoint: {
    position: [-6.2, 0.5, -8.6],  // the Cubicle Chaos spawn: facing the long rail across the atrium
    rotation: 60
  },

  bounds: {
    minX: -49,
    maxX: 49,
    minZ: -23,
    maxZ: 23
  },

  checkpoints: [
    {
      position: [8, 4.9, 20.5],
      rotation: 0,
      name: 'Reached the stairwell',
      dialogue: ['TONY: There\'s the stairs! Line goes down, stonks go up!']
    }
  ],

  // Built by src/world/OfficeLevel.ts — the same building as Cubicle Chaos (see Game.isOfficeLevel).

  collectibles: [
    { type: 'document', position: [-6, 1.2, -14], value: 200 },
    { type: 'document', position: [6, 1.2, 14], value: 200 },
    { type: 'document', position: [0, 1.2, -20], value: 500 },
    { type: 'money', position: [-16, 1.2, 0], value: 1000 },
    { type: 'money', position: [16, 1.2, 0], value: 1000 },
    { type: 'special', position: [0, 1.6, 20], value: 2500 },
  ],
  
  goals: [
    { type: 'escape', target: 1, description: 'Reach the stairwell!', reward: 2000 },
    { type: 'score', target: 5000, description: 'Score 5,000 stonks', reward: 1000 },
    { type: 'grind', target: 3, description: 'Grind 3 desk rails', reward: 750 },
    { type: 'collect', target: 3, description: 'Grab the shredded documents', reward: 1500 },
  ],
  
  timeLimit: 120,
  
  introDialogue: [
    'BREAKING NEWS: SEC RAIDS STONKS CAPITAL!',
    'SEC AGENT: Freeze! Tony Stonks, you\'re under arrest for market manipulation!',
    'TONY: Not today! *jumps on office chair* YOLO! 🚀',
    '🎯 OBJECTIVE: Escape the office!'
  ],
  
  outroDialogue: [
    'TONY: Made it to the stairs! Still HODLing. But I can hear them behind me...',
    'SEC AGENT: He\'s heading down! It\'s a sell-off! All units to the stairwell!'
  ]
};

const LEVEL_2_STAIRWELL: StoryLevelData = {
  id: 'story_2_stairwell',
  chapter: 1,
  storyOrder: 2,
  nextLevel: 'story_3_lobby',
  name: 'Stairwell Descent',
  subtitle: '50 Floors of Freedom',
  description: 'Grind your way down 50 floors of stair rails!',
  
  skyColor: '#333340',
  skyColorTop: '#1a1a25',
  skyColorBottom: '#404050',
  fogColor: '#2a2a35',
  fogNear: 10,
  fogFar: 50,
  ambientLight: 0.4,
  sunIntensity: 0.2,
  
  // The old level was a 50-floor helix: rails at y = 50 down to y = 0 on a 40 m
  // floorplate. GrindSystem registers every rail at y = 0.80 whatever the author
  // wrote, so those fifty floors of handrail were all stacked on the ground floor
  // and the "descent" was the chair falling past them. The descent is now told by
  // the fiction and the props; the skating is a tight service core you can hold a
  // line in — 48 m across, lanes at 6 m so the walls are never more than a second
  // away.
  groundSize: 52,
  groundColor: '#444455',

  spawnPoint: {
    position: [-4.1, 19.0, -15.5],   // StairwellLevel.STAIR_SPAWN: the top landing, facing down flight 1
    rotation: 0
  },

  bounds: {
    minX: -7,
    maxX: 7,
    minZ: -19,
    maxZ: 19
  },

  checkpoints: [],  // No checkpoints - it's one continuous descent

  // Built by src/world/StairwellLevel.ts: eight stacked switchback flights, 18.4 m of descent.

  goals: [
    { type: 'escape', target: 1, description: 'Reach the lobby!', reward: 2500 },
    { type: 'score', target: 10000, description: 'Score 10,000 stonks', reward: 1500 },
    { type: 'grind', target: 5, description: 'Grind 5 stair rails', reward: 1000 },
    { type: 'time', target: 60, description: 'Finish in under 60 seconds', reward: 2000 },
  ],
  
  timeLimit: 90,
  
  introDialogue: [
    'TONY: Down 50 floors... I\'ve had worse Mondays. This is just a healthy correction!',
    'TONY: Somebody has to buy this dip!'
  ]
};

const LEVEL_3_LOBBY: StoryLevelData = {
  id: 'story_3_lobby',
  chapter: 1,
  storyOrder: 3,
  nextLevel: 'story_4_highway',
  name: 'Lobby Showdown',
  subtitle: 'The Great Escape',
  description: 'The grand lobby is crawling with security. Crash through the glass doors to freedom!',
  
  skyColor: '#87ceeb',
  skyColorTop: '#5a9fd4',
  skyColorBottom: '#b8d4e8',
  fogColor: '#c0c0c0',
  fogNear: 30,
  fogFar: 100,
  ambientLight: 0.7,
  sunIntensity: 1.0,

  // Built by src/world/LobbyLevel.ts: the tower's ground floor, upper lobby to front doors.
  groundSize: 64,
  groundColor: '#d4c4a8',  // Marble floor

  spawnPoint: {
    position: [0, 3.0, -27],
    rotation: 0
  },

  bounds: {
    minX: -22,
    maxX: 22,
    minZ: -32,
    maxZ: 41
  },

  checkpoints: [
    {
      position: [0, 0.6, 35.5],
      rotation: 0,
      name: 'Escaped the building!',
      dialogue: [
        'TONY: FREEDOM! I haven\'t sold and I haven\'t been caught. Same thing!',
        'SEC AGENT: *into radio* Subject is heading to the highway!'
      ]
    }
  ],


  goals: [
    { type: 'escape', target: 1, description: 'Crash through the front doors!', reward: 3000 },
    { type: 'score', target: 15000, description: 'Score 15,000 stonks', reward: 2000 },
    { type: 'combo', target: 5000, description: 'Land a 5,000 point combo', reward: 1500 },
    { type: 'grind', target: 5, description: 'Grind the reception desk', reward: 1000 },
  ],
  
  timeLimit: 150,
  
  introDialogue: [
    'TONY: The lobby! Two more weeks and I\'d have OWNED this lobby!',
    'SECURITY: Stop that man! He\'s on a... chair?!',
    'TONY: Apes strong together! Chair stronger alone!'
  ]
};

const LEVEL_4_HIGHWAY: StoryLevelData = {
  id: 'story_4_highway',
  chapter: 2,
  storyOrder: 4,
  nextLevel: 'story_5_home',
  name: 'Highway Havoc',
  subtitle: 'Rush Hour Rumble',
  description: 'Weave through traffic on your office chair! Don\'t get flattened!',
  
  skyColor: '#87ceeb',
  skyColorTop: '#4a90d9',
  skyColorBottom: '#c8e0f4',
  fogColor: '#888888',
  fogNear: 50,
  fogFar: 200,
  ambientLight: 0.8,
  sunIntensity: 1.2,

  // Built by src/world/HighwayLevel.ts: a jammed expressway, out of town along +z to exit 42.
  groundSize: 150,
  groundColor: '#333333',  // Asphalt

  spawnPoint: {
    position: [-16, 0.6, -64],
    rotation: 0
  },

  bounds: {
    minX: -21,
    maxX: 21,
    minZ: -74,
    maxZ: 82
  },

  checkpoints: [
    {
      position: [-7.4, 0.6, -8],
      rotation: 0,
      name: 'Halfway across!',
      dialogue: ['TONY: Roadworks! That dip is ON SALE!']
    },
    {
      position: [-16, 0.6, 78],
      rotation: 0,
      name: 'Made it to the suburbs!',
      dialogue: ['TONY: Home is just round the corner. Assuming I still own it...']
    }
  ],


  goals: [
    { type: 'escape', target: 1, description: 'Make it to the suburbs!', reward: 3500 },
    { type: 'score', target: 20000, description: 'Score 20,000 stonks', reward: 2500 },
    { type: 'grind', target: 10, description: 'Grind the highway barriers', reward: 2000 },
    { type: 'time', target: 90, description: 'Finish in under 90 seconds', reward: 3000 },
  ],
  
  timeLimit: 180,
  
  introDialogue: [
    'TONY: The highway! No brakes on the hype train!',
    '📻 RADIO: Traffic backed up due to a... chair chase?!',
    'TONY: Just need to get home and grab my bags. I\'m still holding all of them!'
  ]
};

const LEVEL_5_HOME: StoryLevelData = {
  id: 'story_5_home',
  chapter: 2,
  storyOrder: 5,
  nextLevel: 'story_6_forest',
  name: 'Home Sweet Home... Not',
  subtitle: 'Nowhere to Run',
  description: 'Your house is surrounded by FBI! Grab what you can and escape through the back!',
  
  skyColor: '#ff9966',
  skyColorTop: '#ff6b35',
  skyColorBottom: '#ffb347',
  fogColor: '#ffaa77',
  fogNear: 40,
  fogFar: 120,
  ambientLight: 0.6,
  sunIntensity: 0.9,

  // Built by src/world/HomeLevel.ts: Tony's street, his house, the drained pool behind it, the hole in the fence.
  groundSize: 64,
  groundColor: '#4a7c29',  // Grass

  spawnPoint: {
    position: [-12, 0.6, -28.5],
    rotation: 0
  },

  bounds: {
    minX: -31,
    maxX: 31,
    minZ: -33,
    maxZ: 36
  },

  checkpoints: [
    {
      position: [0, 2.4, 33.6],
      rotation: 0,
      name: 'Into the forest!',
      dialogue: ['TONY: The forest behind the house - bear market, my favourite!']
    }
  ],


  goals: [
    { type: 'escape', target: 1, description: 'Escape into the forest!', reward: 2500 },
    { type: 'score', target: 10000, description: 'Score 10,000 stonks', reward: 1500 },
    { type: 'time', target: 45, description: 'Get out in under 45 seconds', reward: 2000 },
  ],
  
  timeLimit: 90,
  
  introDialogue: [
    'TONY: Home sweet-- wait, is that the FBI?!',
    'FBI AGENT: Tony Stonks! Come out with your hands up!',
    'TONY: These hands? These are DIAMOND HANDS! They don\'t go up!',
    'TONY: Exit strategy: backyard, fence, forest. Wen moon? Now moon!'
  ]
};

const LEVEL_6_FOREST: StoryLevelData = {
  id: 'story_6_forest',
  chapter: 2,
  storyOrder: 6,
  nextLevel: 'story_7_trainyard',
  name: 'Forest Chase',
  subtitle: 'Lost in the Woods',
  description: 'Agents are right behind you! Use tricks for speed boosts to outrun them!',
  
  hasChaseMechanic: true,
  chaseSpeed: 8,  // Agents catch up at 8 units/sec if you're slow
  
  skyColor: '#2d4a2d',
  skyColorTop: '#1a3a1a',
  skyColorBottom: '#4a6a4a',
  fogColor: '#3a5a3a',
  fogNear: 15,
  fogFar: 60,
  ambientLight: 0.4,
  sunIntensity: 0.5,

  // Built by src/world/ForestLevel.ts: a wooded valley, Tony's fence to the railway's.
  groundSize: 110,
  groundColor: '#3a5a3a',  // Forest floor

  spawnPoint: {
    position: [0, 6.0, -45],
    rotation: -20
  },

  bounds: {
    minX: -34,
    maxX: 34,
    minZ: -50,
    maxZ: 58
  },

  checkpoints: [
    {
      position: [-8, 3.8, 9],
      rotation: 0,
      name: 'Halfway through!',
      dialogue: ['TONY: They\'re falling behind! Paper hands, the lot of them!']
    },
    {
      position: [0, 3.2, 53],
      rotation: 0,
      name: 'Lost them in the woods!',
      dialogue: [
        'TONY: *panting* I think... I lost them! First thing I\'ve lost on purpose!',
        'TONY: Wait, is that a train yard up ahead?'
      ]
    }
  ],


  goals: [
    { type: 'escape', target: 1, description: 'Escape through the forest!', reward: 4000 },
    { type: 'score', target: 25000, description: 'Score 25,000 stonks', reward: 3000 },
    { type: 'grind', target: 5, description: 'Grind 5 fallen logs', reward: 2000 },
    { type: 'combo', target: 8000, description: 'Land an 8,000 point combo', reward: 2500 },
  ],
  
  timeLimit: 120,
  
  introDialogue: [
    'TONY: Into the forest! I was told to touch grass!',
    'FBI AGENT: Don\'t let him escape! He is NOT a financial advisor!',
    'TONY: Tricks give me speed boosts. Past performance DOES guarantee future results!'
  ]
};

const LEVEL_7_TRAINYARD: StoryLevelData = {
  id: 'story_7_trainyard',
  chapter: 3,
  storyOrder: 7,
  nextLevel: 'story_8_rooftops',
  name: 'Train Yard Takeoff',
  subtitle: 'End of the Line',
  description: 'Navigate the abandoned train yard. Grind the rails to catch a departing freight train!',
  
  skyColor: '#2c3e50',
  skyColorTop: '#1a252f',
  skyColorBottom: '#34495e',
  fogColor: '#3d566e',
  fogNear: 30,
  fogFar: 100,
  ambientLight: 0.35,
  sunIntensity: 0.4,

  // Built by src/world/TrainyardLevel.ts: seven roads of freight, a dock, a crane, and a train about to go.
  groundSize: 92,
  groundColor: '#3a3a3a',  // Gravel

  spawnPoint: {
    position: [4.6, 1.05, -38],
    rotation: 0
  },

  bounds: {
    minX: -38,
    maxX: 38,
    minZ: -44,
    maxZ: 44
  },

  checkpoints: [
    {
      position: [0, 2.6, 7],
      rotation: 0,
      name: 'Past the yard office',
      dialogue: ['TONY: The hype train is leaving the station!']
    },
    {
      position: [-32, 2.2, 15],
      rotation: 0,
      name: 'Caught the train!',
      dialogue: [
        'TONY: Made it! Got on early for once in my life!',
        'TONY: Wait, is this thing going to the moon or to Cleveland?'
      ]
    }
  ],


  goals: [
    { type: 'escape', target: 1, description: 'Catch the freight train!', reward: 5000 },
    { type: 'score', target: 30000, description: 'Score 30,000 stonks', reward: 4000 },
    { type: 'grind', target: 15, description: 'Grind 15 railroad tracks', reward: 3000 },
    { type: 'combo', target: 12000, description: 'Land a 12,000 point combo', reward: 3500 },
  ],
  
  timeLimit: 180,
  
  introDialogue: [
    'TONY: An old train yard! Perfect place to lose them. I\'ve lost everything else.',
    'TONY: Wait... is that freight train starting to move?',
    'TONY: If I can catch it, I\'m not exit liquidity. I\'m just exiting!'
  ]
};


const LEVEL_8_ROOFTOPS: StoryLevelData = {
  id: 'story_8_rooftops',
  chapter: 3,
  storyOrder: 8,
  nextLevel: 'story_9_finale',
  name: 'Rooftop Run',
  subtitle: 'Sky High Stakes',
  description: 'The train dropped you in the city. Escape across the rooftops to the helipad!',
  
  skyColor: '#1a1a2e',
  skyColorTop: '#0a0a15',
  skyColorBottom: '#2a2a4e',
  fogColor: '#1a1a2e',
  fogNear: 40,
  fogFar: 150,
  ambientLight: 0.3,
  sunIntensity: 0.2,

  // Built by src/world/RooftopLevel.ts: six roofs at five heights, a low roof between, the helipad in the corner.
  groundSize: 88,
  groundColor: '#333333',

  spawnPoint: {
    position: [-3, 3.7, -37],
    rotation: 0
  },

  bounds: {
    minX: -38,
    maxX: 38,
    minZ: -42,
    maxZ: 42
  },

  checkpoints: [
    {
      position: [1, 3, 0],
      rotation: 0,
      name: 'Halfway across!',
      dialogue: ['TONY: I can see the helipad! We are SO back!']
    },
    {
      position: [20, 3.6, 30],
      rotation: 0,
      name: 'Reached the helipad!',
      dialogue: [
        'TONY: The helicopter! Lambos are for people with driving licences!',
        'PILOT: Can\'t hold here! Meet me at the end of the pier!'
      ]
    }
  ],


  goals: [
    { type: 'escape', target: 1, description: 'Reach the helipad!', reward: 6000 },
    { type: 'score', target: 40000, description: 'Score 40,000 stonks', reward: 5000 },
    { type: 'grind', target: 10, description: 'Grind 10 rooftop rails', reward: 3500 },
    { type: 'combo', target: 15000, description: 'Land a 15,000 point combo', reward: 4000 },
  ],
  
  timeLimit: 200,
  
  introDialogue: [
    'TONY: New all-time high! And the helicopter is on that far building!',
    'TONY: Only way is up! Technically also down. Mostly up!',
    'PILOT: *radio* Mr. Stonks, hurry! Do not buy this dip! It is nine storeys!'
  ]
};

const LEVEL_9_FINALE: StoryLevelData = {
  id: 'story_9_finale',
  chapter: 3,
  storyOrder: 9,
  name: 'The Great Escape',
  subtitle: 'Freedom at Last',
  description: 'Pier 42, one way, into the sunset. Make it to the helicopter before the SEC catches up!',
  
  hasChaseMechanic: true,
  chaseSpeed: 10,  // Faster chase in finale
  
  skyColor: '#ff6b35',
  skyColorTop: '#ff4500',
  skyColorBottom: '#ffa500',
  fogColor: '#ff8c42',
  fogNear: 40,
  fogFar: 120,
  ambientLight: 0.6,
  sunIntensity: 1.0,

  // Built by src/world/PierLevel.ts: Pier 42 at sunset, quay to helideck.
  groundSize: 150,
  groundColor: '#444444',

  spawnPoint: {
    position: [0, 0.7, -66],
    rotation: 0
  },

  bounds: {
    minX: -14,
    maxX: 14,
    minZ: -76,
    maxZ: 88
  },

  checkpoints: [
    {
      position: [-3.6, 1.6, 72.4],
      rotation: 0,
      name: 'FREEDOM!',
      dialogue: [
        'TONY: I DID IT! STONKS TO THE MOON!',
        'SEC AGENT: He got away... again. Did anyone else buy his coin?',
        'PILOT: Where to, Mr. Stonks?',
        'TONY: Somewhere with no extradition treaty... and tendies!',
        'EPILOGUE: Tony Stonks was never seen again...',
        '📈 ...but his legendary escape became a viral video,',
        '💰 ...and STONKS coin went up 10,000%.',
        '🏝️ THE END... ?'
      ]
    }
  ],


  goals: [
    { type: 'escape', target: 1, description: 'REACH THE HELICOPTER!', reward: 10000 },
    { type: 'score', target: 50000, description: 'Score 50,000 stonks (finale bonus!)', reward: 7500 },
    { type: 'combo', target: 20000, description: 'Land a LEGENDARY 20K combo!', reward: 5000 },
    { type: 'time', target: 60, description: 'Escape in under 60 seconds!', reward: 8000 },
  ],
  
  timeLimit: 120,
  
  introDialogue: [
    'PILOT: I couldn\'t stay on that roof! End of Pier 42, Mr. Stonks. They\'re right behind you!',
    'SEC AGENT: This is your last chance, Stonks! SELL!',
    'TONY: NEVER! I LIKE THE CHAIR! DIAMOND HANDS FOREVER! 💎🙌',
    'TONY: THIS IS NOT FINANCIAL ADVICE!'
  ]
};

// All story levels
export const STORY_LEVELS: StoryLevelData[] = [
  LEVEL_1_OFFICE,
  LEVEL_2_STAIRWELL,
  LEVEL_3_LOBBY,
  LEVEL_4_HIGHWAY,
  LEVEL_5_HOME,
  LEVEL_6_FOREST,
  LEVEL_7_TRAINYARD,
  LEVEL_8_ROOFTOPS,
  LEVEL_9_FINALE
];

// Get story level by ID
export function getStoryLevelById(id: string): StoryLevelData | undefined {
  return STORY_LEVELS.find(level => level.id === id);
}

// Get story levels by chapter
export function getStoryLevelsByChapter(chapter: number): StoryLevelData[] {
  return STORY_LEVELS.filter(level => level.chapter === chapter).sort((a, b) => a.storyOrder - b.storyOrder);
}

// Get next story level
export function getNextStoryLevel(currentId: string): StoryLevelData | undefined {
  const current = getStoryLevelById(currentId);
  if (!current?.nextLevel) return undefined;
  return getStoryLevelById(current.nextLevel);
}
