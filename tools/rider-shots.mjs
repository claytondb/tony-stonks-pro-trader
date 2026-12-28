#!/usr/bin/env node
/** RIDER SHOTS — the rider close up, from fixed places, in the game's own light.   node tools/rider-shots.mjs --out DIR [--only back,face] [--skin stonks_guy] */
import { mkdirSync } from 'node:fs';
import { openGame } from './lib-page.mjs';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; }, OUT = arg('out', '/tmp/rider'), ONLY = arg('only')?.split(','); mkdirSync(OUT, { recursive: true });
/** name, what he does, then where the lens is: angle from his heading, distance, height, what height it looks at, lens angle. */
const RIDE = "H.down('KeyW');H.step(26);", AIR = "H.down('Space');H.step(18);H.up('Space');H.step(7);";
const SHOTS = [
  ['chase', RIDE, null], ['back', RIDE, [Math.PI, 2.3, 0.75, 0.35, 34]], ['back34', RIDE, [Math.PI * 0.72, 2.2, 0.55, 0.35, 34]], ['side', RIDE, [Math.PI / 2, 2.4, 0.4, 0.3, 34]],
  ['front34', RIDE, [0.55, 2.1, 0.5, 0.4, 34]], ['face', RIDE, [0.32, 1.25, 0.78, 0.72, 26]], ['grab', AIR + "H.down('KeyD');H.down('KeyR');H.step(12);", [Math.PI * 0.72, 2.5, 0.4, 0.3, 36]],
  ['play', RIDE, [Math.PI, 3.1, 1.25, 0.25, 30]], ['head', RIDE, [Math.PI * 0.80, 1.35, 1.15, 0.72, 26]], ['seat', RIDE, [Math.PI * 0.94, 1.6, 0.45, -0.12, 30]], ['smile', 'H.step(30);', [0.05, 1.3, 0.72, 0.72, 24]], ['fly', AIR + 'H.step(16);', [2.5, 2.6, 0.1, 0.35, 36]],
  ['hands', RIDE, [Math.PI * 0.86, 1.15, 0.85, 0.42, 26]], ['idle', 'H.step(50);', [0.7, 2.3, 0.45, 0.3, 34]], ['bail', "H.step(4);g.lastBailTime=-9;g.bail('landing');H.step(34);", [2.2, 2.8, 1.0, 0.0, 36]],
];
const { page, errors, close } = await openGame({ width: +arg('w', 720), height: +arg('h', 720) });
await page.evaluate(async (skin) => { const g = window.__H.g; await g.lightReady; if (skin) await g.changePlayerSkin(skin); g.police?.clear?.(); document.querySelector('#ui-overlay').style.display = 'none'; g.graphics.set({ preset: 'high', motionBlur: false }); }, arg('skin'));
for (const [name, act, lens] of SHOTS) {
  if (ONLY && !ONLY.includes(name)) continue;
  await page.evaluate(async ([act, lens]) => { const H = window.__H, g = H.g, V = H.V; H.clear(); g.balance.perfect = true; H.place(-7, 0.72, 2.5, Math.PI * 0.5, act.includes("KeyW") || act.includes('Space') ? 8 : 0); H.step(3); new Function('H', 'g', act)(H, g); H.renderFrame(); H.renderFrame();
    if (lens) { const c = g.camera, p = g.chair.position, y = H.yaw(), [a, d, h, at, fov] = lens; const was = c.fov; c.fov = fov; c.position.set(p.x + Math.sin(y + a) * d, p.y + h, p.z + Math.cos(y + a) * d); c.lookAt(p.x, p.y + at, p.z); c.updateProjectionMatrix(); c.updateMatrixWorld(); g.postFX.render(1 / 60); g.postFX.render(1 / 60); c.fov = was; } H.releaseAll(); }, [act, lens]);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}
if (errors.length) console.log(errors.slice(0, 3)); await close();
