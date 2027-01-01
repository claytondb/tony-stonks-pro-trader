#!/usr/bin/env node
/** CHECK — everything that must pass before a commit is pushed. Build first, then each test on that build.   npm run check */
import { spawnSync } from 'node:child_process';
const STEPS = [
  ['build', 'npm', ['run', 'build']], ['unit tests', 'npx', ['vitest', 'run']],
  ['button combos', 'node', ['tools/moves.mjs']], ['options', 'node', ['tools/options.mjs']],
  ['session and saves', 'node', ['tools/session-end.mjs'], /FAIL/], ['every level loads', 'node', ['tools/smoke-levels.mjs'], /FAIL/],
  ['matches THPS', 'node', ['tools/parity.mjs'], null, /(\d+) of \1 within/],
  ['feel', 'node', ['tools/feel.mjs'], null, /FEEL VERDICTS: none/], ['getting stuck', 'node', ['tools/stucktest.mjs'], null, /"trappedCount": 0/],
  ['nothing drawn late', 'node', ['tools/first-draws.mjs', '--levels', 'ch1_office,ch1_garage,ch2_downtown,story_2_stairwell,story_3_lobby,story_4_highway,story_5_home,story_6_forest,story_7_trainyard,story_8_rooftops,story_9_finale,park:sample-friday,park:sample-sky,park:sample-lunch']],
  ['between the levels', 'node', ['tools/career.mjs']],
  ['every gap can be cleared', 'node', ['tools/gaps.mjs']],
  ['every exit works, twice', 'node', ['tools/exits.mjs']],
  ['the levels flow', 'node', ['tools/flow.mjs', '--riders', '8', '--min', '64'], null, /every level at/],
  ['the getaway', 'node', ['tools/getaway.mjs']],
  ['the floor planner', 'node', ['tools/park.mjs']],
  ["the story's places skate", 'node', ['tools/place-test.mjs', 'all']],
];
let bad = 0;
for (const [name, cmd, args, mustNot, must] of STEPS) {
  const t = Date.now(), r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 900000 }), out = `${r.stdout}${r.stderr}`;
  const ok = (must ? must.test(out) : r.status === 0) && !(mustNot && mustNot.test(out));
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${Math.round((Date.now() - t) / 1000)} s)`);
  if (!ok) { bad++; console.log(out.split('\n').slice(-25).join('\n')); }
}
process.exit(bad ? 1 : 0);
