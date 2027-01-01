# Tony Stonks Pro Trader 🪑💨

A Tony Hawk-style skating game featuring a burned-out office worker escaping financial crimes investigators on a rolling office chair.

**Play now:** [https://claytondb.github.io/tony-stonks-pro-trader/](https://claytondb.github.io/tony-stonks-pro-trader/)

## 🎮 Controls

| Key | Action |
|-----|--------|
| **W** | Push. He keeps pushing by himself (Options > Controls > Keep pushing, to turn that off) |
| **S** | Brake |
| **A/D** | Steer; balance on a grind; drift along the wall in a vert air (transfer) |
| **Space** | Ollie (hold to charge); Wallie off a wall |
| **E** | Grind (near a rail or ledge) — or **Wallride** in the air beside a wall |
| **Q** | Flip trick (+ W/A/S/D for the variant) |
| **R** | Grab trick (hold) |
| **Z/C** | Spin |
| **F** | Revert (landing from a transition) |
| **W then S** | Manual (W/S to balance) |
| **A, D then Q** (and others, see Controls) | Special (meter full) |
| **Escape** | Pause |

### Grinding and wallriding
- Ride alongside a rail, ledge, planter or coping and hold **E** to lock on; **A/D** balance, **Space** pops off.
- Jump beside a wall and hold **E** to ride it; **Space** for a Wallie.
- Flying nose-first at a wall, tap **Space** just before it for a **Wallplant** (kick off, back the way you came).
- Go straight up a quarter pipe and press **E** at the lip for an **Axle Stall**; let go to drop back in.

### Combos
Chain tricks together without landing to build multipliers. Land clean to bank your points!

## ✨ Current Features

### Gameplay
- **Full trick system** - 40+ tricks including flips, grabs, spins, grinds, manuals
- **Combo system** - Chain tricks for multipliers, land to bank points
- **Grind system** - Snap-to-rail mechanics with balance meter
- **Special meter** - Build up for bonus scoring
- **Skate park** - Rails, ramps, quarter pipes, fun boxes

### Presentation  
- **Title screen** with animated logo
- **Main menu** - Story, Free Skate, Upgrades, Floor planner, Options
- **Free Skate** - Cubicle Chaos, Parking Lot Panic, Street Smart, every story place once the story has reached it, and every floor built in the planner
- **Floor planner** - build a floor out of 54 pieces on one of three empty sites, in the game itself, and ride it with goals and a clock; a whole floor fits in a line of text to send to somebody (`src/park/`)
- **Upgrades** - stonks from any run buy five parts for the chair, five steps each (`src/ui/Shop.ts`)
- **Story** - nine levels: office, stairwell, lobby, highway, Tony's street, forest, train yard, rooftops, Pier 42
- **Pause menu** - Resume, Retry, Quit
- **Results screen** - Score, time, rank (S/A/B/C/D)
- **HUD** - Score, combo display, trick popups, special meter, balance indicator

### The shape of a story level
- **Jobs first** - three jobs a run before the way out opens: `src/gameplay/Getaway.ts` (what they are), `src/world/ExitGate.ts` (the barrier and its padlock)
- **Then the arrow** - it points along the shortest rideable way, not through walls: `src/gameplay/WayOut.ts`
- **Security** - sprints at your pace, vaults the furniture, dives at where you just were: `src/gameplay/PoliceAI.ts`
- **The last shot** - a freeze-frame of Tony's face with security behind him, dealt from shuffled packs of faces, poses, films and lines: `src/game/Finale.ts`
- **Slow motion** into a grind and a dead stop on hitting an officer: `src/game/GameTime.ts`
- **Traffic** on the highway that he dodges by himself, in a spin: `src/world/Traffic.ts`

### Technical
- **Procedural audio** - Web Audio API sound effects (no external files needed)
- **Camera shake** - Impact feedback on bail and landing
- **Everything drawn is made in code** - rider, chair, guards and cars are sculpted by `tools/sculpt/`; rooms and streets are built by `src/world/`
- **Physics** - Rapier.js WASM physics engine
- **PWA ready** - Installable on mobile devices

## 🚀 Getting Started

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Deploy to GitHub Pages
npm run deploy
```

## 📁 Project Structure

```
src/
├── audio/          # Sound system (procedural + Howler)
├── game/           # Main Game class
├── input/          # Keyboard/gamepad input
├── levels/         # Level data
├── park/           # The floor planner: pieces, sites, saving and sharing, the planner itself
├── physics/        # Rapier physics, grind system
├── player/         # Player model and animations
├── rendering/      # Light, camera, post effects
├── tricks/         # Trick detection
├── ui/             # HUD, menus, game state manager
└── world/          # The levels, and the kit they are built from

public/
├── light/          # Baked bounced light, one file a level
├── rig/            # Sculpted rider, chair, guard and vehicles
└── ui/             # Pictures for the menus and the planner's shelf

assets/old-models/  # The GLB and FBX files the game used to load. Nothing uses them; not shipped
```

## 🎯 Roadmap

- [ ] Mobile touch controls
- [ ] Leaderboards

## 💡 Concept

**Genre:** Action/Sports/Skating  
**Inspiration:** Tony Hawk's Pro Skater meets The Matrix meets Office Space

Our protagonist is a cubicle drone who discovers he's being investigated for financial crimes. In a desperate escape from the office, he grabs his trusty rolling chair and discovers an unexpected talent for chair-skating. Now a fugitive, he grinds rails, does flip tricks, and completes missions across increasingly absurd locations.

## 🛠 Tech Stack

- **Three.js** - 3D rendering
- **Rapier.js** - WASM physics engine
- **TypeScript** - Type safety
- **Vite** - Fast dev server and bundling
- **Web Audio API** - Procedural sounds

## 📝 License

MIT

## Light, pictures and checks

- **Changed a level's walls, colours or lamps?** Its bounced light is baked: `npm run build && node tools/bake-light.mjs --only ch1_office`, then build again. Without it the room is lit as it used to be.
- The rider, his chair and the guards are sculpted in Python as distance fields: `tools/sculpt/tony.py`, `chair.py`, `guard.py` write `public/rig/*.bin` (needs `pip install bpy scikit-image`; Blender only thins the meshes out). Shapes are in `head.py` and `body.py`, joints and weights in `rig.py`; the game does the same sums in `RiderBody.ts` and `GuardBody.ts`. Colours are in the game (`RIDER_LOOKS`, `SCULPTED`, `GuardBody.PAINT`). Look at him with `node tools/rider-shots.mjs --out DIR`; the title picture is `tools/sculpt/hero.py`.
- **The story's places** are one file each in `src/world/` (`LobbyLevel.ts` to `PierLevel.ts`), with a plan drawn at the top. They are built from `PlaceKit.ts` (ledges, rails, ramps, signs, lamps), `Foliage.ts`, `Terrain.ts`, `Skyline.ts`, `Railway.ts` and `Fleet.ts`. Spawn, letters, gaps, guards' beats and the way out are in the same file, so moving something means one edit. After any change: `node tools/place-test.mjs story_5_home` (traps, blocked rails, pickups out of reach, three riders let loose for a minute) and `node tools/gaps.mjs story_5_home` (every named gap ridden at sixty ways), then bake its light. Street Smart (`PlazaLevel.ts`) is made the same way.
- **The floor planner** is `src/park/`: `Pieces.ts` is the shelf (add a piece there, with an id nobody has used: share codes depend on them), `Sites.ts` the three empty places, `Park.ts` what a floor is and how it is kept, sent and turned into a level, `Planner.ts` the camera and the mouse, `PlannerUI.ts` the shelf and the pages. New piece: `node tools/piece-cards.mjs --only KEY` takes its picture. After a change: `node tools/park.mjs` works the planner like a person, and `node tools/place-test.mjs park:everything` rides a floor with one of each on it.
- Vehicles and the helicopter: `tools/sculpt/fleet.py` writes `public/rig/fleet.bin`; `Fleet.ts` paints and parks them.
- Menu and loading pictures: `node tools/level-cards.mjs`, `node tools/rider-cards.mjs`.
- **Where things stand in a level** comes from `tools/flow/` (see its README): it rides the level, scores the flow, and lays the pieces along the best line. `node tools/flow.mjs LEVEL` scores one.
- `npm run check` plays the game seventeen ways and fails loudly. The tenth, `tools/first-draws.mjs`, breaks one of everything and fails if any shader is built after the loading screen. `node tools/level-memory.mjs` checks that levels clean up after themselves. `tools/zfight.mjs` finds surfaces that share a plane and would flicker.
- How it should look, and what is left to do: `VISUAL_REALISM_RUBRIC.md`, `VISUAL_AUDIT_BACKLOG.md`. Same views every time: `node tools/golden.mjs --out DIR`. Timings on a real card: `tools/visual-audit.mjs`, or `tools/quiet-audit.mjs` on a machine that is busy with other things.
