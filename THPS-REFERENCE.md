# THPS 1+2 reference, and how our game compares

Owner, 2026-12-27: play Tony Hawk's Pro Skater 1+2, take notes on what makes it good, match its controls, camera,
handling and goals, keep the button combos, give our own names to office-chair tricks, score both games, iterate.

**Status: played and measured on 2026-12-27** on the owner's PC (his Steam copy, single-player, free skate in the Warehouse and an
empty park), filmed at 60 fps with every key press on the same clock. Every line says how it is known:

- **[D]** documented by the publisher; **[R]** reported by a guide or review; **[M]** measured by us in the game; **[?]** believed, not checked.

**What we copy and what we do not.** Rules, inputs, timings and camera behaviour: yes. Art, levels, music, logos, skater
likenesses and trick names: no. This game is going to be sold.

## Controls

Sources: [Activision, controls](https://support.activision.com/tony-hawks-pro-skater-1-2/articles/controls-and-tricks-in-tony-hawks-pro-skater-1-2),
[Activision, accessibility](https://support.activision.com/tony-hawks-pro-skater-1-2/articles/tony-hawks-pro-skater-1-2-accessibility),
[Shacknews, PC keys](https://shacknews.com/article/120190/pc-controls-and-keybindings-tony-hawks-pro-skater-1-2),
[Push Square](https://www.pushsquare.com/guides/tony-hawks-pro-skater-1-plus-2-guide-tips-tricks-and-all-collectibles).

| Input (Xbox pad) | THPS 1+2 | | Ours |
|---|---|---|---|
| Hold A, let go | Crouch, then ollie | [M] fires on release | Same |
| X + 8 directions | Flip tricks | [D] | Same. X again mid-trick upgrades it, as Left, X does there |
| B + 8 directions | Grab tricks, held | [D] | Same |
| Y + 8 directions | Grind type; none = straight | [D] | Same; none and side-on = slide |
| Two of X, B, Y on a rail | Change grind without an ollie | [D] | Same (new) |
| Up, Down / Down, Up | Manual / nose manual | [D]; one review has it the other way round | Same (was reversed) |
| Two of X, B, Y in a manual | Nine balance tricks | [D] | Same nine inputs (new) |
| Y beside a wall in the air; then A | Wallride; wallie | [D] | Same |
| A flying into a wall | Wallplant | [D] | Same |
| LB / RB | Fast spin; left stick also spins | [D] | Same |
| LT in vert air | Break out of vert | [D] | Same (X on the keyboard): out over the deck where there is one, else out into the room |
| RT | Revert on landing; switch stance on the flat | [D]/[R] | Revert yes. **No stance to switch** |
| Two directions + X/B/Y, meter full | Special (remappable) | [D] that they are directions + button | Same (was two buttons at once) |
| Right stick | Camera | [D] | Same (new on pad; mouse drag on PC) |
| Camera distance near / low / far, invert | Options | [D] | Near / medium / far and invert (new). No low view |
| Assists: perfect rail / manual / lip balance, no bails, always special | Options | [D] | Same (new); one switch covers all three balances |

PC keys there: WASD, Space, **arrows for flip (left), grab (right), grind (up)**, Q/E spin, Ctrl revert. Ours keep the owner's
layout by default (Q flip, R grab, E grind, Z/C spin, F revert, X break out, all by WASD), decided 2026-09-24. The arrow layout is a
switch in Options > Controls, with the whole move set.

### Our move list (same inputs, our names)

`src/tricks/MoveList.ts` is the table; the in-game controls screen is generated from it. `tools/moves.mjs` presses all of them on
both keyboard layouts and on a pad: 177/177.

| Direction | Flip | Again | Grab | Grind |
|---|---|---|---|---|
| none | Bull Flip | Double Bull Flip | Seat Grab | Base Grind / Boardroom Slide |
| left | Bull Flip | Double Bull Flip | Armrest Grab | Side Hustle |
| right | Bear Flip | Double Bear Flip | Seat Grab | Back Office Slide |
| up | Moonshot | Double Moonshot | Headrest Grab | Front Load |
| down | Swivel | 360 Swivel | Caster Clutch | Tail Risk |
| up-left | Hard Fork | Caster Kick | Coffee Break | Overhang |
| up-right | Short Squeeze | Armrest Spin | Corner Office | Crooked Books |
| down-left | Stock Split | Stock Split 360 | Under the Desk | Soft Landing |
| down-right | Reverse Split | | Casual Friday | Margin Grind |

## Rules and structure

| | THPS 1+2 | | Ours |
|---|---|---|---|
| Run | Two minutes | [R] | Two minutes; an open line runs on past zero, up to 20 s |
| Goals per level (Warehouse) | Three score targets (10k / 50k / 100k), one-combo score (7.5k), five letters, five objects to find, five to smash, a named grind, a named gap, a hidden tape | [R] | Three score targets (10k / 50k / 100k), one-combo score (7.5k), six letters, five documents, two to smash, wallrides, all gaps, a hidden file, survive the clock |
| Unlocking | Some goals open the next level | [R] | Exits unlock story levels |
| Multiplier | x1 for one trick, x2 for two, and so on | [M] | Same |
| Repeats | Worth less each time; one guide gives 100/90/75/50/25% per level | [D]/[R] | The same steps, within a line |
| Bail | The line is lost and the special meter empties | [R] | Same, plus a loss from the bank (our own idea, keep) |
| Special meter | Filled by tricks, drains slowly, also raises top speed | [M]/[R] | Same; a special spends it |
| Skater stats | Ten or so, raised by finding stat points | [R] | Story upgrades only |
| Assist options | Turn off records | [R] | Same: a run with an assist on never becomes the high score |

## What the reviews say makes it good

- **Weight.** Gravity is stronger than in the originals, but you go faster and higher, so it is quicker, not floaty. [R]
- **Everything links.** Manuals, reverts and wallplants exist so a line never has to stop. Where a level's old layout breaks a line, reviewers notice. [R]
- **It punishes.** A bail costs the line, the meter and seconds off the clock. That is why a long line is exciting. [R]
- **Every surface has its own roll sound.** [R]
- **The camera is not mentioned by any review we read,** which is the best thing a camera can earn. [R]

## Found while comparing (fixed)

- **Balancing threw you off rails.** A second, invisible balance in `GrindSystem` ended the grind after a tenth of a second of A or D,
  with the meter on screen dead centre. Gone: a balanced grind now lasts to the end of the rail, and leaning one way tips you off in about a second.
- Story balance upgrades only ever reached that invisible balance. They now ease the real one.
- You no longer have to hold the grind button to stay on.

## Measured

Rider: Bob Burnquist, stats 4 to 5 of 10. The lens was solved from the moving floor (53 degrees, against the game's own setting of 54), which
gives metres from pixels. `tools/parity.mjs` takes the same measurements in our game and prints both columns; tolerance is 15% unless noted there.

| | THPS 1+2 | Ours before | Ours now |
|---|---|---|---|
| Cruise | 11.2 m/s; W adds almost nothing | 15 and rising | 12.2 |
| Standing to 10 m/s | 0.7 s | about 1 s | 0.6 s |
| Brake from 11 m/s | 0.4 s | 0.5 s | 0.4 s |
| Held turn | 104 deg/s at 9 m/s, 4.9 m radius | 166 deg/s at 13 | 108 at 9.6, 5.1 m |
| Ollie fires on | **release** | press | release |
| Charge | full after 0.3 s | 0.34 s | 0.3 s |
| Air, tap / full | 0.50 / 0.54 s | 0.55 / 0.65 | 0.50 / 0.58 |
| Height, tap / full | about 1.15 / 1.35 m | 1.5 / 1.9 | 1.3 / 1.7 |
| Fast spin | about 415 deg/s | **10** (broken) | 405 |
| Flip / double / grab | 100 / 500 / 300 | 500 / 1000 / 400 | 100 / 500 / 300 |
| 180 / 540 | 150 / 300 | 100 / 900 | 150 / 300 |
| Grind, lip, manual, points a second | 843 / 600 / 60 | 101 / 250 / 90 | 843 / 600 / 60 |
| Multiplier | x1 for the first trick, +1 for each after | started at x2, also grew with time | as THPS |
| Manual / grind / lip tips over untouched | 1.45 / 1.6 / 1.25 s | 1.6 / 2.6 / never | 1.5 / 1.7 / about 1.3 |
| A line banks | under 0.15 s after landing without a manual or revert | up to 2.2 s | 0.35 s |
| Bail | ragdoll, dead stop, back up after 2.5 to 2.9 s | arms up, kept rolling, 0.9 s | thrown off, stops, 2 s (ollie gets up sooner) |
| Special meter | 100 points fills about 3%; leaks about 1% a second; a bail empties it | 1.7%, no leak | as THPS |
| Lens | 54 degrees, does not change with speed | 58 to 63 | 54 to 55.5 |
| Camera | 4.15 m back, 2.0 m up, 9 degrees down, rider centred, head on the horizon | 3.3 m, 15 down, off centre | 4.2 m, 2.0 m, 8 down, centred |
| Camera in the air | rises, tips down 8 degrees more, settles 0.4 s after landing | **dropped and looked up** | rises, 10 degrees |
| Camera off a ramp | climbs until it looks straight down, turns with him, always the same distance | jumped to a spot over the coping | as THPS |
| Camera after a turn | catches up over about a third of a second | 0.07 s | 0.25 s |

Also seen, and now the same here: a flip that has not come round, a grab still held, or landing across your own line is a bail; hitting a wall
at an angle turns you along it; the half turn off a ramp is free and pays nothing; the points for the line sit under the rider's feet, gold while
live, blue when banked, red when lost; the balance arc is over his head on a grind and beside him in a manual; a ring shows where you will land.

**Different on purpose**

- **Pushing.** THPS pushes for you, always. The owner asked for "let go of W and roll to a stop", so that is the default; Options > Controls >
  Keep pushing turns the THPS way on.
- **Left and right off a ramp** carry you along to the next ramp (his request); in THPS they only spin you. Z and C spin.
- **A flip or grab with no direction** does nothing in THPS. Ours gives the basic one.
- **No switch stance**: an office chair swivels to face the way it is going.
- **Security.** THPS has nobody chasing you.

**Not measured**: repeat falloff (100/90/75/50/25% is from a guide), gravity directly, what higher stats do, wallride and wallplant timing, sound.

**His save.** His skater "Henry" hangs the game wherever it is loaded (even on the select screen); a pro was selected instead and left selected.
Players report the same with one clothing item, cured by changing it on another skater. Parks byte-identical; full backup beside the save.
