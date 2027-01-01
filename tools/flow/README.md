# tools/flow: where the line goes, and what stands on it

David, January 2027: "The level design is still pretty bad. The flow is just bad. Find a way to objectively run through the levels and identify the
best flow for the player, and then build the level architecture and place items aligning with that flow."

1. `tools/flow.mjs` rides a level in the real game the way a person does (looks ahead, picks something, lines it up, looks up again) and
   scores it: things to do a minute, how many in a row, time with nothing to do, how often he is stopped dead. **FLOW, 0 to 100.**
2. `survey.mjs DIR` asks the physics for every floor under every half metre, with nothing free-standing in the level.
3. `route.py DIR ROUTES.json` anneals a closed line through that bare building: turns the chair can hold at speed, room either side, nothing it
   cannot climb, as much of the floor and as much straight as it can get. `--seed N` for another try.
4. `dress.py DIR ROUTES.json PLANS.json` puts pairs of ramps, tables, rails and ledges on the line about nine metres apart (two thirds of a
   second), by dynamic programming. Rails bend with the corners. Letters, papers and things to smash go on the line too.
5. `tools/flow.mjs --plans PLANS.json --json RIDES.json` rides them without a rebuild.
6. `fill.py DIR PLANS.json RIDES.json FULL.json` adds side pieces where riders ran out of things to do, pointed back at the line.
7. `keep.py DIR src/world/flow/plans.ts PLANS RIDES [PLANS RIDES ...]` keeps the best of however many, names the gaps, chooses the start.

Then bake the light of what changed (`tools/bake-light.mjs --only ID`). In the game: `src/world/flow/` (`Line` the lane kept clear, `Dress` the pieces
in each level's materials, `Trail` the coins). Needs python with numpy and numba.

What the rides found that no plan could fix, and was changed in the buildings: the shelf behind every bank (`LevelKit.backstop`), kickers with a wall
for a back (`PlaceKit.kicker`), ramps that only sometimes threw him (`Game.throwOffLip`), the alleys between the roofs, the drawbridge.
The stairwell is one way down and has no loop; it is as it was.

Sixteen riders a level, the release before and this one (four riders is a noisy score: give or take ten):

| | before | after | nothing to do, before | after |
|---|---|---|---|---|
| Office | 77 | 80 | 29% | 30% |
| Garage | 59 | 75 | 38% | 25% |
| Downtown | 61 | 86 | 44% | 25% |
| Stairwell (not changed) | 66 | 65 | 32% | 37% |
| Lobby | 53 | 86 | 55% | 22% |
| Highway | 58 | 78 | 37% | 18% |
| Home | 50 | 70 | 59% | 26% |
| Forest | 61 | 72 | 44% | 28% |
| Trainyard | 76 | 78 | 30% | 25% |
| Rooftops | 42 | 78 | 53% | 21% |
| Pier | 61 | 78 | 39% | 20% |
