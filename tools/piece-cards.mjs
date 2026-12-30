#!/usr/bin/env node
/** PIECE CARDS — a picture of everything on the floor planner's shelf, taken in the game's own light.   node tools/piece-cards.mjs [--only key,key] */
import { openGame } from './lib-page.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const i = process.argv.indexOf('--only'), only = i < 0 ? null : process.argv[i + 1].split(',');
// Degrees round, degrees up. Ramps are looked at from the side you ride at; everything else from its front.
const VIEW = { ramp: [146, 24], other: [34, 22], spine: [62, 22], funbox: [52, 24], rollin: [42, 22], wedge: [146, 24], wedgeHalf: [146, 24], whiteboard: [214, 20], screen: [214, 20], start: [28, 20], letter: [14, 20], guard: [16, 20], railCurve: [20, 40], quarterCorner: [226, 34] };
const { page, errors, close } = await openGame({ level: 'park_square', width: 640, height: 480 }); mkdirSync('public/ui/pieces', { recursive: true });
const all = await page.evaluate(async () => {
  const H = window.__H, g = H.g, { Mesh, PlaneGeometry, MeshStandardMaterial } = window.__three; await g.lightReady; H.step(60); document.querySelector('#ui-overlay').style.display = 'none'; for (const e of document.querySelectorAll('.hud, [class^="hud"]')) e.style.visibility = 'hidden';
  for (const o of [g.officeInterior.root, g.chair, g.paperStorm?.mesh, g.motes?.points, g.landingMarker?.mesh]) if (o) o.visible = false;
  const floor = new Mesh(new PlaneGeometry(400, 400), new MeshStandardMaterial({ color: 0x51647c, roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.scene.add(floor); g.scene.fog = null;
  g.interpolator.apply = g.interpolator.restore = () => {}; g.cameraController.update = () => {};
  return window.__park.PIECES.map((p) => [p.key, p.group]);
});
for (const [key, group] of all.filter(([k]) => !only || only.includes(k))) {
  await page.evaluate(([key, view]) => {
    const H = window.__H, g = H.g, V = H.V, p = window.__park.PIECES.find((q) => q.key === key); window.__thing?.removeFromParent(); g.chair.visible = key === 'start';
    const o = key === 'start' ? g.chair : (window.__thing = window.__park.look(p)); if (key === 'start') { o.position.y -= new window.__three.Box3().setFromObject(o).min.y; o.quaternion.set(0, 0, 0, 1); o.position.x = o.position.z = 0; } else g.scene.add(o);
    o.traverse((m) => { m.receiveShadow = true; }); o.updateMatrixWorld(true); const box = new window.__three.Box3().setFromObject(o, true); if (key === 'start') { box.min.set(-0.55, 0, -0.55); box.max.set(0.55, 1.6, 0.55); } const c = box.getCenter(new V()), [az, el] = view.map((d) => (d * Math.PI) / 180), dir = new V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), cam = g.camera;
    cam.fov = 26; cam.updateProjectionMatrix(); for (let d = 2; d < 90; d *= 1.04) { cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c); cam.updateMatrixWorld(true); let far = 0; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { const q = new V(x, y, z).project(cam); far = Math.max(far, Math.abs(q.x) / 0.88, Math.abs(q.y) / 0.84); } if (far <= 1) break; }
    for (let k = 0; k < 4; k++) H.renderFrame();
  }, [key, VIEW[key] ?? (group === 'Ramps' ? VIEW.ramp : VIEW.other)]);
  await page.screenshot({ path: `/tmp/piece-${key}.png` });
  execFileSync('python3', ['-c', `from PIL import Image\nImage.open('/tmp/piece-${key}.png').convert('RGB').resize((320,240),Image.LANCZOS).save('public/ui/pieces/${key}.jpg',quality=84,optimize=True)`]);
}
console.log(only ?? all.length, 'pictures', errors.slice(0, 3)); await close();
