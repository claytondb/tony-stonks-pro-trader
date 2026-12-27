# Polish backlog — office level (`ch1_office`: atrium, mezzanine, Wellness Wing, Server Wing)

Audited 2026-12-27 against `POLISH_RUBRIC.md`, baseline build `8ad113c`. Ranked by the rubric's rule:
severity x how often a player hits it, with the first 30 seconds counting one severity higher.
Status: `OPEN`, `FIXED` (this pass), `BLOCKED` (needs something only the owner can supply).

Every number below comes from a harness in `tools/` run on the stashed baseline, not from memory. "Session" means
`tools/session.mjs`: an autopilot with real key presses playing the level and attempting every goal.

## Open, in order

| # | Sev | Status | Issue | Rubric | Evidence |
|---|-----|--------|-------|--------|----------|
| 1 | S2 | OPEN | Blank walls: both corridors, the server room's long walls and the lounge corner are large flat planes with nothing on them. | 4 | Vantages 10, 17, 18, 20 (after) |
| 2 | S2 | OPEN | The upper floor is the weakest place to skate: agents that start there spend under a fifth of their run there, and it has no transition of its own. | 2 | Swerve: 8 to 9 of the 48 agent-minutes that start there, average speed 10 against 18 downstairs, 0 quarter-pipe airs |
| 3 | S3 | OPEN | No graphics settings. Quality tiers exist in `PostFX` (off to ultra) and nothing in Options reaches them. | 8 | Options has volume sliders and a skin picker |
| 4 | S3 | OPEN | The controls screen and the on-screen hint list keyboard keys only, even with a controller in hand. (Prompts and menus do follow the controller.) | 6, 8 | `showControlsOverlay` is static HTML; `getBindingHelp()` already has the pad column |
| 5 | S3 | OPEN | Transfers are learnable but not generous: straight up and hold A makes the next ramp half the time, 15 degrees of lean makes it 76%. | 2 | `gap-probe.mjs`, `qp_transfer` |
| 6 | S3 | OPEN | Missing sounds: revert and manual have none of their own. | 7 | Call audit of `ProceduralSounds` |
| 7 | S3 | OPEN | Title, level select and options still use default web buttons; pause and results now set the style to match. | 6 | `GameStateManager.renderMenu` and others |
| 8 | S3 | OPEN | Ceiling grid T-bars alias into dashes at a distance. | 4 | Vantages 11, 12 |
| 9 | S3 | OPEN | Eighteen point lights are evaluated on every pixel of every surface. Fine on a desktop GPU, the first thing to cut for a laptop. | 4, 8 | Scene audit. Frame rate itself is **not measurable in this sandbox** (software rendering); needs a check on a real machine |
| 10 | S3 | OPEN | Holding push straight into the corner of a corner office, without steering, pins you there. Any steering is out in under a second. | 2 | Pin probe, (22.6, 22.6) upstairs |
| 11 | S4 | OPEN | The garage has an exit but no session clock, so it ends only when you leave. | 3 | `GoalSystem` `ch1_garage` |

## Blocked on the owner

| Sev | Status | Issue | Needs |
|-----|--------|-------|-------|
| S3 | BLOCKED | Recorded music and foley. Everything today is synthesised live; the soundtrack slot is open. | Licensed or commissioned audio (spending) |
| S2 | BLOCKED | Final word on feel: speed-beats-security, the two-minute clock and the straighter ramps are all changes you feel, not read. | An owner play-test |

## Fixed in this pass

| Was | Sev | Issue | Before | After |
|-----|-----|-------|--------|-------|
| 1 | S1 | **Security arrested you at full speed, over and over**, at any height, and every Retry added another four officers. Now an arrest takes half a second of contact with a slow player; at speed the officer goes down. Backup arrives one at a time and the wanted meter climbs one star per officer. | 28 arrests in a played 2 minutes; 8 officers after one retry, 16 after three | 2 arrests; always 4 officers. Standing still still gets you arrested, in 5 s |
| 2 | S1 | **Four of ten named gaps could not be done**, so the gap goal could never tick. All triggers are now placed from measured take-offs and landings, named, and joined by an eleventh: the Lateral Transfer. | 0% of clean runs on four gaps | 100% on all ten; the transfer 52-76% |
| 3 | S1 | **The session never ended.** Clock on the HUD, your open line finishes past zero, a results screen, saved high scores and stonks, goals that stay done, "keep skating" with no clock. Story levels now end at their exits too. | No way to reach the results screen | `session-end.mjs` 11/11 |
| 4 | S1 | **Ramps threw you sideways** (found while fixing the gaps). Four degrees off straight, which nobody would notice, left the lip at 4-6 m/s sideways. The line you bring is now the line you keep. | 1.0 m/s in, 4.5 out (13 m/s, 4 degrees) | 1.0 in, 0.9 out |
| 5 | S1 | **Motion only updated 60 times a second, and the game fast-forwarded after a tab switch.** | 58% of frames frozen on a 144 Hz display; 5.1 s crammed into 1 s | 0%; 1.1 s, and leaving the window now pauses |
| 6 | S1 | **Draw calls doubled once you were playing.** Rider, chair and officers now draw once per material. | 454 at spawn, 690 first push, 1048 worst | 276, 276, 315 |
| 7 | S2 | **Sooty halos, black slivers and white flares.** AO no longer includes see-through meshes or smears rails onto far walls; reflections can no longer out-bloom a lamp; pool tiles and planter caps are matte. | Vantages 04, 08, 17 | Same shots, clean |
| 8 | S2 | **Letters that were not letters**, and a rider's shirt that bloomed to a white blob. | Glowing rings | Extruded S-T-O-N-K-S, case-file documents |
| 9 | S2 | **Door jambs and corners that stopped you dead.** The old 45-degree posts stuck out of flush walls; jambs are now rounded, atrium corners curved, rack ends bullnosed, the pool bench sloped. | See the numbers below | See the numbers below |
| 10 | S2 | **Copy-paste town-hall screens and a clipped sign.** Three screens, three meetings. | Same chart three times | Bull run, earnings call, all-hands |
| 11 | S2 | **HUD on the landing zone.** Map to the corner with letters, documents, coolers and pursuers on it; goals shrink to a tracker while you move. | 13 rows over the right third | 4 rows while skating |
| 12 | S2 | **Server room murk.** | 23.7% crushed black | 1.1% |
| 13 | S2 | **No controller outside the skating.** Start pauses, menus and results navigate, prompts show the pad's button. | Start did nothing | `session-end.mjs` |
| 14 | S3 | Mezzanine concrete read as cracked mud; planter soil had a screen-door moire; whiteboards were upside down; volume sliders did nothing; menus were silent; "documents" included petty cash; a dialogue box on every arrest. | | |

### Collisions per minute, before and after

`region-swerve.mjs`, 192 agent-minutes per build, same seeds. "Slam" is the honest number (see below).

| Region | Hard hits before | after | Slams before | after |
|--------|------------------|-------|--------------|-------|
| Atrium | 3.40 | 1.96 | 2.95 | 1.65 |
| Server room | 7.78 | 7.94 | 4.37 | 3.22 |
| Pool | 11.06 | 10.10 | 4.48 | 2.16 |
| Server corridor | 5.73 | 3.21 | 5.73 | 3.21 |
| Mezzanine (its own run, 14 min in region) | 5.79 | 4.48 | 4.75 | 3.90 |

The pool corridor has too little traffic to compare (under half a minute per build). The server room's hard-hit number is
level within noise while its slams fell by a quarter: what is left there is speed turning into height on the two ducts.

## Metrics marked suspect

- **"Hard hits per minute" over-counts on transitions.** It reads horizontal speed only, so speed turned into height on a
  quarter pipe or bowl counts as a hit. `region-swerve.mjs` therefore reports it next to **slam**, which also needs the 3D
  speed to drop. The old number is kept for comparison; judge collisions by slams.
- **`stucktest.mjs` never leaves the ground floor** (it drops the chair at y 1.2). `stuck-regions.mjs` finds the real floor on
  each storey; both are reported.

## Checked and not a problem

- No traps: 0 of about 3,900 floor points over all six regions (`stuck-regions.mjs`), 0 of 289 on the original sweep.
- No dead zones worth the name: the real-game heatmap (`region-swerve.mjs --heat`) only goes cold inside the stairs and lift core.
- Letters, documents, both coolers, the hidden file, grinds and wallrides were all completed by the autopilot.
