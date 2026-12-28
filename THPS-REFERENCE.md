# THPS 1+2 reference, and how our game compares

Owner, 2026-12-27: play Tony Hawk's Pro Skater 1+2, take notes on what makes it good, match its controls, camera,
handling and goals, keep the button combos, give our own names to office-chair tricks, score both games, iterate.

**Status: from published sources only. The game has not been played yet** (see "Playing it"). Every line says how it is known:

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
| Hold A, let go | Crouch, then ollie | [D] crouch/jump, [?] fires on release | **Differs:** pops on the press, holding adds height. To settle by measuring |
| X + 8 directions | Flip tricks | [D] | Same. X again mid-trick upgrades it, as Left, X does there |
| B + 8 directions | Grab tricks, held | [D] | Same |
| Y + 8 directions | Grind type; none = straight | [D] | Same; none and side-on = slide |
| Two of X, B, Y on a rail | Change grind without an ollie | [D] | Same (new) |
| Up, Down / Down, Up | Manual / nose manual | [D]; one review has it the other way round | Same (was reversed) |
| Two of X, B, Y in a manual | Nine balance tricks | [D] | Same nine inputs (new) |
| Y beside a wall in the air; then A | Wallride; wallie | [D] | Same |
| A flying into a wall | Wallplant | [D] | Same |
| LB / RB | Fast spin; left stick also spins | [D] | Same |
| LT in vert air | Break out of vert | [D] | Same (new; X on the keyboard): lands past the foot of the ramp, facing the room |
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
| Goals per level (Warehouse) | Three score targets (10k / 50k / 100k), one-combo score (7.5k), five letters, five objects to find, five to smash, a named grind, a named gap, a hidden tape | [R] | Three score targets, one-combo score, six letters, five documents, two to smash, wallrides, all gaps, a hidden file, survive the clock |
| Unlocking | Some goals open the next level | [R] | Exits unlock story levels |
| Multiplier | Each trick adds; so does each gap and each half turn of spin | [D]/[R] | Each trick and gap; spin adds points. **Check spin** |
| Repeats | Worth less each time; one guide gives 100/90/75/50/25% per level | [D]/[R] | Halves within a line, then resets. **Harsher per line, softer per run** |
| Bail | The line is lost and the special meter empties | [R] | Same, plus a loss from the bank (our own idea, keep) |
| Special meter | Filled by tricks, drains slowly, also raises top speed | [R] | Filled by tricks, spent by a special. **No drain, no speed** |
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

## Playing it

`thps.py` (key presses into the game window, captures of that window only) launches and sees the game, but Steam on the owner's PC is set
to run as administrator, so Windows blocks key presses from an ordinary program. Waiting for the owner's OK to restart Steam without
that, for one session. His 2024 save is backed up beside the original as `SaveGames backup before Claude test 2026-12-27`.

To measure, in order: crouch and release timing; ollie height and airtime, tap and full; push acceleration and top speed; turn rate and radius; air spin rate;
gravity; rail capture distance; balance tip-over times; manual speed loss; revert window; camera distance, height, lag, field of view, and what it does in vert;
bail length; repeat falloff; spin multiplier; special fill, drain and speed.
