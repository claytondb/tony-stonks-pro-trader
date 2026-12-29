#!/usr/bin/env node
/**
 * VISUAL AUDIT — the measurements VISUAL_REALISM_RUBRIC.md asks for, taken on a real graphics card.
 *
 *   node tools/visual-audit.mjs --dist dist [--public public] [--w 2560 --h 1440 --dpr 1] [--quality high] [--only atrium,pool]
 *        [--paced 20 [--why] [--trace]] [--wake-test] [--frames 300] [--out audit.json] [--shots DIR] [--label before] [--eval "js using g"]
 *
 * Per golden area: a ride at full speed with every frame timed on the GPU and the CPU (so stalls show), the heaviest view
 * of twelve headings, and what the area adds to video memory. For the whole run: every texture, mesh buffer and render
 * target by size, every light, and the process's own video memory as Windows reports it.
 * No dependencies: Node 22 and an installed Chrome or Edge.
 */
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, mkdtempSync, rmSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const DIST = resolve(arg('dist', 'dist')), PUBLIC = arg('public') ? resolve(arg('public')) : null;
const W = +arg('w', 2560), HH = +arg('h', 1440), DPR = +arg('dpr', 1), Q = arg('quality', 'high'), LABEL = arg('label', 'run');
const ONLY = arg('only') ? arg('only').split(',') : null, SHOTS = arg('shots'), FRAMES = +arg('frames', 300), PACED = +arg('paced', 0);
const BROWSERS = [process.env.CHROMIUM_BIN, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/opt/pw-browsers/chromium'].filter(Boolean);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary' };

/**
 * THE GOLDEN AREAS. p: x, y, z, heading; `ride` is what is held while it is timed (frame, key, down).
 * atrium: where every player starts, and the densest. pool: water, tiles, glass. server: the dark interior.
 * garage: the darkest level. downtown: the only open sky and the longest view.
 */
const AREAS = [
  { n: 'atrium', level: 'ch1_office', p: [-7, 0.75, -4, 2.75], v: 11 },
  { n: 'pool', level: 'ch1_office', p: [36, 3.15, 10.5, 2.2], v: 8 },
  { n: 'server', level: 'ch1_office', p: [-41, 0.75, 8, Math.PI], v: 9 },
  { n: 'garage', level: 'ch1_garage', p: null, v: 0 },
  { n: 'downtown', level: 'ch2_downtown', p: null, v: 0 },
  // The story's places, when asked for by name (--only lobby,highway,...).
  ...[['lobby', 'story_3_lobby'], ['highway', 'story_4_highway'], ['home', 'story_5_home'], ['forest', 'story_6_forest'], ['yard', 'story_7_trainyard'], ['roofs', 'story_8_rooftops'], ['pier', 'story_9_finale']].filter(([n]) => ONLY?.includes(n)).map(([n, level]) => ({ n, level, p: null, v: 0 })),
];

const server = http.createServer((q, s) => {
  const path = decodeURIComponent(q.url.split('?')[0]); const rel = path === '/' ? '/index.html' : path;
  for (const root of [DIST, PUBLIC]) {
    if (!root) continue; const f = join(root, rel);
    if (f.startsWith(root) && existsSync(f) && statSync(f).isFile()) { s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); return s.end(readFileSync(f)); }
  }
  s.writeHead(404); s.end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const profile = mkdtempSync(join(tmpdir(), 'tsp-audit-'));
const linux = process.platform === 'linux';
const chrome = spawn(BROWSERS.find((b) => existsSync(b)), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  `--window-size=${W},${HH}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-extensions',
  ...(PACED ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit']), '--force_high_performance_gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  ...(linux ? ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const cleanup = async () => { chrome.kill(); server.close(); await new Promise((r) => setTimeout(r, 800)); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch {} };
process.on('uncaughtException', async (e) => { console.error(e); await cleanup(); process.exit(1); });
const wsUrl = await new Promise((r, j) => { let b = ''; const t = setTimeout(() => j(new Error('browser did not start: ' + b.slice(0, 400))), 20000); chrome.stderr.on('data', (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) { clearTimeout(t); r(m[0]); } }); });
const ws = new WebSocket(wsUrl); await new Promise((r) => { ws.onopen = r; });
let id = 0; const pend = new Map(); const errors = [];
const traced = []; let traceDone = () => {};
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Tracing.dataCollected') { for (const e of d.params.value) if (e.ph === 'M' || (e.dur ?? 0) > 8000 || /pipeline|shader|compile/i.test(e.name)) traced.push(e); return; } if (d.method === 'Tracing.tracingComplete') { traceDone(); return; } if (d.id) { const p = pend.get(d.id); pend.delete(d.id); d.error ? p.j(new Error(JSON.stringify(d.error))) : p.r(d.result); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 200)); else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 700)); };
let sid; const cmd = (method, params = {}, whole = false) => new Promise((r, j) => { const i = ++id; pend.set(i, { r, j }); ws.send(JSON.stringify({ id: i, method, params, ...(sid && !whole ? { sessionId: sid } : {}) })); });
const { targetId } = await cmd('Target.createTarget', { url: 'about:blank' });
sid = (await cmd('Target.attachToTarget', { targetId, flatten: true })).sessionId;
await cmd('Runtime.enable'); await cmd('Page.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: HH, deviceScaleFactor: DPR, mobile: false });
const ev = async (expression) => { const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval failed'); return r.result.value; };
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `{let a=7>>>0;Math.random=()=>{a=(a+0x6d2b79f5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}}` });
// Every allocation the page makes on the card, by size, as it makes it.
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `(${function tracker() {
  const P = WebGL2RenderingContext.prototype, M = (window.__mem = { tex: new Map(), rb: new Map(), buf: new Map() });
  const BPP = { 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x8C3A: 4, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x822F: 4, 0x822E: 4, 0x8230: 8, 0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, 0x8D62: 2, 0x1908: 4, 0x1907: 4, 0x1903: 1, 0x8227: 2, 0x1902: 4, 0x8C41: 4, 0x8051: 4, 0x8059: 4, 0x8815: 12, 0x881B: 6 };
  const bpp = (f) => BPP[f] ?? 4; let unit = 0; const bound = {}, rbBound = { v: null }, bufBound = {};
  const wrap = (n, before, after) => { const o = P[n]; if (!o) return; P[n] = function (...a) { before?.call(this, a); const r = o.apply(this, a); after?.call(this, a, r); return r; }; };
  const target = (t) => (t >= 0x8515 && t <= 0x851A ? 0x8513 : t);
  wrap('activeTexture', (a) => { unit = a[0]; });
  wrap('bindTexture', (a) => { bound[unit + ':' + a[0]] = a[1]; });
  const rec = (t) => { const x = bound[unit + ':' + target(t)]; if (!x) return null; let r = M.tex.get(x); if (!r) M.tex.set(x, (r = { bytes: 0, w: 0, h: 0, d: 1, f: 0, mips: false, rt: false })); return r; };
  wrap('texStorage2D', null, (a) => { const r = rec(a[0]); if (!r) return; const [t, levels, f, w, h] = a, faces = target(t) === 0x8513 ? 6 : 1; let b = 0; for (let i = 0; i < levels; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i); Object.assign(r, { bytes: b * bpp(f) * faces, w, h, f, mips: levels > 1, faces }); });
  wrap('texStorage3D', null, (a) => { const r = rec(a[0]); if (!r) return; const [, levels, f, w, h, d] = a; let b = 0; for (let i = 0; i < levels; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i) * d; Object.assign(r, { bytes: b * bpp(f), w, h, d, f, mips: levels > 1 }); });
  wrap('texImage2D', null, (a) => { const r = rec(a[0]); if (!r) return; const level = a[1], f = a[2]; let w, h; if (a.length >= 9) [w, h] = [a[3], a[4]]; else { const s = a[5]; w = s?.width ?? s?.videoWidth ?? 0; h = s?.height ?? 0; } const faces = target(a[0]) === 0x8513 ? 6 : 1; if (level === 0) Object.assign(r, { bytes: w * h * bpp(f) * faces, w, h, f, faces }); else { r.bytes += w * h * bpp(f); r.mips = true; } });
  wrap('compressedTexImage2D', null, (a) => { const r = rec(a[0]); if (r) { r.bytes += a[6]?.byteLength ?? 0; if (!a[1]) Object.assign(r, { w: a[3], h: a[4], f: 'compressed' }); } });
  wrap('generateMipmap', null, (a) => { const r = rec(a[0]); if (r && !r.mips) { r.bytes = Math.round(r.bytes * 4 / 3); r.mips = true; } });
  wrap('deleteTexture', (a) => M.tex.delete(a[0]));
  wrap('framebufferTexture2D', (a) => { const r = M.tex.get(a[3]); if (r) r.rt = true; }); wrap('framebufferTextureLayer', (a) => { const r = M.tex.get(a[2]); if (r) r.rt = true; });
  wrap('bindRenderbuffer', (a) => { rbBound.v = a[1]; });
  wrap('renderbufferStorage', null, (a) => { if (rbBound.v) M.rb.set(rbBound.v, a[2] * a[3] * bpp(a[1])); }); wrap('renderbufferStorageMultisample', null, (a) => { if (rbBound.v) M.rb.set(rbBound.v, a[3] * a[4] * bpp(a[2]) * Math.max(1, a[1])); });
  wrap('deleteRenderbuffer', (a) => M.rb.delete(a[0]));
  wrap('bindBuffer', (a) => { bufBound[a[0]] = a[1]; });
  wrap('bufferData', null, (a) => { const b = bufBound[a[0]]; if (b) M.buf.set(b, typeof a[1] === 'number' ? a[1] : a[4] ? a[4] * (a[1].BYTES_PER_ELEMENT ?? 1) : a[1]?.byteLength ?? 0); });
  wrap('deleteBuffer', (a) => M.buf.delete(a[0]));
}})()` });
await cmd('Page.navigate', { url });
for (let i = 0; i < 300; i++) { try { if (await ev('!!window.game')) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }

await ev(`(${async function setup(Q, extra) {
  const g = window.game; window.gameState?.setState?.('playing'); const t0 = performance.now(); g.loadLevel('ch1_office'); window.__load = { ch1_office: performance.now() - t0 }; if (g.prepare) { const t1 = performance.now(); await g.prepare(); window.__load.ch1_office_prepare = performance.now() - t1; } g.start(); g.resume?.(); await new Promise((r) => setTimeout(r, 2500)); g.isRunning = false;
  g.graphics.set({ preset: Q, motionBlur: true, reflections: true, lightShafts: true }); if (extra) new Function('g', extra)(g);
  const gl = g.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), dbg = gl.getExtension('WEBGL_debug_renderer_info'), px = new Uint8Array(4);
  window.__R = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?';
  const key = (type, c) => window.dispatchEvent(new KeyboardEvent(type, { code: c, key: c, bubbles: true }));
  const draw = () => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; g.accumulator = 1 / 60; g.isPaused = true; g.isRunning = true; g.lastTime = performance.now() - 16; g.renderer.info.autoReset = false; g.renderer.info.reset(); g.loop(performance.now()); g.isRunning = false; g.isPaused = false; window.requestAnimationFrame = raf; return g.renderer.info.render; };
  const put = (p, v) => { const [x, y, z, yaw] = p; for (let k = 0; k < 2; k++) { g.physics.setPosition(g.chairBody, { x, y, z }); g.physics.setRotationY(g.chairBody, yaw); g.physics.setVelocity(g.chairBody, { x: Math.sin(yaw) * v, y: 0, z: Math.cos(yaw) * v }); g.physics.setAngularVelocity(g.chairBody, { x: 0, y: 0, z: 0 }); g.carriedSpeed = v; g.prevSpeed = v; g.fixedUpdate(1 / 60); } g.cameraController.snap?.(); };
  const stat = (a) => { const s = [...a].sort((x, y) => x - y), q = (p) => +(s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0).toFixed(2); return { p50: q(0.5), p95: q(0.95), worst: +(s[s.length - 1] ?? 0).toFixed(2) }; };
  // Left alone for a few seconds the card drops to a tenth of its speed, and takes a quarter of a second to come back: the
  // first frames after any pause time the card waking, not the game. This wakes it on a canvas of its own, so nothing of the
  // level has been drawn before the ride starts and a late shader still shows.
  window.__wake = async (ms) => {
    const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }), w = c.getContext('webgl2', { powerPreference: 'high-performance' }), sh = (t, src) => { const o = w.createShader(t); w.shaderSource(o, src); w.compileShader(o); return o; }, p = w.createProgram();
    w.attachShader(p, sh(w.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 v=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(v,0,1);}')); w.attachShader(p, sh(w.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;out vec4 o;void main(){float a=gl_FragCoord.x;for(int i=0;i<400;i++)a=sin(a*1.7+gl_FragCoord.y);o=vec4(a);}')); w.linkProgram(p); w.useProgram(p);
    const b = new Uint8Array(4), t = performance.now(); while (performance.now() - t < ms) { for (let i = 0; i < 4; i++) w.drawArrays(w.TRIANGLES, 0, 3); w.readPixels(0, 0, 1, 1, w.RGBA, w.UNSIGNED_BYTE, b); await new Promise((r) => setTimeout(r, 0)); }
    w.getExtension('WEBGL_lose_context')?.loseContext();
  };
  window.__area = async (s, frames, wake = 1500) => {
    if (g.currentLevelId !== s.level) { const t = performance.now(); g.loadLevel(s.level); window.__load[s.level] = performance.now() - t; g.isRunning = false; if (g.prepare) { const t1 = performance.now(); await g.prepare(); window.__load[s.level + '_prepare'] = performance.now() - t1; } g.graphics.apply(); }
    g.police?.clear?.(); if (s.p) put(s.p, s.v); else { g.respawn?.(); for (let i = 0; i < 40; i++) g.fixedUpdate(1 / 60); }
    const start = g.physics.getPosition(g.chairBody), at = [start.x, start.y, start.z];
    // The ride: full speed, weaving, one timed frame per tick of the game. The first pass is cold, so a shader or a texture that arrives late shows as a stall.
    if (wake) await window.__wake(wake);
    const cpu = [], tick = [], qs = [], calls = [], tris = []; key('keydown', 'KeyW');
    for (let i = 0; i < frames; i++) {
      if (i % 90 === 40) key('keydown', i % 180 < 90 ? 'KeyD' : 'KeyA'); if (i % 90 === 75) { key('keyup', 'KeyD'); key('keyup', 'KeyA'); }
      const a = performance.now(); g.fixedUpdate(1 / 60); const b = performance.now();
      let q = null; if (ext) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
      const info = draw(); if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
      cpu.push(performance.now() - b); tick.push(b - a); calls.push(info.calls); tris.push(info.triangles);
      if (i % 8 === 7) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); await new Promise((r) => setTimeout(r, 0)); }
    }
    key('keyup', 'KeyW'); key('keyup', 'KeyA'); key('keyup', 'KeyD');
    const gpu = []; let disjoint = false; for (const q of qs) { for (let i = 0; i < 100 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); i++) await new Promise((r) => setTimeout(r, 3)); if (gl.getParameter(ext.GPU_DISJOINT_EXT)) disjoint = true; gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
    // The heaviest thing there is to look at from here.
    let worst = { tris: 0, calls: 0 }; const y = Math.max(at[1], 0.72);
    for (let k = 0; k < 12; k++) { put([at[0], y, at[2], k * Math.PI / 6], 0); for (let i = 0; i < 3; i++) g.fixedUpdate(1 / 60); for (let i = 0; i < 3; i++) draw(); const r = draw(); worst = { tris: Math.max(worst.tris, r.triangles), calls: Math.max(worst.calls, r.calls), heading: r.triangles >= worst.tris ? k * 30 : worst.heading }; }
    return { gpu: gpu.length ? stat(gpu) : null, gpuAll: gpu.map((x) => +x.toFixed(2)), cpuAll: cpu.map((x) => +x.toFixed(1)), disjoint, cpu: stat(cpu), tick: stat(tick), stalls: cpu.map((c, i) => [i, +c.toFixed(1)]).filter(([, c]) => c > 25).slice(0, 8), callsWorst: Math.max(worst.calls, ...calls), trisWorst: Math.max(worst.tris, ...tris) };
  };
  // What the player gets: the game's own loop at the screen's own pace, so the card may slow itself down between frames as it does at home.
  window.__paced = async (s, seconds, why) => {
    if (g.currentLevelId !== s.level) { g.loadLevel(s.level); g.isRunning = false; if (g.prepare) await g.prepare(); g.graphics.apply(); }
    g.police?.clear?.(); if (s.p) put(s.p, s.v); else { g.respawn?.(); for (let i = 0; i < 40; i++) g.fixedUpdate(1 / 60); }
    // Anything that takes 6 ms by itself is written down with the frame it fell in: graphics calls, and the parts of the game's own loop.
    const slow = [], undo = []; let now = '';
    const time = (o, n, label) => { const f = o?.[n]; if (!why || typeof f !== 'function') return; const mine = Object.hasOwn(o, n); o[n] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { const d = performance.now() - t; if (d > 6) slow.push([at.length - 1, label ?? n, +d.toFixed(0), now, (new Error().stack ?? '').split('\n').slice(2, 7).map((l) => l.trim().replace(/^at /, '').replace(/https?:\S*\/(\S+?)-[\w-]+\.js/, '$1')).join(' < ')]); } }; undo.push(() => { if (mine) o[n] = f; else delete o[n]; }); };
    for (const n in gl) if (typeof gl[n] === 'function' && !/Query/.test(n)) time(gl, n, `gl.${n}`);
    const sent = []; for (const n of !why ? [] : ['texImage2D', 'texSubImage2D', 'texStorage2D', 'texImage3D', 'texSubImage3D', 'compileShader', 'linkProgram', 'generateMipmap', 'bufferData', 'renderbufferStorage', 'renderbufferStorageMultisample', 'readPixels', 'deleteTexture', 'deleteBuffer', 'deleteProgram']) { const f = gl[n], mine = Object.hasOwn(gl, n); gl[n] = function (...a) { const f0 = at.length - 1; if (n !== 'bufferData' || (a[1]?.byteLength ?? a[1]) > 65536) sent.push([f0, n, n === 'texStorage2D' ? `${a[3]}x${a[4]}` : /Image2D/.test(n) ? a.slice(2, 6).join(',') : n === 'bufferData' ? (a[1]?.byteLength ?? a[1]) : '']); return f.apply(this, a); }; undo.push(() => { if (mine) gl[n] = f; else delete gl[n]; }); }
    const first = new Set(), fresh = [], dom = [], tag = (n) => (n?.nodeType === 1 ? `${n.tagName.toLowerCase()}${n.id ? '#' + n.id : ''}${typeof n.className === 'string' && n.className ? '.' + n.className.trim().replace(/\s+/g, '.') : ''}` : `"${(n?.textContent ?? '').slice(0, 20)}" in ${n?.parentElement ? tag(n.parentElement) : '-'}`);
    const watch = why ? new MutationObserver((l) => { for (const m of l) dom.push([at.length - 1, m.type === 'attributes' ? `${tag(m.target)} ${m.attributeName}=${(m.target.getAttribute(m.attributeName) ?? '').slice(0, 90)}` : m.type === 'childList' ? `${tag(m.target)} +[${[...m.addedNodes].map(tag).join(' ').slice(0, 90)}]` : `text ${tag(m.target)}`]); }) : null; watch?.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }); undo.push(() => watch?.disconnect());
    if (why) { const rb = g.renderer.renderBufferDirect; g.renderer.renderBufferDirect = function (cam, sc, geo, mat, obj, group) { now = `${obj.name || obj.parent?.name || obj.type}/${mat.name || mat.type}`; const seenKey = `${obj.id}|${g.renderer.getRenderTarget()?.width}|${obj.isInstancedMesh && obj.count > 0}`; if (!first.has(seenKey)) { first.add(seenKey); if (at.length > 1) fresh.push([at.length - 1, now, g.renderer.getRenderTarget()?.width ?? 0]); } return rb.call(this, cam, sc, geo, mat, obj, group); }; undo.push(() => { g.renderer.renderBufferDirect = rb; }); }
    for (const n of Object.getOwnPropertyNames(Object.getPrototypeOf(g))) if (!['constructor', 'loop', 'nextFrame'].includes(n) && !Object.getOwnPropertyDescriptor(Object.getPrototypeOf(g), n).get) time(g, n, `game.${n}`);
    for (const k of Object.keys(g)) { const o = g[k]; if (o && typeof o === 'object') for (const n of ['update', 'render', 'step', 'play']) time(o, n, `${k}.${n}`); }
    const at = [], qs = [], cpu = [], own = Object.getPrototypeOf(g).loop; g.loop = function (t) { at.push(t); const q = gl.createQuery(), a = performance.now(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); own.call(this, t); gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); cpu.push(performance.now() - a); };
    // And what the browser itself says held a frame up, inside the loop or out of it.
    const long = [], seen = PerformanceObserver.supportedEntryTypes.includes('long-animation-frame') ? new PerformanceObserver((l) => { for (const e of l.getEntries()) long.push([at.findIndex((t) => t >= e.startTime), Math.round(e.duration), Math.round(e.blockingDuration), (e.scripts ?? []).map((c) => `${c.invoker}|${c.sourceFunctionName}@${c.sourceCharPosition} ${Math.round(c.duration)} ms`).join(' + ') || 'no script: the browser or the card']); }) : null; seen?.observe({ type: 'long-animation-frame' });
    g.accumulator = 0; g.isPaused = false; g.isRunning = true; g.lastTime = performance.now(); key('keydown', 'KeyW'); g.nextFrame ? g.nextFrame() : requestAnimationFrame((t) => g.loop(t));
    const end = performance.now() + seconds * 1000; for (let k = 0; performance.now() < end; k++) { const c = ['KeyA', 'KeyD'][k % 2]; await new Promise((r) => setTimeout(r, 700)); key('keydown', c); await new Promise((r) => setTimeout(r, 500)); key('keyup', c); if (k % 3 === 2) { key('keydown', 'Space'); await new Promise((r) => setTimeout(r, 250)); key('keyup', 'Space'); } if (k % 8 === 7) { g.bailRecovery = 0; if (s.p) put(s.p, s.v); else g.respawn?.(); } }
    g.isRunning = false; delete g.loop; for (const u of undo.reverse()) u(); key('keyup', 'KeyW'); await new Promise((r) => setTimeout(r, 200));
    const gpu = []; for (const q of qs) { for (let i = 0; i < 100 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); i++) await new Promise((r) => setTimeout(r, 3)); gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
    const gap = at.slice(1).map((t, i) => t - at[i]); return { frames: gap.length, fps: +(1000 * gap.length / (at[at.length - 1] - at[0])).toFixed(1), gap: stat(gap), missed: gap.map((x, i) => [i, +x.toFixed(0), +(gpu[i] ?? 0).toFixed(1), +cpu[i].toFixed(1)]).filter(([, x]) => x > 25), over12: gpu.map((x, i) => [i, +x.toFixed(1)]).filter(([, x]) => x > 12), gpu: stat(gpu), cpu: stat(cpu), slow: slow.slice(0, 80), long: (seen?.disconnect(), long.slice(0, 40)), near: gap.map((x, i) => [i, x]).filter(([, x]) => x > 25).slice(0, 6).map(([i]) => [i, sent.filter((e) => e[0] >= i - 3 && e[0] <= i + 1).slice(0, 12), fresh.filter((e) => e[0] >= i - 3 && e[0] <= i + 1).slice(0, 20), dom.filter((e) => e[0] >= i - 2 && e[0] <= i).map((e) => e.join(' ')).slice(0, 30)]) };
  };
  window.__pose = (s) => { if (s.p) put(s.p, s.v); key('keydown', 'KeyW'); for (let i = 0; i < 20; i++) g.fixedUpdate(1 / 60); key('keyup', 'KeyW'); for (let i = 0; i < 12; i++) draw(); };
  window.__memory = () => {
    const M = window.__mem, name = new Map(), props = g.renderer.properties, sum = (m) => [...m.values()].reduce((a, b) => a + (b.bytes ?? b), 0);
    const seen = (t, who) => { if (!t?.isTexture) return; const w = props.get(t).__webglTexture; if (w && !name.has(w)) name.set(w, t.name || who); };
    g.scene.traverse((o) => { for (const m of [].concat(o.material ?? [])) { for (const k in m) seen(m[k], `${m.name || o.name || m.type}.${k}`); for (const k in m.uniforms ?? {}) seen(m.uniforms[k]?.value, `${m.name || o.name}.${k}`); } });
    const t = [...M.tex.entries()].map(([w, r]) => ({ name: name.get(w) ?? (r.rt ? 'render target' : 'unnamed'), w: r.w, h: r.h, d: r.d, faces: r.faces ?? 1, f: typeof r.f === 'number' ? '0x' + r.f.toString(16) : r.f, mips: r.mips, rt: r.rt, mb: +(r.bytes / 1048576).toFixed(2) })).sort((a, b) => b.mb - a.mb);
    const mb = (x) => +(x / 1048576).toFixed(1);
    return { textures: +t.filter((x) => !x.rt).reduce((a, b) => a + b.mb, 0).toFixed(1), targets: +(t.filter((x) => x.rt).reduce((a, b) => a + b.mb, 0) + mb(sum(M.rb))).toFixed(1), meshes: mb(sum(M.buf)), nTex: t.filter((x) => !x.rt).length, top: t.slice(0, 30), noMips: t.filter((x) => !x.rt && !x.mips && x.mb > 0.3).length, uncompressed: t.filter((x) => !x.rt && x.f !== 'compressed').length };
  };
  window.__lights = () => { const out = []; g.scene.traverse((o) => { if (o.isLight && o.visible) out.push(`${o.type}${o.name ? ' ' + o.name : ''}${o.castShadow ? ` SHADOW ${o.shadow.mapSize.x}` : ''} i=${(+o.intensity).toFixed(2)}`); }); return out; };
  return 1;
}})(${JSON.stringify(Q)}, ${JSON.stringify(arg('eval', ''))})`);

/** What Windows says this browser is holding on the card, in MB. */
const processVram = () => { if (process.platform !== 'win32') return null; try { return +execFileSync('powershell', ['-NoProfile', '-Command', `$ids=@(${chrome.pid});$ids+=(Get-CimInstance Win32_Process -Filter "ParentProcessId=${chrome.pid}").ProcessId;$s=(Get-Counter '\\GPU Process Memory(*)\\Dedicated Usage' -ErrorAction SilentlyContinue).CounterSamples|?{$n=$_.InstanceName;$ids|?{$n -like "pid_$($_)_*"}};[math]::Round(($s|Measure-Object CookedValue -Sum).Sum/1MB)`], { encoding: 'utf8' }).trim(); } catch { return null; } };
/**
 * Who else is drawing. Windows counts graphics work per process: once a second for the whole run, everything that is not this
 * browser is added up, so a pass that shared the card says so instead of passing for a slow build.
 */
const others = (() => {
  if (process.platform !== 'win32') return { stop: () => null };
  const p = spawn('powershell', ['-NoProfile', '-Command', `$ids=@(${chrome.pid});$known=@{};while($true){$s=(Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples|?{$_.CookedValue -gt 0.5};$mine=0;$them=0;$who=@{};foreach($c in $s){if($c.InstanceName -match 'pid_(\\d+)_'){$i=[int]$Matches[1];if(-not $known[$i]){$known[$i]=1;$ids=@(${chrome.pid})+@((Get-CimInstance Win32_Process -Filter "ParentProcessId=${chrome.pid}").ProcessId)};if($ids -contains $i){$mine+=$c.CookedValue}else{$them+=$c.CookedValue;$who[$i]=1}}};$clk=(nvidia-smi --query-gpu=clocks.gr,clocks.mem,pstate --format=csv,noheader,nounits);Write-Output ("{0:N1};{1:N1};{2};{3}" -f $mine,$them,$clk,(($who.Keys|%{(Get-Process -Id $_ -ErrorAction SilentlyContinue).ProcessName}) -join '+'))}`], { stdio: ['ignore', 'pipe', 'ignore'] });
  let t = ''; p.stdout.on('data', (d) => { t += d; }); const at = Date.now();
  return { stop: () => { p.kill(); return { seconds: Math.round((Date.now() - at) / 1000), samples: t.trim().split(/\r?\n/).filter(Boolean).map((l) => l.split(';')).map(([m, o, c, w]) => ({ mine: +m.replace(',', ''), others: +o.replace(',', ''), clock: c, who: w })) }; } };
})();
const card = () => { try { return execFileSync('nvidia-smi', ['--query-gpu=utilization.gpu,memory.used', '--format=csv,noheader'], { encoding: 'utf8' }).trim(); } catch { return null; } };

const res = { label: LABEL, size: `${W}x${HH}@${DPR}`, quality: Q, card: await ev('window.__R'), before: card(), areas: {} };
res.drawn = await ev(`(()=>{const v=game.renderer.getDrawingBufferSize(new (game.camera.position.constructor)());return v.x+'x'+v.y})()`).catch(() => null);
console.log(`# ${LABEL} ${res.size} ${Q} drawn ${res.drawn} on ${res.card}; card before: ${res.before}`);
if (PACED) {
  // Played at the screen's pace, with the card's own clock read four times a second. --why times every graphics call and every
  // part of the game to name what held a frame up; it doubles the processor's work, so leave it off for the numbers.
  for (const s of AREAS.filter((a) => !ONLY || ONLY.includes(a.n))) {
    let t = ''; const smi = process.platform === 'win32' ? spawn('nvidia-smi', ['--query-gpu=clocks.gr,pstate,utilization.gpu', '--format=csv,noheader,nounits', '-lms', '250'], { stdio: ['ignore', 'pipe', 'ignore'] }) : null; smi?.stdout.on('data', (d) => { t += d; });
    const TRACE = process.argv.includes('--trace'); if (TRACE) await cmd('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordContinuously', includedCategories: ['gpu', 'viz', 'cc', 'skia', 'skia.gpu', 'gpu.angle', 'toplevel', 'blink', 'ipc', 'drdc', 'disabled-by-default-gpu.service', 'disabled-by-default-skia', 'disabled-by-default-skia.gpu', 'disabled-by-default-skia.shaders', 'disabled-by-default-cc.debug', 'disabled-by-default-viz.debug'] } }, true);
    const r = (res.areas[s.n] = await ev(`window.__paced(${JSON.stringify(s)},${PACED},${process.argv.includes('--why')})`)); smi?.kill();
    if (TRACE) {
      const over = new Promise((ok) => { traceDone = ok; }); await cmd('Tracing.end', {}, true); await over; const who = {}; for (const e of traced) if (e.ph === 'M' && /_name$/.test(e.name)) who[e.name === 'process_name' ? e.pid : `${e.pid}:${e.tid}`] = e.args.name;
      const big = traced.filter((e) => e.dur > 25000 && !/MessagePump|ThreadPool_RunTask|WaitableEvent::Wait|SyncWait/.test(e.name)).sort((a, b) => a.ts - b.ts), t0 = Math.min(...traced.filter((e) => e.ts).map((e) => e.ts));
      for (const e of big.slice(0, 60)) console.log(`     trace ${((e.ts - t0) / 1000).toFixed(0)} ms +${(e.dur / 1000).toFixed(0)}  ${who[e.pid] ?? e.pid}/${who[`${e.pid}:${e.tid}`] ?? e.tid}  ${e.name}  ${JSON.stringify(e.args ?? {}).slice(0, 220)}`);
      // Every shader the browser itself built, by name: these are the page's own text and boxes, not the game's picture.
      const named = new Map(); for (const e of traced) if (/pipeline|shader|compile/i.test(e.name) && (e.dur ?? 0) > 3000) { const k = `${e.name} ${JSON.stringify(e.args ?? {}).slice(0, 260)}`; if (!named.has(k)) named.set(k, [(e.ts - t0) / 1000, e.dur / 1000]); }
      for (const [k, [at, ms]] of [...named].sort((a, b) => b[1][1] - a[1][1]).slice(0, 24)) console.log(`     built ${at.toFixed(0)} ms +${ms.toFixed(0)}  ${k}`);
      traced.length = 0;
    }
    r.clocks = t.trim().split(/\r?\n/).filter(Boolean);
    const mhz = r.clocks.map((x) => parseInt(x)).filter(Boolean).sort((a, b) => a - b);
    console.log(`${s.n.padEnd(9)} ${r.fps} fps over ${r.frames} frames  gap p50/p95/worst ${r.gap.p50}/${r.gap.p95}/${r.gap.worst}  gpu ${r.gpu.p50}/${r.gpu.p95}/${r.gpu.worst}  cpu ${r.cpu.p50}/${r.cpu.p95}/${r.cpu.worst}  card ${mhz[0]}..${mhz[mhz.length >> 1]}..${mhz[mhz.length - 1]} MHz  over 12 ms ${r.over12.length}${r.over12.length ? ` (${r.over12.slice(0, 8).map((m) => m.join(':')).join(' ')})` : ''}  missed ${r.missed.length}: ${r.missed.slice(0, 12).map((m) => `${m[0]}(${m[1]} ms, gpu ${m[2]}, cpu ${m[3]})`).join(' ')}`);
    if (process.argv.includes('--why')) for (const [f, up, dr, ui] of r.near) console.log(`     around frame ${f}: page ${ui.join(' ; ') || 'unchanged'}; sent ${up.filter((u) => !/,8,8$/.test(u[2])).map((u) => u.join(' ')).join('; ') || 'nothing big'}; seen first time: ${dr.map((u) => u.join(' ')).join('; ') || 'nothing'}`);
    for (const x of r.long) console.log(`     held up near frame ${x[0]}: ${x[1]} ms (${x[2]} blocked)  ${x[3]}`);
    for (const x of r.slow.filter((x) => x[2] > 12)) console.log(`     frame ${x[0]}: ${x[1]} ${x[2]} ms  drawing ${x[3]}  ${x[4]}`);
  }
  res.load = await ev('window.__load'); console.log('first level ready in', Math.round(res.load.ch1_office + (res.load.ch1_office_prepare ?? 0)), 'ms');
  res.others = others.stop(); console.log('others on the card:', JSON.stringify(res.others?.samples.map((x) => `${x.others}% ${x.who}`))); if (arg('out')) writeFileSync(arg('out'), JSON.stringify(res, null, 1)); await cleanup(); process.exit(0);
}
if (process.argv.includes('--wake-test')) {
  // The same ride four times, each after five idle seconds; the card is woken first on every second one.
  for (const s of AREAS.filter((a) => !ONLY || ONLY.includes(a.n))) { await ev(`window.__area(${JSON.stringify(s)},${FRAMES})`); for (const wake of [0, 1500, 0, 1500]) { await new Promise((r) => setTimeout(r, 5000)); const clk = execFileSync('nvidia-smi', ['--query-gpu=clocks.gr,pstate', '--format=csv,noheader'], { encoding: 'utf8' }).trim(); const r = await ev(`window.__area(${JSON.stringify(s)},${FRAMES},${wake})`); console.log(`${s.n.padEnd(9)} ${wake ? 'woken ' : 'asleep'} (${clk})  p50/p95/worst ${r.gpu.p50}/${r.gpu.p95}/${r.gpu.worst}  first 24: ${r.gpuAll.slice(0, 24).map((x) => x.toFixed(1)).join(' ')}  later over 12: ${r.gpuAll.map((x, i) => [i, x]).filter(([i, x]) => i > 23 && x > 12).map(([i, x]) => `${i}:${x}`).join(' ') || 'none'}`); } }
  others.stop(); await cleanup(); process.exit(0);
}
for (const s of AREAS) {
  if (ONLY && !ONLY.includes(s.n)) continue;
  const r = (res.areas[s.n] = await ev(`window.__area(${JSON.stringify(s)},${FRAMES})`)); r.memory = await ev('window.__memory()'); r.lights = await ev('window.__lights()'); r.vram = processVram();
  console.log(s.n.padEnd(9), `gpu ${r.gpu ? `${r.gpu.p50}/${r.gpu.p95}/${r.gpu.worst}` : 'n/a'} ms  cpu ${r.cpu.p50}/${r.cpu.p95}/${r.cpu.worst}  tick ${r.tick.p95}  calls ${r.callsWorst}  tris ${(r.trisWorst / 1e6).toFixed(2)}M  tex ${r.memory.textures} rt ${r.memory.targets} mesh ${r.memory.meshes} MB  process ${r.vram ?? '?'} MB  stalls ${JSON.stringify(r.stalls)}${r.disjoint ? '  (disjoint)' : ''}`);
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await ev(`window.__pose(${JSON.stringify(s)})`); const p = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 90 }); writeFileSync(join(SHOTS, `${LABEL}-${s.n}.jpg`), Buffer.from(p.data, 'base64')); }
}
res.load = await ev('window.__load'); res.after = card(); res.others = others.stop(); res.errors = [...new Set(errors)].slice(0, 6);
console.log('level load, ms:', JSON.stringify(res.load), ' card after:', res.after, res.errors.length ? `ERRORS ${res.errors}` : '');
if (arg('out')) writeFileSync(arg('out'), JSON.stringify(res, null, 1));
await cleanup(); process.exit(0);
