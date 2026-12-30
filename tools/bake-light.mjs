#!/usr/bin/env node
/**
 * BAKE LIGHT — works out the bounced light of a level and writes public/light/<level>.bin (LightVolume.ts reads it).
 *   npm run build && node tools/bake-light.mjs [--only ch1_office] [--bounces 2] [--coarse 1.5]
 * RUN IT AGAIN after changing a level's walls, colours or lamps: a stale bake lights a room that is no longer there.
 * Takes a few minutes a level in software rendering; needs nothing but this machine.
 */
import { openGame } from './lib-page.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const ONLY = arg('only')?.split(','), BOUNCES = +arg('bounces', 2), COARSE = +arg('coarse', 1);
mkdirSync('public/light', { recursive: true });
/**
 * box: the level's extent, metres. step: spacing, x / y / z. rooms: the parts of the box that are inside the building (none = all of it).
 * sky / glow: how much brighter daylight / a lamp's own tube is than it is drawn (glow is for rooms with more tubes than lamps).
 * chroma: how much of its colour the light keeps. A sky is painted bluer than its light: real shade is about twice as blue as it is red, ours came out at three and a half.
 * gain: how bright the result is played back. ref: the light at which a reflection counts as fully lit.
 */
const LEVELS = {
  ch1_office: { box: [[-49, 0.35, -22.4], [49, 7.6, 22.4]], step: [2.5, 1.45, 2.5], gain: 8, ref: 1.0,
    rooms: [[[-23, 0, -23], [23, 8, 23]], [[-33.2, 0, -9.2], [-22.8, 3.6, -2.8]], [[22.8, 0, -7], [33.2, 6, 0]], [[-49.1, 0, -20], [-33, 5.6, 14]], [[33, 0, -20], [49, 7.8, 14]]] },
  ch1_garage: { box: [[-19.2, 0.4, -51], [19.2, 5.0, 34.7]], step: [2.6, 1.15, 2.6], gain: 14, ref: 0.8, glow: 6, rooms: [[[-19.5, 0, -35], [19.5, 5.2, 35]], [[-4, 0, -52], [4, 8, -34.8]]] },
  story_2_stairwell: { box: [[-6.8, 0.4, -18.8], [6.8, 12, 18.8]], step: [2, 1.6, 2], gain: 20, ref: 0.8 },
  // Out of doors the light changes slowly: a coarser grid does.
  ch2_downtown: { box: [[-31.6, 0.4, -38], [31.6, 12.4, 38]], step: [4.5, 2.4, 4.7], gain: 7, ref: 1.5, sky: 1, chroma: 0.3 },
  story_3_lobby: { box: [[-21.7, 0.4, -31.7], [21.7, 9.9, 31.7]], step: [3.1, 1.9, 3.1], gain: 5, ref: 0.6, sky: 3, glow: 2, rooms: [[[-22, 0, -32], [22, 10.5, 32]]] },
  story_4_highway: { box: [[-21, 0.4, -74], [21, 9.4, 84]], step: [4.2, 3.0, 5.2], gain: 12, ref: 0.6, sky: 1, chroma: 0.75 },
  story_5_home: { box: [[-31, 0.4, -33], [31, 9.2, 36]], step: [4.4, 2.9, 4.6], gain: 2.6, ref: 1.4, sky: 1, chroma: 0.8 },
  story_6_forest: { box: [[-33, 0.8, -49], [33, 14, 57]], step: [5.5, 3.3, 5.6], gain: 4.2, ref: 1.5, sky: 1, chroma: 0.6 },
  story_7_trainyard: { box: [[-38, 0.8, -44], [38, 10, 44]], step: [5.8, 3.0, 5.8], gain: 2.4, ref: 1.5, sky: 1 },
  story_8_rooftops: { box: [[-37, 0.4, -41], [37, 9.4, 41]], step: [5.3, 2.9, 5.5], gain: 4.2, ref: 1, sky: 1, chroma: 0.8 },
  story_9_finale: { box: [[-14, 0.4, -75], [14, 9.4, 87]], step: [4.7, 3.0, 5.6], gain: 3, ref: 1, sky: 1, chroma: 0.8 },
  // The empty sites of the floor planner. What is put on them is lit by these, and casts its own shadows.
  park_floor: { box: [[-23.4, 0.35, -23.4], [23.4, 7.9, 23.4]], step: [3.2, 1.5, 3.2], gain: 8, ref: 1.0, rooms: [[[-24, 0, -24], [24, 8.4, 24]]] },
  park_roof: { box: [[-25.4, 0.4, -25.4], [25.4, 8, 25.4]], step: [5.5, 2.6, 5.5], gain: 4.2, ref: 1, sky: 1, chroma: 0.8 },
  park_square: { box: [[-28, 0.4, -28], [28, 9, 28]], step: [4.9, 2.8, 4.9], gain: 7, ref: 1.5, sky: 1, chroma: 0.3 },
};
for (const id of Object.keys(LEVELS)) {
  if (ONLY && !ONLY.includes(id)) continue;
  const L = LEVELS[id], t0 = Date.now(), { page, errors, close } = await openGame({ level: id, width: 320, height: 180 });
  const info = await page.evaluate(async ([L, COARSE]) => {
    const H = window.__H, g = H.g, V = H.V, { LightBaker } = await window.__bake(); H.step(30); for (let i = 0; i < 4; i++) H.renderFrame();
    const box = L.box;
    const step = L.step.map((s) => s * COARSE), count = [0, 1, 2].map((k) => Math.max(2, Math.floor((box[1][k] - box[0][k]) / step[k]) + 1));
    // Exactly to the far side, not to the last whole step.
    for (let k = 0; k < 3; k++) step[k] = (box[1][k] - box[0][k]) / (count[k] - 1);
    // Nothing that moves may leave its shadow in the light.
    g.police?.clear?.(); for (const o of [g.chair, g.paperStorm?.mesh, g.motes?.points, g.landingMarker?.mesh]) if (o) o.visible = false;
    g.scene.traverse((o) => { if (/rig|rider|pickup|letter|collect|paper|marker|officer/i.test(o.name) && !/officeFloor|office/i.test(o.name)) o.visible = false; });
    const lights = [g.envRig.fill, g.envRig.bounce, g.envRig.rim, g.envRig.hemi, g.envRig.ambient]; for (const l of lights) { l.visible = false; l.intensity = 0; }
    g.envRig.sun.visible = true; g.lamps.setCount(12);
    // Reflections are not bounced light: the painted room must not leak into the measurement.
    const mats = new Set(); g.scene.traverse((o) => { for (const m of [].concat(o.material ?? [])) mats.add(m); }); for (const m of mats) { if ('envMapIntensity' in m) m.envMapIntensity = 0; }
    // Windows and sky are drawn at the brightness that looks right on a screen, a small fraction of what daylight is to a lit room.
    for (const m of mats) { if (m.uniforms?.uEnergy) m.uniforms.uEnergy.value *= L.sky ?? 5; if (L.glow && m.emissiveIntensity > 1) m.emissiveIntensity *= L.glow; }
    g.scene.environment = null;
    const inRoom = (p) => !L.rooms || L.rooms.some(([a, b]) => p.x > a[0] + 0.1 && p.x < b[0] - 0.1 && p.y > a[1] && p.y < b[1] - 0.1 && p.z > a[2] + 0.1 && p.z < b[2] - 0.1);
    const solid = (p) => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]].some(([x, y, z]) => { const d = g.physics.castRay({ x: p.x, y: p.y, z: p.z }, { x, y, z }, 0.25, g.chairBody); return d !== null && d < 0.03; });
    g.renderer.shadowMap.autoUpdate = false; let last = null;
    const world = { renderer: g.renderer, scene: g.scene, volume: g.lightVolume, open: (p) => inRoom(p) && !solid(p),
      attend: (p) => { g.lamps.update(p); const f = new V(Math.round(p.x / 10) * 10, 1, Math.round(p.z / 10) * 10); if (!last || last.distanceTo(f) > 0.1) { g.envRig.update(0, f); g.renderer.shadowMap.needsUpdate = true; last = f; } } };
    const b = (window.__b = new LightBaker(world, { min: box[0], step, count }, (p) => Math.round(p.x / 10) * 100 + Math.round(p.z / 10)));
    g.lightVolume.clear(); return { count, step: step.map((s) => +s.toFixed(3)), min: box[0], points: b.points, total: b.total };
  }, [L, COARSE]);
  console.log(id, JSON.stringify(info));
  for (let pass = 1; pass <= BOUNCES; pass++) {
    for (let at = 0; at < info.points; at += 96) { await page.evaluate(([a, b]) => window.__b.run(a, b), [at, at + 96]); if (at % 960 === 0) console.log(`  bounce ${pass}: ${at} of ${info.points}, ${Math.round((Date.now() - t0) / 1000)} s`); }
    // What was just measured lights the next pass.
    await page.evaluate((L) => { const b = window.__b, g = window.__H.g; b.fill(); g.lightVolume.set(b.spec, b.packed(), 1, 1e6); }, L);
  }
  if (L.chroma) await page.evaluate((k) => { const s = window.__b.sh; for (let i = 0; i < s.length; i += 12) for (let j = 0; j < 4; j++) { const y = s[i + j] * 0.2126 + s[i + 4 + j] * 0.7152 + s[i + 8 + j] * 0.0722; for (let c = 0; c < 12; c += 4) s[i + c + j] = y + (s[i + c + j] - y) * k; } }, L.chroma);
  const out = await page.evaluate(() => { const b = window.__b, u = new Uint8Array(b.packed().buffer); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); const lum = []; for (let i = 0; i < b.total; i++) if (b.ok[i]) lum.push(b.sh[i * 12] * 0.2126 + b.sh[i * 12 + 4] * 0.7152 + b.sh[i * 12 + 8] * 0.0722); lum.sort((x, y) => x - y); const q = (p) => +lum[Math.floor(p * (lum.length - 1))].toFixed(3); return { data: btoa(s), light: [0.05, 0.25, 0.5, 0.75, 0.95].map(q) }; });
  const head = Buffer.alloc(48); head.write('LVOL', 0, 'latin1'); [...info.min, ...info.step, L.gain, L.ref].forEach((v, i) => head.writeFloatLE(v, 4 + i * 4)); info.count.forEach((v, i) => head.writeUInt32LE(v, 36 + i * 4));
  const file = Buffer.concat([head, Buffer.from(out.data, 'base64')]); writeFileSync(`public/light/${id}.bin`, file);
  console.log(`  wrote ${(file.length / 1024).toFixed(0)} KB in ${Math.round((Date.now() - t0) / 1000)} s; light 5/25/50/75/95%: ${out.light.join(' ')}`, errors.length ? errors.slice(0, 3) : '');
  await close();
}
