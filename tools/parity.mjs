#!/usr/bin/env node
/**
 * PARITY — our game measured the way THPS 1+2 was measured, side by side.   node tools/parity.mjs [--json FILE]
 *
 * The THPS column was read off 60 fps captures of the game itself on 2026-12-27 (THPS-REFERENCE.md says how).
 * Rider: a pro with middling stats (about 4 to 5 of 10). `tol` is how far ours may be before it counts as a miss:
 * most are 15%, which is about what the video measurement is good for.
 */
import { writeFileSync } from 'node:fs';
import { openGame } from './lib-page.mjs';
const { page, close } = await openGame();
const o = await page.evaluate(() => {
  const H = window.__H, g = H.g, o = {}; g.police?.clear?.(); g.police && (g.police.update = () => {});
  const DT = 1 / 60, sp = () => { const v = H.vel(); return Math.hypot(v.x, v.z); };
  // The longest clear straight in the level, found by riding it.
  const LANE = { x: 0, z: 0, yaw: 0, m: 0 };
  // Settle on the lane, not wherever the last test left him: that can be against a table, and a fall there eats the next test's first key.
  const reset = () => { H.clear(); H.place(LANE.x, 0.72, LANE.z, LANE.yaw, 0); g.controls.resetTransientState(); g.score.resetCombo?.(); g.bailRecovery = 0; g.lastBailTime = -9; H.step(40); };
  for (const x of [-12, -6, 0, 6, 12]) for (const z of [-12, -6, 0, 6, 12, 18]) for (let d = 0; d < 8; d++) {
    const yaw = d * Math.PI / 4; reset(); H.place(x, 0.72, z, yaw, 11); H.step(3); if (!g.playerState.isGrounded || Math.abs(g.surfaceAngle ?? 0) > 2) continue;
    H.down('KeyW'); let last = sp(), i = 0; const y0 = H.pos().y; for (; i < 170; i++) { H.step(1); const s = sp(); if (!g.playerState.isGrounded || Math.abs(H.pos().y - y0) > 0.03 || (g.surfaceAngle ?? 0) > 3 || last - s > 0.25 || Math.abs(Math.atan2(Math.sin(H.yaw() - yaw), Math.cos(H.yaw() - yaw))) > 0.04) break; last = s; }
    const q = H.pos(), m = Math.hypot(q.x - x, q.z - z); if (m > LANE.m + 0.5) Object.assign(LANE, { x, z, yaw, m });
  }
  o.lane = { ...LANE };
  const lane = (speed = 0) => { reset(); H.place(LANE.x, 0.72, LANE.z, LANE.yaw, speed); H.step(4); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // --- rolling
  lane(0); H.down('KeyW'); let t = 0, top = 0; o.to10 = null; for (let i = 0; i < 150; i++) { H.step(1); t += DT; const s = sp(); top = Math.max(top, s); if (o.to10 === null && s >= 10) o.to10 = +t.toFixed(2); } o.cruise = +top.toFixed(1);
  lane(11); H.down('KeyS'); t = 0; while (sp() > 0.6 && t < 4) { H.step(1); t += DT; } o.brake = +t.toFixed(2);
  lane(11); H.down('KeyW'); H.step(20); H.down('KeyD'); H.step(40); let y0 = H.yaw(), a = 0, ss = 0; for (let i = 0; i < 40; i++) { H.step(1); const y = H.yaw(); a += Math.abs(wrap(y - y0)); y0 = y; ss += sp(); } o.turn = Math.round(a / (40 * DT) * 57.3); o.turnSpeed = +(ss / 40).toFixed(1); o.radius = +(o.turnSpeed / (o.turn / 57.3)).toFixed(1);
  // --- ollies
  const hop = (holdMs) => { lane(10); H.down('KeyW'); H.step(10); const y = H.pos().y; H.down('Space'); const n = Math.round(holdMs / 1000 / DT); let left = null, land = null, hi = 0, rel = null; for (let i = 0; i < 160; i++) { if (i === n) { H.up('Space'); rel = i; } H.step(1); if (left === null && !g.playerState.isGrounded) left = i; if (left !== null) { hi = Math.max(hi, H.pos().y - y); if (g.playerState.isGrounded && i > left + 6) { land = i; break; } } } return { air: +((land - left) * DT).toFixed(2), hi: +hi.toFixed(2), fromPress: Math.round(left * DT * 1000), beforeRelease: rel === null || left < rel }; };
  const tap = hop(50), full = hop(600), mid = hop(300); o.tapAir = tap.air; o.tapHigh = tap.hi; o.fullAir = full.air; o.fullHigh = full.hi; o.midHigh = mid.hi; o.release = full.beforeRelease ? 'press' : 'release';
  // --- spins in a flat ollie, degrees per second
  const spin = (key) => { lane(10); H.down('Space'); H.step(20); H.up('Space'); H.step(6); H.down(key); H.step(6); let y = H.yaw(), a = 0, n = 0; while (!g.playerState.isGrounded && n < 14) { H.step(1); const z = H.yaw(); a += Math.abs(wrap(z - y)); y = z; n++; } H.releaseAll(); return Math.round(a / (n * DT) * 57.3); };
  o.spinFast = spin('KeyC'); o.spinTurn = spin('KeyD');
  // --- what things are worth
  const base = () => Math.round(g.score.basePoints ?? 0);
  const trick = (keys, hold = 3) => { reset(); H.place(LANE.x, 2.6, LANE.z, LANE.yaw, 6); g.physics.setVelocity(g.chairBody, new H.V(Math.sin(LANE.yaw) * 6, 5, Math.cos(LANE.yaw) * 6)); g.playerState.isGrounded = false; g.playerState.isAirborne = true; H.step(2); const b = base(); for (const k of keys.dirs) H.down(k); H.down(keys.b); H.step(hold); H.up(keys.b); for (const k of keys.dirs) H.up(k); const p = base() - b; let q = p; if (keys.again) { H.step(3); for (const k of keys.dirs) H.down(k); H.down(keys.b); H.step(3); H.up(keys.b); for (const k of keys.dirs) H.up(k); q = base() - b; } return { p, q }; };
  const f = trick({ dirs: ['KeyA'], b: 'KeyQ', again: true }); o.flip = f.p; o.double = f.q; o.grab = trick({ dirs: ['KeyD'], b: 'KeyR' }).p;
  const rate = (seconds) => { const b = base(), n = Math.round(seconds / DT); H.step(n); return Math.round((base() - b) / seconds); };
  g.balance.perfect = true;
  const rail = [...g.grindSystem.getRails()].filter((q) => q.height < 1.6).sort((x, y) => y.length - x.length)[0], v = rail.direction.clone(); v.y = 0; v.normalize();
  const onRail = () => { reset(); H.step(20); H.place(rail.start.x + v.x, rail.start.y + 0.5, rail.start.z + v.z, Math.atan2(v.x, v.z), 9); g.playerState.isGrounded = false; g.playerState.isAirborne = true; H.step(1); H.down('KeyE'); H.step(2); H.up('KeyE'); };
  onRail(); H.step(6); o.grindRate = rate(0.8);
  lane(10); H.down('KeyW'); H.step(3); H.up('KeyW'); H.step(2); H.down('KeyS'); H.step(3); H.up('KeyS'); H.step(10); o.manualOn = g.playerState.isManualing; o.manualRate = rate(0.8);
  g.balance.perfect = false;
  // --- balance left alone
  const tip = (enter, on) => { const r = []; for (let k = 0; k < 15 && r.length < 7; k++) { enter(); let n = 0; while (on() && n < 600) { H.step(1); n++; } if (g.bailRecovery > 0) r.push(n * DT); } r.sort((x, y) => x - y); return r.length ? +r[r.length >> 1].toFixed(2) : 99; };
  const setRail = g.grindSystem; void setRail;
  o.manualTip = tip(() => { lane(10); H.down('KeyW'); H.step(3); H.up('KeyW'); H.step(2); H.down('KeyS'); H.step(3); H.up('KeyS'); H.step(4); }, () => { const p = H.pos(); if (Math.hypot(p.x - LANE.x, p.z - LANE.z) > LANE.m * 0.7) g.physics.setPosition(g.chairBody, new H.V(LANE.x, p.y, LANE.z)); return g.playerState.isManualing; });
  const len = rail.length; rail.length *= 6; rail.end = rail.start.clone().addScaledVector(rail.direction, rail.length); o.grindTip = tip(() => { onRail(); }, () => g.playerState.isGrinding); rail.length = len; rail.end = rail.start.clone().addScaledVector(rail.direction, len);
  // --- a bail
  lane(10); g.score.addTrick?.({ id: 'x', name: 'x', basePoints: 10, kind: 'flip' }); g.bail('landing'); let n = 0; while (g.bailRecovery > 0 && n < 400) { H.step(1); n++; } o.bail = +(n * DT).toFixed(2);
  // --- camera, rolling straight, then through an ollie, then out of a turn
  const cam = () => { const c = g.camera.position, p = H.pos(), d = new H.V(); g.camera.getWorldDirection(d); return { flat: Math.hypot(c.x - p.x, c.z - p.z), up: c.y - (p.y - 0.5), pitch: -Math.asin(d.y) * 57.3, yaw: Math.atan2(d.x, d.z) }; };
  lane(10); H.down('KeyW'); H.step(60); let c = cam(); o.camBack = +c.flat.toFixed(2); o.camUp = +c.up.toFixed(2); o.camPitch = +c.pitch.toFixed(1); o.fov = +g.camera.fov.toFixed(1);
  H.down('Space'); H.step(20); H.up('Space'); let mx = -99, mn = 99; for (let i = 0; i < 50; i++) { H.step(1); const q = cam(); mx = Math.max(mx, q.pitch); mn = Math.min(mn, q.pitch); } o.airPitch = +(Math.abs(mx - c.pitch) > Math.abs(mn - c.pitch) ? mx - c.pitch : mn - c.pitch).toFixed(1);
  lane(10); H.down('KeyW'); H.step(20); H.down('KeyD'); H.step(70); H.up('KeyD'); H.step(6); const e0 = Math.abs(wrap(cam().yaw - H.yaw())); n = 0; while (Math.abs(wrap(cam().yaw - H.yaw())) > e0 * 0.37 && n < 200) { H.step(1); n++; } o.recentre = +(n * DT).toFixed(2);
  H.releaseAll(); return o;
});
const T = [
  ['Rolling'], ['Cruise speed, m/s', 'cruise', 11.2], ['Standing to 10 m/s, s', 'to10', 0.75, .25], ['Braking from 11 m/s, s', 'brake', 0.42, .3],
  ['Turn rate held, deg/s', 'turn', 104], ['Speed while turning, m/s', 'turnSpeed', 9.0], ['Turn radius, m', 'radius', 4.9],
  ['Ollie'], ['Pops on', 'release', 'release'], ['Tap: air time, s', 'tapAir', 0.50], ['Tap: height, m', 'tapHigh', 1.15, .3], ['Full: air time, s', 'fullAir', 0.54], ['Full: height, m', 'fullHigh', 1.35, .3],
  ['Spins'], ['Fast spin, deg/s', 'spinFast', 415, .2],
  ['Scoring'], ['Flip', 'flip', 100, .01], ['Double flip', 'double', 500, .01], ['Grab', 'grab', 300, .01], ['Grind, points/s', 'grindRate', 843], ['Manual, points/s', 'manualRate', 60],
  ['Balance, nobody correcting'], ['Manual tips after, s', 'manualTip', 1.45, .2], ['Grind tips after, s', 'grindTip', 1.6, .2],
  ['Bail'], ['Time lost, s', 'bail', 2.6, .3],
  ['Camera'], ['Lens, degrees', 'fov', 54, .05], ['Behind the rider, m', 'camBack', 4.15], ['Above the floor, m', 'camUp', 2.0], ['Looking down, degrees', 'camPitch', 9.0, .25], ['Extra tilt in the air, degrees', 'airPitch', 8.0, .35], ['Settles after a turn, s', 'recentre', 0.33, .35],
];
// Where the owner asked for something else after playing it (faster, quicker up again, a lens that opens with speed), his number is the one to hold.
const OURS = { cruise: 13.8, to10: 0.52, turnSpeed: 10.7, radius: 5.7, bail: 1.5, fov: 63.4 };
let hit = 0, all = 0; console.log(`${''.padEnd(34)}${'THPS'.padStart(9)}${'ours'.padStart(9)}`);
for (const [n, k, thps, tol = .15] of T) { const want = OURS[k] ?? thps; if (!k) { console.log(`\n${n}`); continue; } all++; const got = o[k], ok = typeof want === 'string' ? got === want : Math.abs(got - want) <= Math.abs(want) * tol + 1e-9; if (ok) hit++; console.log(`${ok ? '  ' : 'x '}${n.padEnd(32)}${String(thps).padStart(9)}${String(got).padStart(9)}${k in OURS ? '   ours on purpose' : ''}`); }
console.log(`\n${hit} of ${all} within tolerance`); const i = process.argv.indexOf('--json'); if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify({ ours: o, table: T }, null, 1));
if (process.argv.includes('--raw')) console.log(o);
await close();
