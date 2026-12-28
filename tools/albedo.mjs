#!/usr/bin/env node
/** ALBEDO — every lit material's average reflectance (its colour times the average of its picture), against the rubric's plausible range, 0.02 to 0.80 linear.   node tools/albedo.mjs [level] */
import { openGame } from './lib-page.mjs';
const { page, close } = await openGame({ level: process.argv[2] ?? 'ch1_office', width: 320, height: 180 });
const rows = await page.evaluate(() => {
  const H = window.__H, g = H.g, seen = new Map(), c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d', { willReadFrequently: true }), lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), cache = new Map();
  const mean = (t) => { if (!t?.image) return [1, 1, 1]; if (cache.has(t.source ?? t)) return cache.get(t.source ?? t); let r = [1, 1, 1]; try { const im = t.image; if (im.data) { const d = im.data, s = [0, 0, 0], st = Math.max(4, Math.floor(d.length / 4 / 2000) * 4); let n = 0; for (let i = 0; i < d.length; i += st) { for (let k = 0; k < 3; k++) s[k] += lin(d[i + k] / 255); n++; } r = s.map((v) => v / n); } else { x.clearRect(0, 0, 16, 16); x.drawImage(im, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data, s = [0, 0, 0]; let n = 0; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; for (let k = 0; k < 3; k++) s[k] += lin(d[i + k] / 255) * a; n += a; } r = s.map((v) => v / Math.max(n, 1e-3)); } } catch {} cache.set(t.source ?? t, r); return r; };
  g.scene.traverse((o) => { if (!o.isMesh && !o.isInstancedMesh) return; for (const m of [].concat(o.material)) { if (!m?.isMeshStandardMaterial || seen.has(m)) continue; const t = mean(m.map), a = [m.color.r * t[0], m.color.g * t[1], m.color.b * t[2]], y = a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722; seen.set(m, { y: +y.toFixed(3), name: `${m.name || '?'}`.slice(0, 40), on: o.name.slice(0, 26), metal: m.metalness, rough: +(m.roughness ?? 0).toFixed(2), glow: +(m.emissiveIntensity * Math.max(m.emissive.r, m.emissive.g, m.emissive.b)).toFixed(2), vc: m.vertexColors }); } });
  return [...seen.values()];
});
const lit = rows.filter((r) => r.glow < 0.05); lit.sort((a, b) => b.y - a.y);
console.log(`${rows.length} materials; too bright (>0.80): ${lit.filter((r) => r.y > 0.8 && r.metal < 0.5).length}, very bright (>0.65): ${lit.filter((r) => r.y > 0.65 && r.metal < 0.5).length}, too dark (<0.02): ${lit.filter((r) => r.y < 0.02).length}`);
for (const r of lit.slice(0, 22)) console.log(JSON.stringify(r)); console.log('...'); for (const r of lit.slice(-16)) console.log(JSON.stringify(r)); await close();
