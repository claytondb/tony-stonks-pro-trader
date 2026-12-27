#!/usr/bin/env node
/**
 * REGION SWERVE — the swerving agent of tools/probes/swerve-play.js, attributed by region.
 *
 *   node tools/region-swerve.mjs --agents 24 --seconds 40 --seeds 3 --out results/x.json
 *
 * Agents spawn in every region of the office (atrium, mezzanine, pool, server room) and are
 * free to roam; every event is billed to the region it happened IN, per minute spent there.
 *
 * TWO HIT NUMBERS, because the old one was suspect:
 *   hardHit  horizontal speed lost > 2.5 m/s in one grounded frame (the historical metric). It also
 *            fires when a transition turns speed into height, which is not a hit at all.
 *   slam     the same, but the 3D speed has to drop too and the frame may not be a touchdown.
 *            That is a wall, a prop or a corner — what a player calls hitting something.
 */
import { openGame } from './lib-page.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const AGENTS = +arg('agents', 24), SECONDS = +arg('seconds', 40), SEEDS = +arg('seeds', 3), OUT = arg('out', null);
const SPAWNS = [
  { name: 'atrium', r: [-20, 20, -20, 20], y: 0 }, { name: 'mezzanine', r: [-20, 20, 7, 21], y: 4.2 },
  { name: 'pool', r: [37, 45, -13, 5], y: 0 }, { name: 'server', r: [-47, -35, -17, 11], y: 0 },
];
const only = arg('only', null);
const { page, errors, close } = await openGame();
const agg = {}; const events = []; const occ = {};
for (let s = 0; s < SEEDS; s++) for (const sp of SPAWNS) {
  if (only && sp.name !== only) continue;
  const r = await page.evaluate(({ sp, seed0, AGENTS, SECONDS }) => {
    const H = window.__H, g = H.g, DT = H.DT, V = H.V;
    let seed = seed0; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const reg = {}; const R = (n) => (reg[n] ??= { sec: 0, hard: 0, slam: 0, air: 0, qpAir: 0, grind: 0, wallride: 0, bail: 0, stuck: 0, dist: 0, combo: 0 });
    const ev = []; const occ = {};
    const cast = (h, y, max) => { const p = H.pos(); const d = g.physics.castRay({ x: p.x, y: p.y - 0.7 + y, z: p.z }, { x: Math.sin(h), y: 0, z: Math.cos(h) }, max, g.chairBody); return d === null ? max : d; };
    for (let a = 0; a < AGENTS; a++) {
      let x = 0, z = 0;
      for (let k = 0; k < 80; k++) {
        x = sp.r[0] + rnd() * (sp.r[1] - sp.r[0]); z = sp.r[2] + rnd() * (sp.r[3] - sp.r[2]);
        const hit = g.physics.raycastGround(new V(x, sp.y + 3.0, z), 4);
        if (hit && Math.abs(hit.point.y - sp.y) < 0.12 && [0, 1.57, 3.14, -1.57].every((h) => g.physics.castRay({ x, y: sp.y + 0.9, z }, { x: Math.sin(h), y: 0, z: Math.cos(h) }, 1.5) === null)) break;
      }
      H.clear(); H.place(x, sp.y + 0.75, z, rnd() * 6.28 - 3.14); H.step(10); H.down('KeyW');
      let tk = null, seg = 0, target = 0, wasAir = false, airT = 0, tt = false, prevSurf = 0, wasBail = false, wasGr = false, wasWr = false, last = -99, p2 = 0, p3 = 0, slow = 0, inHit = false, inSlam = false;
      for (let i = 0; i < SECONDS * 60; i++) {
        const t = i * DT, p = H.pos(), v = H.vel(), speed = Math.hypot(v.x, v.z), h = H.yaw();
        seg -= DT; if (seg <= 0) { target = rnd() < 0.3 ? 0 : rnd() * 2 - 1; seg = 0.5 + rnd() * 1.6; }
        let want = target;
        if (i % 6 === 0 && rnd() < 0.5) { let bh = 0, bd = -1; for (const o of [-1, -0.5, 0, 0.5, 1]) { const d = cast(h + o, 0.9, 30); if (d > bd + 0.5) { bd = d; bh = o; } } want = want * 0.6 + Math.max(-1, Math.min(1, bh * 1.5)) * 0.4; }
        const look = speed * 0.9 + 2; if (cast(h, 0.9, look) < look) want = cast(h + 0.6, 0.9, look) > cast(h - 0.6, 0.9, look) ? 1 : -1;
        const key = g.grindSystem.isGrinding() ? null : want > 0.33 ? 'KeyA' : want < -0.33 ? 'KeyD' : null;
        if (key !== tk) { if (tk) H.up(tk); if (key) H.down(key); tk = key; }
        if (g.playerState.isGrounded && speed > 3) { const lo = cast(h, 0.25, speed * 0.35), hi = cast(h, 1.6, speed * 0.35); if (lo < speed * 0.35 && hi >= speed * 0.35 && rnd() < 0.65 / 6) H.down('Space'); else H.up('Space'); } else H.up('Space');
        const pr = g.grindSystem.probeRail(new V(p.x, p.y, p.z), new V(v.x, v.y, v.z));
        if (pr && pr.horizontalDist < 1.7) H.down('KeyE'); else if (!g.grindSystem.isGrinding()) H.up('KeyE');
        H.step();
        const q = H.pos(), w = H.vel(), rn = H.region(q), b = R(rn); b.sec += DT; { const c = `${q.y > 3.6 && Math.abs(q.x) < 23.2 ? 'm' : 'g'},${Math.round(q.x / 2) * 2},${Math.round(q.z / 2) * 2}`; occ[c] = (occ[c] ?? 0) + DT; }
        const gr = g.grindSystem.isGrinding(), wr = !!g.wallriding, air = !g.playerState.isGrounded && !gr;
        if (air && !wasAir) { airT = 0; tt = prevSurf > 30; } if (air) airT += DT;
        if (!air && wasAir && airT > 0.35) { b.air++; if (tt) b.qpAir++; last = t; }
        if (gr && !wasGr) { b.grind++; last = t; } if (wr && !wasWr) { b.wallride++; last = t; }
        const s2 = Math.hypot(w.x, w.z), s3 = Math.hypot(w.x, w.y, w.z), G = g.playerState.isGrounded && !gr;
        const hh = G && p2 - s2 > 2.5, sl = hh && !wasAir && p3 - s3 > 2.5;
        if (hh && !inHit) b.hard++; if (sl && !inSlam) { b.slam++; ev.push([rn, +q.x.toFixed(1), +q.y.toFixed(1), +q.z.toFixed(1), +p2.toFixed(1), +s2.toFixed(1)]); }
        inHit = hh; inSlam = sl;
        slow = s2 < 1 ? slow + DT : 0; if (slow > 1.5) { b.stuck++; slow = 0; ev.push(['STUCK:' + rn, +q.x.toFixed(1), +q.y.toFixed(1), +q.z.toFixed(1), g.bailRecovery > 0 ? 'bail' : '']); }
        const bl = (g.bailRecovery ?? 0) > 0; if (bl && !wasBail) b.bail++; wasBail = bl;
        if (t - last < 2.6) b.combo += DT; b.dist += s2 * DT;
        prevSurf = g.playerState.isGrounded ? (g.surfaceAngle ?? 0) : prevSurf; p2 = s2; p3 = s3; wasAir = air; wasGr = gr; wasWr = wr;
      }
      H.releaseAll(); H.step(2);
    }
    return { reg, ev, occ };
  }, { sp, seed0: 12345 + s * 7919, AGENTS, SECONDS });
  for (const [n, b] of Object.entries(r.reg)) { const a = (agg[n] ??= {}); for (const [k, v] of Object.entries(b)) a[k] = (a[k] ?? 0) + v; }
  events.push(...r.ev); for (const [k, v] of Object.entries(r.occ)) occ[k] = (occ[k] ?? 0) + v;
}
const rows = {};
for (const [n, a] of Object.entries(agg)) { const m = a.sec / 60, pm = (k) => +(a[k] / m).toFixed(2); rows[n] = { min: +m.toFixed(1), hardHit: pm('hard'), slam: pm('slam'), air: pm('air'), qpAir: pm('qpAir'), grind: pm('grind'), wallride: pm('wallride'), bail: pm('bail'), stuck: pm('stuck'), speed: +(a.dist / a.sec).toFixed(1), combo: +(a.combo / a.sec).toFixed(2) }; }
console.table(rows);
// Slam hot spots: 2 m cells with the most slams.
const cells = {}; for (const e of events) { if (String(e[0]).startsWith('STUCK')) continue; const k = `${e[0]} ${Math.round(e[1] / 2) * 2},${Math.round(e[3] / 2) * 2}`; cells[k] = (cells[k] ?? 0) + 1; }
console.log('hot spots:', Object.entries(cells).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${k}×${n}`).join('  '));
const stuck = events.filter((e) => String(e[0]).startsWith('STUCK')); if (stuck.length) console.log('stuck:', JSON.stringify(stuck.slice(0, 12)));
// Heatmap: 2 m cells, share of the median cell's time. '.' = nobody went there.
if (process.argv.includes('--heat')) for (const [lay, x0, x1, z0, z1] of [['g', -48, 48, -22, 22], ['m', -22, 22, 6, 22]]) {
  const vals = Object.entries(occ).filter(([k]) => k.startsWith(lay)).map(([, v]) => v).sort((a, b) => a - b); const med = vals[vals.length >> 1] || 1;
  console.log(`heat ${lay === 'g' ? 'ground (x -48..48 across, z -22 top)' : 'mezzanine'}`);
  for (let z = z0; z <= z1; z += 2) { let l = String(z).padStart(4) + ' '; for (let x = x0; x <= x1; x += 2) { const v = (occ[`${lay},${x},${z}`] ?? 0) / med; l += v === 0 ? ' .' : v < 0.15 ? ' -' : v < 0.6 ? ' o' : v < 2 ? ' O' : ' #'; } console.log(l); }
}
if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 5));
if (OUT) { mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, JSON.stringify({ rows, events, occ, errors }, null, 1)); }
await close();
