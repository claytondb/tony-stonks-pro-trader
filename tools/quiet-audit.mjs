#!/usr/bin/env node
/**
 * QUIET AUDIT — runs visual-audit.mjs for several builds, but only counts a pass if nothing else was using the graphics card.
 *   node quiet-audit.mjs --root DIR --public DIR --builds before,after --rounds 2 [--busy BigIslandVR]
 * Waits for an idle card before each pass, watches for the named programs while it runs, and repeats any pass they touched.
 * Builds take turns, so a slow drift (heat, clocks) lands on both. Never touches the other program.
 */
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cpus } from 'node:os';
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const ROOT = arg('root', '.'), PUB = arg('public'), BUILDS = arg('builds', 'before,after').split(','), ROUNDS = +arg('rounds', 2), BUSY = arg('busy', 'BigIslandVR');
const LOG = join(ROOT, 'quiet.log'), say = (s) => { const t = `${new Date().toISOString().slice(11, 19)} ${s}`; console.log(t); appendFileSync(LOG, t + '\n'); }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const load = () => +execFileSync('nvidia-smi', ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits'], { encoding: 'utf8' }).trim();
const others = () => execFileSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8' }).split('\n').filter((l) => BUSY.split(',').some((b) => l.toLowerCase().includes(b.toLowerCase()))).length;
const cpuNow = async () => { const t = () => cpus().reduce((a, c) => { const v = c.times; return [a[0] + v.idle, a[1] + v.user + v.sys + v.idle + v.irq]; }, [0, 0]); const a = t(); await wait(900); const b = t(); return 100 * (1 - (b[0] - a[0]) / Math.max(1, b[1] - a[1])); };
const idle = async () => { for (let calm = 0, said = false; calm < 8;) { const c = await cpuNow(); if (others() || load() > 12 || c > 45) { calm = 0; if (!said) { say(`waiting: the machine is busy (graphics ${load()}%, processor ${Math.round(c)}%, ${others()} watched programs)`); said = true; } await wait(5000); } else calm++; } };
const SIZES = [['1440', ['--w', '2560', '--h', '1440']], ['4k', ['--w', '2560', '--h', '1440', '--dpr', '1.5']]];
writeFileSync(LOG, ''); const deadline = Date.now() + 5 * 3600e3;
for (let round = 1; round <= ROUNDS; round++) for (const [size, dims] of SIZES) for (const b of BUILDS) {
  for (let tries = 1; Date.now() < deadline; tries++) {
    await idle(); const name = `${b}-${size}-r${round}`; let touched = 0;
    const p = spawn(process.execPath, [join(ROOT, 'visual-audit.mjs'), '--dist', join(ROOT, b), '--public', PUB, '--label', name, ...dims, '--quality', 'high', '--out', join(ROOT, `${name}.json`)], { cwd: ROOT, stdio: 'ignore' });
    const watch = setInterval(() => { try { touched += others(); } catch {} }, 1000); const code = await new Promise((r) => p.on('exit', r)); clearInterval(watch);
    if (!touched && !code && existsSync(join(ROOT, `${name}.json`))) { say(`${name}: clean`); break; } say(`${name}: ${code ? `exit ${code}` : 'another program used the card'}, again (${tries})`); if (tries > 40) break;
  }
}
say('DONE');
