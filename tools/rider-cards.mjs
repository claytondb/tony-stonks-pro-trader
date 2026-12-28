#!/usr/bin/env node
/** RIDER CARDS — the two riders as they are in the game, cut out, for Options.   node tools/rider-cards.mjs */
import { openGame } from './lib-page.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
mkdirSync('public/ui/riders', { recursive: true });
const { page, close } = await openGame({ width: 708, height: 1116 });
for (const skin of ['tony_stonks', 'stonks_guy']) {
  await page.evaluate(async (skin) => { const H = window.__H, g = H.g; await g.changePlayerSkin(skin); g.police?.clear?.(); H.releaseAll(); H.place(0, 0.72, 0, 0, 0); H.step(40); }, skin);
  for (const [k, bg] of [['b', 0x000000], ['w', 0xffffff]]) {
    await page.evaluate((bg) => { const H = window.__H, g = H.g, V = H.V, s = g.scene, c = g.camera; document.querySelector('#ui-overlay').style.display = 'none'; for (const e of document.querySelectorAll('[class^="hud"]')) e.style.visibility = 'hidden';
      // Everything but him, his chair and the lights is put away.
      const keep = new Set(); g.chair.traverse((o) => keep.add(o)); for (let p = g.chair; p; p = p.parent) keep.add(p); s.traverse((o) => { if (o.isLight) for (let p = o; p; p = p.parent) keep.add(p); });
      const batch = s.children.filter((o) => /rig|rider|batch/i.test(o.name)); batch.forEach((b) => b.traverse((o) => keep.add(o)));
      s.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !keep.has(o)) o.visible = false; });
      s.fog = null; s.background = null; const p = g.chair.position; c.fov = 24; c.aspect = 708 / 1116; c.near = 0.1; c.position.set(p.x - 2.0, p.y + 0.75, p.z + 3.4); c.lookAt(p.x, p.y + 0.12, p.z); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
      g.renderer.setRenderTarget(null); g.renderer.setClearColor(bg, 1); g.renderer.toneMapping = 4; g.renderer.toneMappingExposure = 1.0; g.renderer.clear(); g.renderer.render(s, c); }, bg);
    await page.screenshot({ path: `/tmp/rider-${k}.png` });
  }
  execFileSync('python3', ['-c', `
import numpy as np
from PIL import Image
b=np.asarray(Image.open('/tmp/rider-b.png').convert('RGB')).astype(float); w=np.asarray(Image.open('/tmp/rider-w.png').convert('RGB')).astype(float)
a=np.clip(1-(w-b).mean(2)/255,0,1); rgb=np.where(a[...,None]>.01,b/np.maximum(a[...,None],.01),0)
Image.fromarray(np.dstack([np.clip(rgb,0,255),a*255]).astype('uint8'),'RGBA').resize((472,744),Image.LANCZOS).save('public/ui/riders/${skin}.png',optimize=True)`]);
  console.log(skin);
}
await close();
