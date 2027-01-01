#!/usr/bin/env node
/**
 * MOVES — every button combo in the move list, pressed for real on both keyboard layouts and on a
 * pretend controller, checked against what the scoring system says came out.   node tools/moves.mjs
 */
import { openGame } from './lib-page.mjs';
const { page, errors, close } = await openGame();
const out = await page.evaluate(async () => {
  const H = window.__H, g = H.g, res = [];
  // A pretend Xbox controller. Buttons by standard index, axes by number.
  const pad = { id: 'Xbox Wireless Controller', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  let padOn = false; navigator.getGamepads = () => (padOn ? [pad] : []);
  const B = { flip: 2, grab: 1, grind: 3, ollie: 0, u: 12, d: 13, l: 14, r: 15 }, K = { flip: 'KeyQ', grab: 'KeyR', grind: 'KeyE', ollie: 'Space', u: 'KeyW', d: 'KeyS', l: 'KeyA', r: 'KeyD' };
  let mode = 'letters';
  const press = (k) => { if (padOn) { pad.buttons[B[k]].pressed = true; pad.buttons[B[k]].value = 1; } else H.down(K[k]); };
  const lift = (k) => { if (padOn) { pad.buttons[B[k]].pressed = false; pad.buttons[B[k]].value = 0; } else H.up(K[k]); };
  const seen = []; g.score.on?.((e) => { if (e.type === 'trick') seen.push(e.trick.id); });
  const hook = g.score.on ? null : (() => { const a = g.score.emit?.bind(g.score); if (a) g.score.emit = (e) => { if (e.type === 'trick') seen.push(e.trick.id); a(e); }; })(); void hook;
  const DIR = { '0,0': [], '-1,0': ['l'], '1,0': ['r'], '0,1': ['u'], '0,-1': ['d'], '-1,1': ['l', 'u'], '1,1': ['r', 'u'], '-1,-1': ['l', 'd'], '1,-1': ['r', 'd'] };
  const airborne = () => { H.clear(); g.controls.resetTransientState(); g.score.resetCombo?.(); g.score.bail?.('landing'); g.bailRecovery = 0; g.lastBailTime = -9; H.place(2, 2.4, 2, 0, 5); g.physics.setVelocity(g.chairBody, { x: 0, y: 7, z: 5 }); g.playerState.isGrounded = false; g.playerState.isAirborne = true; H.step(3); seen.length = 0; };
  const last = () => seen[seen.length - 1] ?? '-';
  const grindId = () => g.grindTrick?.id ?? '-';
  const row = (name, want, got) => res.push([want === got ? 'PASS' : 'FAIL', mode, name, want, got]);
  const M = window.__MOVES;
  g.police?.clear?.();
  for (mode of ['letters', 'arrows', 'pad']) {
    padOn = mode === 'pad';
    g.setGameplay({ ...g.gameplay, keys: mode === 'arrows' ? 'arrows' : 'letters' });
    Object.assign(K, mode === 'arrows' ? { flip: 'ArrowLeft', grab: 'ArrowRight', grind: 'ArrowUp' } : { flip: 'KeyQ', grab: 'KeyR', grind: 'KeyE' });
    H.step(4);
    for (const [button, table] of [['flip', M.FLIPS], ['grab', M.GRABS]]) for (const key of Object.keys(DIR)) {
      airborne(); for (const d of DIR[key]) press(d); press(button); H.step(3); lift(button); for (const d of DIR[key]) lift(d);
      row(`${button} ${key}`, table[key], last());
      const big = M.DOUBLES[table[key]];
      if (big && (button === 'flip' || key !== '0,0')) { H.step(2); for (const d of DIR[key]) press(d); press(button); H.step(3); lift(button); for (const d of DIR[key]) lift(d); row(`${button} ${key} x2`, big, last()); }
    }
    for (const s of M.SPECIALS) {
      const rev = Object.fromEntries(Object.entries(DIR).map(([k, v]) => [k, v[0]]));
      if (s.button === 'grind') continue;
      airborne(); g.specialMeter = 1; g.controls.setSpecialReady(true); g.playerState.hasSpecial = true;
      for (const q of s.seq) { press(rev[q]); H.step(3); lift(rev[q]); H.step(2); }
      press(s.button); H.step(2); lift(s.button); row(`special ${s.keys} ${s.button}`, s.id, last());
    }
    const ground = () => { H.clear(); g.bailRecovery = 0; H.place(2, 0.75, 2, 0, 9); H.step(8); seen.length = 0; };
    const tap = (k) => { press(k); H.step(2); lift(k); H.step(2); };
    for (const [name, seq, want] of [['up, down', ['u', 'd'], 'manual'], ['down, up', ['d', 'u'], 'nose_manual']]) { ground(); H.step(20); seq.forEach(tap); row(`manual ${name}`, want, last()); }
    for (const [pair, want] of Object.entries(M.FLATLAND)) { ground(); H.step(20); tap('u'); tap('d'); H.step(4); pair.split(',').forEach(tap); row(`in a manual: ${pair}`, want, last()); }
    // Grinds: on to the long rail with a direction held, then a change of grind.
    const rail = g.grindSystem.getRails().filter((q) => q.height < 1 && q.height > 0.5 && Math.abs(q.start.x) < 20).sort((a, b) => b.length - a.length)[0], v = rail.direction.clone(); v.y = 0; v.normalize();
    const onRail = (dirs, side = 0.05) => { H.clear(); H.step(56);        // a rail cannot be caught again for 0.8 s
      g.controls.resetTransientState();  g.bailRecovery = 0; H.place(rail.start.x + v.x * 2 - v.z * side, rail.start.y + 0.55, rail.start.z + v.z * 2 + v.x * side, Math.atan2(v.x, v.z), 9); g.playerState.isGrounded = false; g.playerState.isAirborne = true; H.step(1); seen.length = 0; for (const d of dirs) press(d); press('grind'); H.step(10); for (const d of dirs) lift(d); };
    for (const key of Object.keys(DIR)) { onRail(DIR[key]); row(`grind ${key}`, M.GRINDS[key], grindId()); lift('grind'); H.step(6); if (key === '0,0') row('stays on without holding', true, g.playerState.isGrinding); }
    for (const [pair, want] of Object.entries(M.GRIND_COMBOS)) { onRail(DIR['-1,0']); lift('grind'); H.step(24); pair.split(',').forEach(tap); row(`on a rail: ${pair}`, want, grindId()); }
    H.clear();
  }
  return res;
});
let bad = 0; for (const r of out) { if (r[0] === 'FAIL') bad++; if (r[0] === 'FAIL' || process.argv.includes('--all')) console.log(r.join('  ')); }
console.log(`${out.length - bad}/${out.length} combos correct`, errors.length ? errors : ''); await close(); process.exit(bad ? 1 : 0);
