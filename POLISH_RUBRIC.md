# Tony Stonks Pro Trader - Polish Rubric

Tony Stonks Pro Trader is a Tony Hawk's Pro Skater game in every way that matters - tricks, combos, goals, flow - except the skater is a stock trader on an office chair and the skatepark is an office. The joke is the premise. Everything else is played completely straight, at the quality bar of a PS5 / Xbox Series X game. It runs in the browser today; the destination is a purchasable Steam app for PC.

## Ground rules (apply to every check below)

- **Flow outranks visuals, and feel outranks both.** A beautiful level that breaks a line is worse than a plain level that flows. When a visual fix and a feel fix conflict, feel wins. (Owner's locked priority.)
- **THPS is the reference, not a genre average.** Every feel, trick, camera, and scoring check is judged against how Tony Hawk's Pro Skater actually behaves - the player who knows THPS is the audience, and they will feel every deviation.
- **Player feedback outranks metrics.** The harnesses are evidence, not verdicts. A metric that rewards something the owner finds frustrating is a broken metric - flag it, do not optimize toward it.
- **The meme is the premise, never the execution.** "Stonks" branding, the chart ramps, the wanted stars, the trader character - all committed, all presented with a straight face at AAA production quality. Nothing in the game winks at its own joke or looks cheap on purpose.
- **Stylized low-poly + modern PBR is the locked art direction.** Polish means executing that direction at a AAA level - lighting, materials, post - not drifting toward photorealism or flat mobile-game shading.

## 1. Game feel (the THPS benchmark)

- Input response is immediate: push, ollie, grind, and trick inputs register with no perceptible lag, and `tools/feel.mjs` reports all values within AAA expectations. Any change that moves a feel number must be reported, even if it stays in bounds.
- The chair accelerates, coasts, carves, and stops with weight. Tight, never floaty: extra gravity off flat ground, short apex hang, snappy landings. If a landing sinks, sticks, or slides, it is a defect, not a style.
- Tricks chain the way THPS teaches: ollie into grind, grind into manual, revert into manual, spin modifiers on everything - with no dead inputs, no dropped commands, and no state the player cannot get out of. The full move set (flip, grab, grind, manual, revert, spin, wallride, wallplant, lip tricks, special) is present and reachable from the locked WASD scheme, everything within reach of the left hand plus Space.
- Balance meters (grind A/D, manual W/S) are challenging but fair: they ramp, they telegraph, and a bail always feels like the player's fault, never the game's.
- Bails, slams, and hard hits are rare in normal skilled play. The swerve probes are the check: hard hits per minute in each region should stay at or below the current office baseline (~4.5/min or better); a regression in any region is an S2 defect even if the level looks better.

## 2. Level design and flow

- Every level is a set of lines, not a set of objects. From any spawn, a player can start a combo line within seconds and keep it alive across the whole space: rails connect to ledges connect to transitions, gaps are placed where speed naturally carries, and no line dead-ends into a wall, a corner, or open nothing.
- Spacious beats dense. Obstacles earn their footprint by being skateable, smashable, or goal-relevant; clutter that only blocks movement is removed or converted (the levelsim heatmap is the evidence - where agents never go, either the space gets a reason to exist or it stops pretending to be part of the level).
- No traps: `tools/stucktest.mjs` stays at 0 across every level and wing, and there are no wall-slam geometries - a transition carved along a wall must wrap, taper, or stand off so following it never aims the player at a perpendicular wall (the corner-wrap rule).
- Transitions behave: `tools/ramp-probe.mjs` launch angle, height, airtime, and speed kept are sane on every ramp class; vert launches preserve along-the-wall motion, A/D drift enables QP-to-QP transfers, and the vert 180 means the rider comes down facing the line, never snapped.
- Every obstacle is office-true (the locked theming rule): a kicker is a whiteboard on paper boxes, a quarter pipe is a curved town-hall chart screen, a ledge is a planter. If an object could only exist in a skatepark, it is a defect - reskin it into something an office would actually contain, or cut it.
- Wings and rooms each have a distinct skating identity (pool = one big transition, server wing = tech lines, office floor = the flowing skatepark). A new space that skates like an existing space is unfinished.

## 3. Tricks, scoring, and goals

- Scoring is THPS-faithful: base trick values, spin multipliers, grind/manual balance risk, combo multiplier growth, gap bonuses, and the special meter rewarding exactly the play the game wants - long, varied, risky lines. Repeated identical tricks in one combo decay in value the way THPS players expect.
- Every level ships the full goal grammar: High / Pro / Sick score, S-T-O-N-K-S letters, a collectible set (shredded documents), named gaps (all of them, actually clearable - verify each with a probe or a played line, not by inspection), smashables, at least one skill goal per mechanic the level introduces (grind count, wallrides, a combo-value goal), and the 2-minute session structure holding it together.
- Goal text is exact and honest: counts match the world (if it says both water coolers, there are exactly two), progress ticks the moment the thing is done, and no goal can be completed by accident or blocked by a bug.
- The wanted/star system and the Stonks-dollar economy behave consistently: stars rise and fall for readable reasons, money accrues from scored play, and neither system ever contradicts the score it is derived from.

## 4. Visual quality (the AAA bar)

- Lighting is the biggest lever and the first suspect: no blown-out surfaces (known failure class: the pool and whiteboard faces blooming to flat white under bright lights), no murk, no flat unlit planes. Every space reads with depth - key light, bounce, shadow, and a focal point. Check every level at play height, not from beauty angles.
- Materials are PBR and consistent: carpet reads as carpet, polished concrete as concrete, chart screens glow like screens. Texel density is uniform enough that no surface looks sharper or blurrier than its neighbors, and no material tiles visibly on large curved surfaces (smooth-shaded ramp materials on swept geometry - the locked fix for wrap tiling).
- Repetition is managed: identical hero props in a row (three matching chart QPs side by side) must vary in content, chart, color state, or dressing, or be separated - a screenshot should never read as copy-paste.
- The character reads at gameplay distance: silhouette, the locked riding pose (forward, one knee on the seat, kick leg pushing, hands on the chair back), and the chair are legible in motion and in shadow. If the trader could be mistaken for a generic mannequin in a capture, it fails.
- Post and polish: shadows land where the player expects, particles (grind sparks, paper bursts, smashed-cooler water) are present on every interaction that earns them, and nothing pops, fades, or swaps visibly at play distances.
- Performance is part of visual quality: draw calls trend down from the ~416 spawn baseline, and frame rate holds a locked-feeling 60 in the browser build in the densest room with physics and particles active. A visual upgrade that costs the frame rate is a trade to flag, not to make silently.

## 5. Camera

- The camera is THPS: behind and above the line, following harder in the air, swinging over the coping in vert so the player sees down the ramp, stepping out for wallrides - and never, ever showing the player their own back at the moment they need to aim a landing.
- No clipping through walls, ramps, or props in any normal line; no snapping, no lag-induced swing after a revert or 180. If the player ever fights the camera, that is an S2 defect with the location recorded.

## 6. HUD, menus, and readability

- HUD elements (Stonks money, wanted stars, goals panel, speed/boost, minimap, trick ticker) are readable at a glance mid-line and never cover the landing zone. The goals panel shows exact live progress; the minimap shows the real level including wings, with letters and objectives where they actually are.
- Every prompt (Hold E to GRIND, wallride coaching, controls overlay) appears in context, the first times only, and never repeats once the player has proven the skill. The controls screen lists the whole scheme and scrolls correctly on short windows.
- Menus, pause, and session-end flow are console-clean: this is a future Steam product, and the front end should already look like one.

## 7. Audio

- Every action has its sound: push, roll (surface-dependent), ollie pop, grind (per material), manual, revert, bail, smash, collect, goal-complete sting. Silence on a scored action is a defect.
- Music and ambience support flow - office ambience under a soundtrack that makes a 2-minute session feel like a run, not a wait. Audio is an open work item; a polish pass should at minimum audit coverage (what is missing) even when it cannot add final assets.

## 8. Steam readiness (the destination)

- Full gamepad support with the standard THPS controller layout is a shipping requirement, not a nice-to-have: every mechanic, menu, and balance input playable on controller, with correct glyphs shown for the active device. Keyboard remains fully supported.
- Graphics settings that matter on PC (resolution, quality scaling, post toggles), a pause that actually pauses, and session/save behavior that survives a browser tab today and an app window tomorrow.
- Performance scales: the game holds its frame rate on a mid-range gaming PC at 1080p with headroom - if the browser build only just makes it, the Steam build is not ready.

## Severity ranking (player bother = severity x how often a player hits it)

- S1 - Breaks play or the THPS feel: a feel.mjs regression out of bounds, a stuck point, a dropped input in a combo chain, an unclearable or miscounting goal, a camera failure on a main line, frame-rate collapse in a playable space.
- S2 - Breaks flow or the AAA read: a dead zone or dead-end line, hard-hit regression in a region, blown-out or flat lighting in a major space, visible copy-paste hero props, character illegible at play distance, a skatepark-only object in the office.
- S3 - Noticeable polish gaps: a missing particle or sound on a minor interaction, HUD crowding, a prompt that repeats after mastery, minor tiling or texel mismatch.
- S4 - Nitpicks visible only on inspection.
- The first 30 seconds of a session (spawn, first push, first ollie, first line) count one severity higher - that is where a THPS player decides whether this game is real.

## Verification protocol (for every audit and every fix)

- Harnesses first, eyes second, both always: `tools/feel.mjs` (all AAA), `tools/stucktest.mjs` (0, every region), the 8-seed reverse probe (never single-seed), `tools/ramp-probe.mjs` on changed transitions, and the swerve probe per region touched - hard hits, airs, and grinds per minute compared against a stashed baseline build, never against memory.
- Screenshots at player height from fixed vantage points per level (spawn view, mid-line, each wing's entrance, the pool from the deck, the server room down the main aisle), before and after, same positions. Look at them - at least one past defect (wrap tiling) was only visible in a shot.
- A played session per level in scope: one full 2-minute run attempting every goal, because goal honesty and line flow cannot be fully proven by agents.
