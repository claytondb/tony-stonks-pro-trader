#!/usr/bin/env node
/**
 * QUIET AUDIT — runs visual-audit.mjs for several builds, but only counts a pass if nothing else was using the graphics card.
 *   node quiet-audit.mjs --root DIR --public DIR --builds before,after --rounds 2 [--busy BigIslandVR] [--try 'nolight=g.lightVolume.clear()']
 * --try runs the last build again at 1440p with something switched off, to see what it costs.
 * Waits for an idle card before each pass, watches for the named programs while it runs, and repeats any pass they touched.
 * Builds take turns, so a slow drift (heat, clocks) lands on both. Never touches the other program.
 */
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const TRY = arg('try') ? arg('try').split('||').map((t) => [t.slice(0, t.indexOf('=')), t.slice(t.indexOf('=') + 1)]) : [], LAST = BUILDS[BUILDS.length - 1];
writeFileSync(LOG, ''); const deadline = Date.now() + 8 * 3600e3;
const pass = async (name, build, dims, extra = []) => {
  const file = join(ROOT, `${name}.json`);
  for (let tries = 1; Date.now() < deadline && tries < 60; tries++) {
    await idle(); let touched = 0; rmSync(file, { force: true });
    const p = spawn(process.execPath, [join(ROOT, 'visual-audit.mjs'), '--dist', join(ROOT, build), '--public', PUB, '--label', name, ...dims, '--quality', 'high', '--out', file, ...extra], { cwd: ROOT, stdio: 'ignore' });
    const watch = setInterval(() => { try { touched += others(); } catch {} }, 1000); const code = await new Promise((r) => p.on('exit', r)); clearInterval(watch);
    const seen = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).others?.samples ?? [] : [], shared = seen.filter((x) => x.others > 10).length / Math.max(1, seen.length);
    if (!touched && !code && existsSync(file) && seen.length > 4 && shared < 0.1) { say(`${name}: clean (others on the card in ${Math.round(shared * 100)}% of ${seen.length} looks)`); return; }
    say(`${name}: ${code ? `exit ${code}` : touched ? 'a watched program ran' : seen.length < 5 ? `only ${seen.length} looks at who used the card` : `others used the card in ${Math.round(shared * 100)}% of looks: ${[...new Set(seen.map((x) => x.who).filter(Boolean))].slice(0, 3).join(' / ')}`}, again (${tries})`);
  }
};
for (let round = 1; round <= ROUNDS; round++) {
  for (const [size, dims] of SIZES) for (const b of BUILDS) await pass(`${b}-${size}-r${round}`, b, dims);
  for (const [n, js] of TRY) await pass(`${LAST}~${n}-1440-r${round}`, LAST, SIZES[0][1], ['--eval', js]);
}
say('DONE');
