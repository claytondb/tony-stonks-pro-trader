#!/usr/bin/env node
/**
 * QP ANGLE — ride a quarter pipe slightly off straight and measure the sideways throw.
 * A wall ride-up should keep the sideways part of the line you brought: 14 m/s at 8 degrees is
 * 1.9 m/s along the wall going in, so about 1.9 m/s along it in the air. More than that is the
 * ramp steering for you, and the player lands somewhere they did not aim.
 */
import { openGame } from './lib-page.mjs';
const { page, close } = await openGame();
const V = process.argv.includes('--trace');
const r = await page.evaluate((V) => { const H = window.__H, g = H.g; g.police.reset(); g.police = null; H.step(20); const out = [];
  for (const [n, x, z, yaw] of [['town-hall screen', 6, -21, Math.PI], ['server duct', -41, -18.4, Math.PI], ['pool deep end', 41, -13.6, Math.PI]]) for (const sp of [9, 13, 16]) for (const deg of [0, 4, 8, 15, 25]) {
    H.clear(); H.place(-8, 0.72, 0, 0, 0); H.step(30);   // let the steering ramp and the visual heading settle first
    const h = yaw + deg * Math.PI / 180, L = 6; H.place(x - Math.sin(h) * L, 0.72, z - Math.cos(h) * L, h, sp); H.step(1); H.down('KeyW'); let inV = null, air = null; const l = [];
    for (let i = 0; i < 90; i++) { H.step(); const p = H.pos(), v = H.vel(); if (V && deg === 4 && sp === 13 && z === -21) l.push([i, g.playerState.isGrounded ? 'G' : 'A', p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(2), v.x.toFixed(2), v.y.toFixed(1), v.z.toFixed(1), 'yaw', (H.yaw() * 57.3).toFixed(1), Math.round(g.surfaceAngle)].join(' ')); if (Math.abs(p.z - z) < 2.0 && inV === null) inV = v.x; if (!g.playerState.isGrounded && p.y > 1.8) { H.step(3); air = H.vel().x; break; } }
    H.releaseAll(); out.push({ n, sp, deg, in: inV === null ? null : +inV.toFixed(1), air: air === null ? null : +air.toFixed(1), l }); }
  return out; }, V);
let key = ''; for (const o of r) { const k = `${o.n} ${o.sp} m/s`; if (k !== key) { process.stdout.write(`\n${k.padEnd(26)}`); key = k; } process.stdout.write(` ${o.deg}°: ${o.in}→${o.air}`.padEnd(20)); if (o.l.length) console.log('\n' + o.l.slice(20, 40).join('\n')); }
console.log(); await close();
