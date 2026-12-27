# Polish backlog — office level (`ch1_office`: atrium, mezzanine, Wellness Wing, Server Wing)

Audited 2026-12-27 against `POLISH_RUBRIC.md`, baseline build `8ad113c`. Ranked by the rubric's rule:
severity x how often a player hits it, with the first 30 seconds counting one severity higher.
Status: `OPEN`, `FIXED` (this pass), `BLOCKED` (needs something only the owner can supply).

Every number below comes from a harness in `tools/` run on the stashed baseline, not from memory. "Session" means
`tools/session.mjs`: an autopilot with real key presses playing the level and attempting every goal.

| # | Sev | Status | Issue | Rubric | Evidence (baseline) |
|---|-----|--------|-------|--------|---------------------|
| 1 | S1 | OPEN | **Security arrests you at full speed, over and over.** The "caught" test (1.75 m) fires before the "bowled over" test (1.6 m), ignores speed and height, and re-arms every 2.5 s, so four officers camp a ramp and end every combo. The wanted meter jumps from 0 to 4 stars in one step. | 1, 3 | Session, 2 min in the atrium: 19 arrests, $1,117 banked. Same run with the squad switched off: 1 bail in 5 min, $37k. Arrests logged at 2.6 m up on a quarter-pipe coping |
| 2 | S1 | OPEN | **Four of the ten named gaps cannot be done**, so "Clear all 10 named gaps" can never tick. The three Office Vert trigger zones sit in front of the ramp, not on its lip; the Pool Drop-In take-off point is at the wrong height. | 3 | `gap-probe.mjs`: 0% of 25 clean runs each for `qp_air_0/1/2` and `pool_drop_in`; the other six 80-100% |
| 3 | S1 | OPEN | **The two-minute session never ends.** Nothing calls `endLevel(true)`: no clock on the HUD, no time-up, no results screen, so high scores, story progress and earned stonks are never saved. | 3, 6, 8 | `grep endLevel(`: one caller, the retired chase mechanic. Session runs on past 5 min |
| 4 | S1 | OPEN | **The picture only updates on 60 Hz ticks, and the game fast-forwards after a tab switch.** No render interpolation; no clamp on the frame clock. | 1, 8 | `clock.mjs`: 144 Hz display: 58% of frames show no movement. 10 s in another tab = 5.1 simulated seconds crammed into the next one |
| 5 | S1 | OPEN | **Draw calls more than double once you are playing.** The rider and chair alone are about 190 calls (48 meshes drawn three to four times each), and each officer nearby about 80. | 4, 8 | `vantages.mjs`: 454 at spawn, 690 at the first push, 904 on a grind, 1048 side-on. Target is under the 416 spawn baseline |
| 6 | S2 | OPEN | **Sooty black halos and floating black slivers** from ambient occlusion: smears round every handrail post, dashed black ceiling grid, and the additive speed streaks drawn into the depth pass as black sticks. | 4 | Vantages 10, 11, 12, 17, 18 |
| 7 | S2 | OPEN | **The S-T-O-N-K-S letters are not letters.** Every pickup is the same glowing ring; edge-on it blooms into a green or yellow sausage. The rider's white shirt also blooms to a flat white blob under any fixture. | 3, 4 | Vantages 05, 14, 16, 18, 20 |
| 8 | S2 | OPEN | **Square door jambs and dead corners stop you dead**: server-room doorway, the atrium side of the server corridor, the two pool-deck corners. | 1, 2 | `region-swerve.mjs`, 192 agent-minutes: server 7.78 and pool 11.06 hard hits/min against the 4.5 line; hot spots (-34,-6) 53, (-34,0) 55, (36,12) 76, (-22,-20) 42, (-22,0) 30 |
| 9 | S2 | OPEN | **Three identical town-hall screens in a row**, same chart and same "+420.69%", and the WELLNESS CENTER sign is clipped at both ends. | 4 | Vantages 03, 04, 05 |
| 10 | S2 | OPEN | **The HUD sits on the landing zone.** The minimap and grind prompt stack over the chair at bottom centre, the 13-row goal list covers the right third, and the map shows neither letters nor objectives. | 6 | Vantages 02, 10, 14, 19 |
| 11 | S2 | OPEN | Server room murk: the main aisle is a quarter crushed black and the chair disappears into the racks. | 4 | Vantage 09: 23.7% crushed, mean luminance 48 |
| 12 | S2 | OPEN | No controller support outside the skating itself: menus, results and pause cannot be driven from a pad, Start does nothing, and prompts always show keyboard keys. | 8 | `intent.pause` has no reader; `HUD.setGrindPrompt` hard-codes E |
| 13 | S2 | OPEN | Mezzanine concrete reads as cracked mud: the crack normal map is far too large and strong next to the carpet. | 4 | Vantages 11, 12 |
| 14 | S2 | OPEN | Blank walls in both corridors, the server room and the lounge corner: large flat planes with nothing on them. | 4 | Vantages 10, 17, 18, 20 |
| 15 | S3 | OPEN | No graphics settings: quality tiers exist in `PostFX` but nothing in Options reaches them. | 8 | Options screen has music and effects sliders and the skin picker only |
| 16 | S3 | OPEN | Placeholder gap names ("Office Vert 2", "Office Vert 3", "Kicker Air") and no way to see which gaps are left. | 3, 6 | Goal list shows only 0/10 |
| 17 | S3 | OPEN | "Collect all shredded documents" counts two bundles of petty cash among the five. | 3 | `GoalSystem` office pickups `doc_3`, `doc_4` |
| 18 | S3 | OPEN | Being pinned: holding push into the corner-office corner or the pocket under the stairs stops the chair for seconds. You can steer out, so it is not a trap. | 2 | Swerve: mezzanine 2.47 pins/min at (22.6, 22.6), atrium 0.05 at (-5.3, 15.5) |
| 19 | S3 | OPEN | Missing sounds: menu select and back exist and are never called; revert and manual have no sound of their own. | 7 | Call audit of `ProceduralSounds` |
| 20 | S3 | OPEN | Pause and results screens are default web buttons, with emoji in the results. | 6 | `GameStateManager.renderPauseMenu` / `renderResults` |
| 21 | S3 | OPEN | A security dialogue box pops up on every arrest. | 6 | `onSquadEvent` "caught" |
| 22 | S3 | OPEN | Planter soil shows a screen-door moire. | 4 | Vantages 11, 20 |
| 23 | S4 | OPEN | Whiteboard kicker text is upside down from the approach side. | 4 | Vantages 11, 14 |

## Metrics marked suspect

- **"Hard hits per minute" over-counts on transitions.** It reads horizontal speed only, so speed turned into height on a
  quarter pipe or bowl counts as a hit. `region-swerve.mjs` therefore reports it next to **slam**, which also needs the 3D
  speed to drop. On the baseline the pool is 11.06 hard hits but 4.48 slams. The old number is kept for comparison;
  judge collisions by slams.
- **`stucktest.mjs` never leaves the ground floor** (it drops the chair at y 1.2). `stuck-regions.mjs` finds the real floor on
  each storey; both are reported.

## Not a problem (checked)

- No traps: 0 of 3,917 floor points over all six regions (`stuck-regions.mjs`), 0 of 289 on the original sweep.
- No dead zones worth the name: the real-game heatmap (`region-swerve.mjs --heat`) only goes cold inside the stairs and lift core.
- Letters, documents, both coolers, the hidden file, grinds and wallrides were all collected or completed by the autopilot.
