# Changelog

All notable changes to Tony Stonks Pro Trader.

## 2027-01-02: HODL

- The words are meme stock now: tricks, gaps, callouts, score targets, menus, loading lines, endings and what everyone says. You HODL E to grind. No real companies, coins or people are named.
- A landed line is called by its size: Tendies, Stonks, To The Moon, Generational Wealth. A lost one is Rekt.

## 2027-01-01: the line

- Every level but the stairwell is laid out again round one closed line through the building. A program rides each level the way a person does and scores the flow; the line, the ramps, rails, ledges, letters and papers are placed by search to raise it. How: `tools/flow/README.md`.
- Coins along the line show where it goes.
- Ramps on the line always throw you, far enough to reach the next one.
- The rooftops are one rolling roof. The alleys between the buildings, which killed every run, are gone.
- Nobody gets stuck on the shelf behind a bank any more, and kickers can be ridden from the back.
- A quarter pipe sends you up every time. One run in fourteen used to throw you back across the room.

## 2026-12-31: the getaway

- He pushes by himself unless told not to, goes faster, falls far less, and the lens, streaks and wheel trails show the speed.
- Chair and rider lie to whatever they are on: ramps, banks, walls.
- Security sprints at your pace, vaults, dives, and falls over. Hitting one stops time and lights him up.
- Every way out is shut until three jobs are done; then an arrow shows the way, and the run ends on a freeze-frame that is never the same twice.
- Grinds start in slow motion and pick up speed. Cars run on the highway and he spins out of their way.

## [0.3.0] - 2026-02-23

### Added
- Camera shake on bail and landing for better game feel
- Impact intensity scales with air time

## [0.2.0] - 2026-02-22

### Added
- **Game State Manager** - Title screen, main menu, level select, pause, results
- **Procedural Sound Effects** - Web Audio API sounds (no external files needed)
  - Push, jump, land, grind loop, trick sounds, combo feedback, bail
- **Level Data System** - 3 levels defined with goals and objects
  - Cubicle Chaos (Ch1) - Office floor
  - Parking Lot Panic (Ch1) - Garage area
  - Street Smart (Ch2) - Downtown
- **Grind System** - Rail snapping, balance mechanic, speed-based entry
- **Sound Manager** - Howler.js integration for music and SFX

### Fixed
- Jump detection (keypress handling)
- Movement direction (chair model orientation)

## [0.1.0] - 2026-02-22

### Added
- **Core Game Loop** - Fixed timestep physics
- **Player Controller** - THPS-style movement (push, brake, turn, jump, spin)
- **Trick System** - 40+ tricks in registry (flips, grabs, spins, grinds, manuals)
- **Combo System** - Chain tricks, multipliers, land to bank
- **HUD** - Score display, trick popups, combo meter, special meter
- **Skate Park** - Test environment with rails, ramps, quarter pipes
- **Physics** - Rapier.js WASM integration
- **3D Models** - GLB chair and player models
- **Camera Controller** - Smooth follow cam
- **PWA Support** - Manifest for mobile install

### Technical
- Three.js rendering pipeline
- Input system (keyboard + gamepad ready)
- TypeScript throughout
- Vite build system
- GitHub Pages deployment
