#!/usr/bin/env node
/**
 * PLACE TEST — can a level be skated? Written for the story's places; works on any level, and on planned floors (park:UID, park:everything).   node tools/place-test.mjs LEVEL|all [--grid 2.5] [--bot 60]
 *   traps    drop the chair on every floor of a grid, push four ways, then hop four ways; nowhere may it go less than 2.5 m every time
 *   rails    nothing solid may stand in the way of anybody grinding one, and there must be room to get to an end of it
 *   handrails  the chair keeps to a sloping rail all the way down it
 *   pickups  letters, cash and the hidden file must hang where a rider can be: not in a wall, and with ground or a rail under them
 *   bot      three riders who push, and steer off whatever is ahead, for N seconds each; the average: how far, how fast, how long at a standstill, whether he ever left the level
 */
import { openGame } from './lib-page.mjs';
if (process.argv[2] === 'all') {      // every place, one after another; only what failed is worth reading
  const { spawnSync } = await import('node:child_process'); let bad = 0; for (const l of ['ch2_downtown', 'story_3_lobby', 'story_4_highway', 'story_5_home', 'story_6_forest', 'story_7_trainyard', 'story_8_rooftops', 'story_9_finale', 'park:sample-friday', 'park:sample-sky', 'park:sample-lunch', 'park:everything']) { const r = spawnSync('node', [new URL(import.meta.url).pathname, l, '--grid', '3.5', '--bot', '60'], { encoding: 'utf8' }); if (r.status) bad++; console.log(l, r.status ? '\n' + r.stdout : 'PASS'); } process.exit(bad ? 1 : 0);
}
const id = process.argv[2], arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : +process.argv[i + 1]; };
const { page, errors, close } = await openGame({ level: id === 'park:everything' ? 'park_square' : id }); let bad = 0;
// One of each thing on the floor planner's shelf, set out in rows with room to get between them.
if (id === 'park:everything') await page.evaluate(() => {
  const P = window.__park, list = P.PIECES.filter((p) => !p.kind).map((p) => ({ p, w: p.foot[1] - p.foot[0], d: p.foot[3] - p.foot[2] })).sort((a, b) => b.d - a.d), park = P.emptyPark('square', 'Everything'); let x = -24, z = -24, deep = 0; const S = 1.9;
  for (const { p, w, d } of list) { if (x + w > 24.5) { x = -24; z += deep + S; deep = 0; } park.pieces.push({ id: p.id, x: Math.ceil((x - p.foot[0]) * 2) / 2, y: 0, z: Math.ceil((z - p.foot[2]) * 2) / 2, turn: 0 }); x += w + S; deep = Math.max(deep, d); }
  park.pieces[0].x = 24.5; park.pieces[0].z = 24.5; park.uid = 'everything'; P.tryOut(park); const g = window.__H.g; g.loadLevel('park:everything'); g.isRunning = false; window.__far = z + deep; });
const say = (ok, name, text) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${text}`); };
await page.evaluate(() => { const H = window.__H, g = H.g; g.police?.clear?.(); g.isPaused = false; g.chaseMechanic?.stop?.();
  H.down1 = (x, y, z, d = 40) => { const r = g.physics.castRay({ x, y, z }, { x: 0, y: -1, z: 0 }, d, g.chairBody); return r === null ? null : y - r; }; H.ray = (o, d, l) => g.physics.castRay({ x: o[0], y: o[1], z: o[2] }, { x: d[0], y: d[1], z: d[2] }, l, g.chairBody);
  // The physics answers no questions before its first step.
  H.step(30); });
const B = await page.evaluate(() => { const l = window.__H.g.currentStoryLevel?.bounds ?? null, i = window.__H.g.officeInterior; const b = l ?? { minX: -i.size.width / 2, maxX: i.size.width / 2, minZ: -i.size.depth / 2, maxZ: i.size.depth / 2 }; return { ...b, top: (i?.size.height ?? 12) - 0.3 }; });
{ // ---- traps
  const step = arg('grid', 2.5), pts = []; for (let x = B.minX + 1; x < B.maxX - 0.5; x += step) for (let z = B.minZ + 1; z < B.maxZ - 0.5; z += step) pts.push([x, z]);
  const traps = []; let n = 0, off = 0;
  for (let i = 0; i < pts.length; i += 40) { const r = await page.evaluate(([pts, B]) => { const H = window.__H, g = H.g, out = [], floors = (x, z) => { const ys = []; let y = B.top; for (let k = 0; k < 4 && y > 0; k++) { const f = H.down1(x, y, z); if (f === null) break; const head = H.ray([x, f + 0.3, z], [0, 1, 0], 1.6); if (head === null && f < B.top - 0.5) ys.push(f); y = f - 0.25; } return ys; };
    for (const [x, z] of pts) for (const y of floors(x, z)) { // not inside or hard up against something
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const h = H.ray([x, y + 0.75, z], [a, 0, b], 0.5); return h !== null; })) continue;
      let best = 0; for (let h = 0; h < 4 && best < 2.5; h++) { H.clear(); H.place(x, y + 0.72, z, h * Math.PI / 2 + 0.3, 0); H.down('KeyW'); for (let s = 0; s < 6 && best < 2.5; s++) { H.step(20); const p = H.pos(); best = Math.max(best, Math.hypot(p.x - x, p.z - z)); } H.releaseAll(); }
      // Walled in on a desk, a player hops out. Only somewhere he cannot even do that is a trap.
      for (let h = 0; h < 4 && best < 2.5; h++) { H.clear(); H.place(x, y + 0.72, z, h * Math.PI / 2 + 0.3, 0); H.step(6); H.down('KeyW'); H.down('Space'); H.step(34); H.up('Space'); for (let s = 0; s < 6 && best < 2.5; s++) { H.step(20); const p = H.pos(); best = Math.max(best, Math.hypot(p.x - x, p.z - z)); } H.releaseAll(); }
      const p = H.pos(); out.push([+x.toFixed(1), +y.toFixed(2), +z.toFixed(1), +best.toFixed(2), p.y < -1 ? 1 : 0]); }
    return out; }, [pts.slice(i, i + 40), B]); for (const t of r) { n++; if (t[3] < 2.5) traps.push(t.slice(0, 4)); off += t[4]; } }
  say(!traps.length && !off, 'traps', `${n} spots tried, ${traps.length} traps, ${off} fell out of the world${traps.length ? '  ' + JSON.stringify(traps.slice(0, 14)) : ''}`);
}
{ // ---- rails
  const r = await page.evaluate(() => { const H = window.__H, g = H.g, out = []; for (const q of g.grindSystem.rails) { const a = q.start, b = q.end, L = a.distanceTo(b), d = b.clone().sub(a).normalize(); let hit = null; for (const [o, dir] of [[a, d], [b, d.clone().negate()]]) { const h = H.ray([o.x + dir.x * 0.05, o.y + 0.55, o.z + dir.z * 0.05], [dir.x, dir.y, dir.z], L - 0.1); if (h !== null) hit = h; } out.push({ L, hit, at: [a.x, a.y, a.z, b.x, b.y, b.z].map((v) => +v.toFixed(1)) }); } return out; });
  const no = r.filter((q) => q.hit !== null && q.L > 1.5), sum = r.reduce((s, q) => s + q.L, 0); say(!no.length, 'rails', `${r.length} edges, ${Math.round(sum)} m; ${no.length} with something standing on them${no.length ? '  ' + JSON.stringify(no.slice(0, 8).map((q) => [q.at, +q.hit.toFixed(1)])) : ''}`);
}
{ // ---- handrails: held on the rail from top to bottom, not at its average height
  const r = await page.evaluate(() => { const H = window.__H, g = H.g, S = g.grindSystem.rails.filter((q) => Math.abs(q.start.y - q.end.y) > 0.4 && q.length > 2.5 && Math.abs(q.direction.y) < 0.75).slice(0, 12), out = []; for (const q of S) { const hi = q.start.y > q.end.y ? q.start : q.end, lo = hi === q.start ? q.end : q.start, d = lo.clone().sub(hi); d.y = 0; d.normalize(); H.clear(); g.grindSystem.grindCooldown = 0; H.place(hi.x + d.x * 0.5, hi.y + 0.4, hi.z + d.z * 0.5, Math.atan2(d.x, d.z), 9); g.playerState.isGrounded = false; g.playerState.isAirborne = true; H.down('KeyE'); let on = 0, off = 0; for (let i = 0; i < 90; i++) { H.step(1); const s = g.grindSystem.getState(); if (!s.isGrinding || !s.rail) { if (on > 1) break; continue; } on++; if (on > 1) off = Math.max(off, Math.abs(H.pos().y - 0.3 - (s.rail.start.y + (s.rail.end.y - s.rail.start.y) * s.progress))); } H.releaseAll(); out.push({ at: [hi.x, hi.y, hi.z].map((v) => +v.toFixed(1)), on, off: +off.toFixed(2) }); } H.clear(); return out; });
  const no = r.filter((q) => q.on < 5 || q.off > 0.06); say(!no.length, 'handrails', `${r.length} sloping rails ridden; ${no.length ? 'wrong on ' + JSON.stringify(no) : 'on the rail all the way'}`);
}
{ // ---- pickups, plants, the way out
  const r = await page.evaluate(() => { const H = window.__H, g = H.g; return g.collectibles.map((c) => { const p = c.position, f = H.down1(p.x, p.y, p.z), near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const h = H.ray([p.x, p.y, p.z], [a, 0, b], 0.3); return h !== null; }); let rail = 9; for (const q of g.grindSystem.rails) { const t = Math.max(0, Math.min(1, p.clone().sub(q.start).dot(q.end.clone().sub(q.start)) / Math.max(1e-6, q.start.distanceToSquared(q.end)))); rail = Math.min(rail, p.distanceTo(q.start.clone().lerp(q.end, t))); } return { id: c.id, up: f === null ? null : +(p.y - f).toFixed(2), rail: +rail.toFixed(2), near }; }); });
  const no = r.filter((c) => c.near || c.up === null || (c.up > 5.2 && c.rail > 3)); say(!no.length, 'pickups', `${r.length} hung; ${no.length ? JSON.stringify(no) : 'heights over the ground ' + r.map((c) => c.up).join(', ')}`);
}
{ // ---- the bot
  const secs = arg('bot', 60); const all = []; for (const lean of [0, 0.5, -0.5]) all.push(await page.evaluate(async ([secs, B, lean]) => { const H = window.__H, g = H.g; g.loadLevel(g.getCurrentLevelId()); g.isRunning = false; g.isPaused = false; g.police?.clear?.(); H.releaseAll(); { const p = H.pos(); H.place(p.x, p.y, p.z, H.yaw() + lean, 0); } let dist = 0, still = 0, stuck = 0, worst = 0, fast = 0, bails = 0, out = null; let last = { ...H.pos() }; const cells = new Set(), spots = [], where = {}; let turn = 0, hold = 0, outs = 0; const start = { ...H.pos() }, y0 = H.yaw(), way = g.goals?.states?.find((q) => q.def.kind === 'escape')?.def.exitZone;
    for (let t = 0; t < secs * 10; t++) { { const q = H.pos(); if (way && Math.hypot(q.x - way.center[0], q.z - way.center[2]) < way.radius + 1) { outs++; H.place(start.x, start.y, start.z, y0 + outs * 0.35, 0); last = { ...H.pos() }; } }      // out: the run would be over, so he goes again
      const p = H.pos(), y = H.yaw(), probe = (a, l) => H.ray([p.x, p.y + 0.15, p.z], [Math.sin(y + a), 0, Math.cos(y + a)], l) ?? l; const ahead = Math.min(probe(0, 9), probe(0.12, 9), probe(-0.12, 9)); H.down('KeyW');
      if (hold > 0) hold--; else { turn = 0; if (ahead < 7) { const l = probe(0.8, 12), r2 = probe(-0.8, 12); turn = l > r2 ? 1 : -1; hold = 3; } else if (t % 37 === 0) { turn = (t % 74 === 0) ? 1 : -1; hold = 5; } } if (turn > 0) { H.down('KeyA'); H.up('KeyD'); } else if (turn < 0) { H.down('KeyD'); H.up('KeyA'); } else { H.up('KeyA'); H.up('KeyD'); }
      if (t % 23 === 0) H.down('Space'); if (t % 23 === 3) H.up('Space'); g.isPaused = false; if (g.session !== 'running') g.session = 'running'; H.step(6); const q = H.pos(), d = Math.hypot(q.x - last.x, q.z - last.z); dist += d; const v = d * 10; if (v > 9) fast++; if (v < 0.6) { still++; stuck++; const k2 = `${q.x.toFixed(0)},${q.y.toFixed(1)},${q.z.toFixed(0)}`; where[k2] = (where[k2] ?? 0) + 1; if (stuck === 25) spots.push([+q.x.toFixed(1), +q.y.toFixed(1), +q.z.toFixed(1)]); if (stuck > 45) { H.place(q.x, q.y, q.z, H.yaw() + 2.4, 0); stuck = 0; } } else stuck = 0; worst = Math.max(worst, stuck); cells.add(`${Math.round(q.x / 4)},${Math.round(q.z / 4)}`); if (q.y < -1.5 && !out) out = [+q.x.toFixed(1), +q.y.toFixed(1), +q.z.toFixed(1)]; last = { ...q }; }
    H.releaseAll(); return { m: Math.round(dist), avg: +(dist / secs).toFixed(1), fast: Math.round(fast / (secs * 10) * 100), still: +(still / 10).toFixed(1), outs, cells: cells.size, spots, out, where: Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 6) }; }, [secs, B, lean]));      // three riders setting off three ways: one minute of one of them is a throw of the dice
  const mean = (k) => all.reduce((a, q) => a + q[k], 0) / all.length, r = { m: Math.round(mean('m')), fast: Math.round(mean('fast')), still: +mean('still').toFixed(1), outs: all.reduce((a, q) => a + q.outs, 0), cells: Math.round(mean('cells')), spots: all.flatMap((q) => q.spots), out: all.find((q) => q.out)?.out, where: all.flatMap((q) => q.where).sort((a, c) => c[1] - a[1]).slice(0, 6) };
  say(!r.out && r.still < secs * 0.15, 'bot', `${r.m} m in ${secs} s, ${r.fast}% of it over 9 m/s, stood still ${r.still} s, ${r.cells} four-metre squares visited, got out ${r.outs} times; stops ${r.where.map((w) => `${w[0]} (${w[1] / 10} s)`).join('  ')}${r.spots.length ? ', held up at ' + JSON.stringify(r.spots) : ''}${r.out ? ', LEFT THE LEVEL at ' + JSON.stringify(r.out) : ''}`);
}
if (errors.length) { bad++; console.log('ERRORS', [...new Set(errors)].slice(0, 4)); } await close(); process.exit(bad ? 1 : 0);
