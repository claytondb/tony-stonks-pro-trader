# Tony Stonks Pro Trader — AAA Quality Program

**Goal:** a game that is genuinely *fun* and holds the player in flow like Tony Hawk's Pro Skater, at AAA visual
quality. **Flow and level design outrank visual polish** — owner's explicit priority. Player feedback outranks
metrics (metrics once rewarded clutter the owner found frustrating).
**Engine:** ThreeJS r162 + TypeScript + Vite + Rapier3D. Deployed to GitHub Pages on push to `main`
(https://claytondb.github.io/tony-stonks-pro-trader/).

## Locked decisions

- **Art direction:** stylized low-poly geometry, modern PBR rendering. References in `reference-images/`.
- **Riding pose (owner-specified, done):** faces forward, one knee on the seat, other leg kick-pushing, both hands on
  the chair back.
- **Controls (owner-specified, 2026-09-24): everything within reach of WASD.** W push, S brake, A/D steer, Space
  ollie (hold = higher), **E grind**, Q flip, R grab, F revert, Z/C spin, WASD = trick direction and balance
  (A/D on a grind, W/S in a manual), S-then-W = manual, Q+R = special. W/S only pick trick variants when pressed
  within 0.22 s, and a nollie needs W and Space together, so a held push doesn't turn every flip into a variant.
  Letting go of W coasts to a stop.

## How work reaches GitHub (read this first in a new session)

The sandbox git proxy refuses pushes to this repo. What works: commit locally, `git bundle create` the new range,
copy it to the user's repo folder (`C:\Users\clayt\OneDrive\Documents\dc-tonystonks`) with device_commit_files,
then on the user's PC via the Windows PowerShell tool: `git fetch .\x.bundle HEAD:refs/heads/x`,
`git merge --ff-only x`, and `git push origin main` launched with Start-Process (a direct call can hang the tool).
device_bash is currently broken by a Windows update. The sandbox is reclaimed after idle — push before stopping.

## Harnesses (all step `fixedUpdate()` directly; build first with `npm run build`)

- `tools/feel.mjs` — micro feel (latency, accel, ollie, turn, coyote). Must say "all within AAA expectations".
- `tools/judge-reverse.mjs` + `tools/probe.mjs --snippet tools/probes/reverse-multiseed.js` — backwards travel.
  Single-seed runs are chaotic; use the 8-seed probe. (It counts vert-air frames, which are legitimately
  "backwards" while the rider turns round.)
- `tools/stucktest.mjs` — 289-point trap sweep; must stay 0. `STUCK_XMIN/STUCK_XMAX` env to sweep a wing.
- `tools/ramp-probe.mjs` — what a transition does (launch angle, height, airtime, speed kept). `--trace --window a,b`.
- `tools/probes/swerve-play.js` — the levelsim swerving agent in the real game: hard hits, airs, grinds per minute,
  hit locations. Prepend `window.__REGION=[x0,x1,z0,z1]; window.__FLOOR_Y=4.2;` to spawn in a wing / on the
  mezzanine. `swerve-pool.js` for the pool (its hard-hit count is inflated by speed turned into height).
- `tools/probes/office-qp.js`, `tools/probes/grind-e-only.js` — office quarter pipes; can you grind with only E
  (misses are QP copings, stair/ramp handrails and pool-deck rails the probe can't approach — expected).
- `tools/probe.mjs --snippet <js> [--shot out.png]` — run any snippet in the page with the judge helpers.
  For an overhead map shot, hide meshes above y≈5 and set `g.camera` in the snippet.
- `tools/levelsim/` — layout model + evolutionary search (see its README).
- The sandbox has 2 CPUs / 8 GB. Harnesses kill their `vite preview` process group. Never `pkill -f` a pattern
  that appears in your own command line.

## Polish pass against the rubric (2026-12-27, baseline `8ad113c`)

First pass run by `POLISH_RUBRIC.md` (repo root and project). Ranked issue list, what was fixed and what is left:
**`POLISH_BACKLOG.md`** in the repo root. The parts a future session needs to know:

- **Security** (`PoliceAI`): speed beats an arrest. A grab needs 0.45 s of contact with a player under 4 m/s who is
  grounded, on the same floor and not already bailing; at 5 m/s+ the officer goes down ("Hostile Takeover", 150).
  Backup joins every 3.5 s; one wanted star per officer in the chase. `clear()` (not `reset()`) before re-spawning.
- **The session** (`Game.updateSession`): a level whose goals include a "survive N seconds" goal has a clock. At zero the
  open line still counts (20 s cap), then `endLevel(true)` -> results. Levels without one end at their exit.
  "Keep skating" = `continueFreeSkate()`. Completed goals and gaps persist per level (`tsp_goals_<levelId>`).
- **Transitions keep your line.** On a ramp the velocity is split into along-the-wall and up-the-wall; the first is
  conserved through climb and launch. Do not scale the whole vector there again: it is what threw riders sideways.
- **Render interpolation** (`RenderInterpolator`): the chair, its tilt, the camera and the officers are drawn between steps.
  Anything new that the eye tracks at speed should be `track()`ed. Frame time is clamped to 0.1 s.
- **RigBatch**: jointed low-poly figures draw once per material. Add its root as a sibling of the rig, never a child
  (TrickAnimator treats skinned meshes inside the model as bones to restore).
- **RoundedCorners**: convex corners are radii with SOLID fan colliders (`curveColliders`). A sheet trimesh tunnels at 19 m/s.
- **Gaps**: triggers are where the chair's centre really is at take-off and touchdown. Re-run `gap-probe.mjs` when a feature moves.
- **PostFX**: AO skips see-through meshes, thickness 0.6, intensity 1.0; bloom input is clamped at 2.6, just above the lamps.
- **Menus**: `MenuNav` drives any screen from a controller or arrow keys; mark the default button `data-primary`.

New harnesses (all take `TSP_ROOT=<worktree>` to measure another build): `session.mjs` (autopilot plays a session and tries
every goal), `region-swerve.mjs` (hits, honest "slams", airs, grinds per region; `--heat`), `stuck-regions.mjs`, `gap-probe.mjs`,
`qp-angle.mjs`, `clock.mjs`, `police.mjs`, `session-end.mjs`, `smoke-levels.mjs`, `vantages.mjs` (the rubric's fixed shots).

Between the September rounds and this pass: garage rebuilt (`72d26cc`), story chapter 1 is the office itself (`4f97717`),
stairwell level plus `LevelKit` / `LevelRegistry` (`8ad113c`).

## THPS move set: wallride, wallplant, lip tricks (2026-09-30, commits `0e3b65b`..`08418b0`)

- **Wallride** (`Game.updateWallride`): in the air beside a wall taller than the chair, hold E → ride it
  up to 1.3 s on a shallow arc (reduced gravity), sparks, lean; Space = Wallie. Moves the body by hand like
  a grind (solver skipped); ends at the wall's end, a return, the floor, a ceiling or the timer. Only static
  colliders count (`castRayNormal(..., onlyFixed)` = EXCLUDE_DYNAMIC). Coached ("Hold E to WALLRIDE") for
  the first three; goal "Wallride 3 times". Camera steps 1.8 m out from the wall.
- **Wallplant** (`tryWallplant`): flying nose-first at a wall, Space within ~2.2 m kicks off it, reflected
  line at 80% plus a pop.
- **Axle Stall lip trick** (`updateLip`): straight vert air, E at the lip → stall on the coping while held
  (≤2.5 s), release drops back in facing down the ramp; scored by the hold. Room-side camera, nose-up pose.
- **Mezzanine drop kickers** (`MEZZANINE_KICKERS`): two whiteboard kickers aimed through the open balcony
  kerb gaps; gaps "Boardroom Drop" / "Corner Office Drop". Mezzanine floor is polished concrete now so the
  drop reads. Whiteboard kicker face matte (it bloomed white under the troffers).
- **Landing sink fixed:** touching down on the flat cancels the fall speed (it used to bury the chair 0.2 m
  for a quarter second on every drop via a sink / step-up feedback loop).
- Controls screen + README list the whole scheme; controls overlay scrolls on short windows.
- Swerve agent (30 agents × 40 s, `window.__AGENTS=30`): ~4.5 hard hits/min, stuck ~0; feel all AAA.
- Note: `GameStateManager.ts` was converted CRLF → LF by a python edit (one big diff in `50c3d01`); use
  `newline=''` when editing files with python.

## Server Wing, corner wraps, vert 180 (2026-09-29, commits `bcc38c1`..`e7d543a`)

Autonomous session following up the "tight feel / transfer / camera flip / hallway to another room /
office-sensible items" feedback.

- **Server Wing** (`src/world/ServerWing.ts`): corridor through the atrium's WEST wall to a 16 x 34 m server
  room — two rack rows, yellow cable-tray grinds in the outer aisles, raised-floor manual pads down the middle
  aisle, a NOC video wall, and cooling-duct quarter pipes across both end walls. The mirror of the pool:
  tech lines instead of one big transition.
- **Corner wraps** (`src/world/WrapTransition.ts`, reusable): the QP profile swept along a coping PATH, so a
  ramp can turn a corner and taper to nothing along the next wall. Straight QPs that ended a metre from a side
  wall were wall-slam traps when carved along. Used by the server ducts (U round each end wall) and the
  atrium's south-east QP (now wraps onto the east wall). Swept surfaces need smooth-shaded materials
  (`rampMaterials()`); the library's flatShading tiles them.
- **Door bevels:** a 45-degree face across each convex door jamb on both corridors. (Replaced 2026-12-27: they stuck out
  of flush walls and were the most-hit objects on the level. See RoundedCorners.)
- **Chamfer pockets:** the dead triangles behind the atrium corner chamfers are planter decks at cap height.
- **Vert 180:** in a straight vert air the rider turns to face down the ramp during the air (unscored, like
  THPS) instead of snapping 180 on touchdown. A/D still drift the line for transfers; Z/C spins opt out.
- **Minimap** shows the real level incl. both wings; two STONKS letters are in the wings (pool deep-end
  coping, server-room cable tray). **Lounge corners** (couch, armchair, plant, coffee counter) where levelsim's
  heatmap says nobody skates.
- **Numbers (swerve agent, office spawn):** hard hits 11.7 -> 3.5/min since the wings opened; server room
  alone 6.6 -> 4.7; stucktest 0/289 office, 0/170 server side; feel.mjs all AAA.

## Tight feel, vert transfers, office theming, Wellness Wing (2026-09-24, commit `c9ff9ae`)

Owner: "level design is better. Controls feel floaty — want it tight like real THPS. Transfer from one
ramp to the one next to it; camera should flip to view from the top of the ramp in the air. A hallway
to another room with a drastically different layout. Why would there be a ramp/rail/funbox in an office?"

- **Feel:** extra 9 m/s² gravity off flat ground (kickers/transitions exempt), apex hang 11 → 3, lift
  0.45 → 0.28 s, pop 14.5; tap ollie ~0.55 s / 1.45 m, full hold 1.93 m. Turn 3.0 rad/s ground, 2.5 air.
  Camera follows harder.
- **Vert + transfer:** launches off walls > 50° keep only along-the-wall motion; A/D in vert air drift
  along the wall (screen left/right from the flipped camera) up to 5.5 m/s — QP-to-QP transfer verified.
  Camera swings over the coping (`CameraController.setVertAir`). QPs stand 0.6 m off the building wall.
- **Office theming** (`OfficeProps.ts`): kicker = whiteboard on copier-paper boxes; QP = curved town-hall
  projection screen with the STONKS chart; ledge = lobby planter runs; pad = lounge coffee table.
- **Wellness Wing** (`src/world/WellnessWing.ts`): corridor through the east wall ramps up 2.4 m to a
  drained 12 × 24 m pool bowl (trimesh-collided), coping grinds, diving board, bench.

## Level design by simulation (2026-09-24, commit `091c27e`)

Owner: "too chaotic ... level design is majorly lacking. Run simulations ... if the player moved in
swerving lines, what's the optimal placement for rails, obstacles? More spacious, invite tricks and
jumps." Built `tools/levelsim/`: a calibrated chair model ridden by swerving agents plus an evolutionary
layout search with buildability constraints. Ground floor = the chosen 16-feature skatepark
(`src/world/CubicleChaosLayout.ts`, built by `OfficeLevel.buildSkateFloor`; one QP hand-shortened to meet the
SE corner wrap); goals derived from it (`CubicleChaosGoals.ts`). Model collisions 18.9 → 0.9/min, airs
1.6 → 11/min. Alternatives kept in `tools/levelsim/layouts/`.

## Earlier (2026-09-24, commit `93b00a1`)

WASD scheme; coasting drag; wall-climb/bounce fix in `raycastGround`; air steer that can't turn your back to
the line; on-screen grind prompt; office QPs face the room and collide on the true curve; transition physics
(slope gravity 8 up / 22 down, release at 72°, fall-line re-entry).

## Open work

1. Owner play-test: security, the two-minute clock and the straighter ramps are feel changes. Their feel outranks numbers.
2. `POLISH_BACKLOG.md`, from the top: wall dressing, then an identity for the upper floor.
3. The other story levels: chapters 3 to 9 still need the rebuild chapter 1, the garage and the stairwell got.
4. Frame rate on real hardware (the sandbox renders in software and cannot measure it) and graphics settings.

## Practices that worked

- Measure, don't assume; verify a claim before reporting it (several "bugs" were harness artifacts).
- Compare against a stashed baseline build before claiming an improvement.
- Play it with a script, not just probe it: the played session found four of the six S1s that earlier per-feature
  probes had passed (arrests, dead gaps, no ending, squads piling up on Retry).
- Look at your own screenshots (the flat-shaded wrap tiling was only visible in a shot).
