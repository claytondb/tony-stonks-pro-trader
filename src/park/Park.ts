/**
 * A PARK — a site, a name, and a list of pieces with where they stand. This file knows how to turn one into a level, a line of text that
 * can be sent to somebody, and something kept between visits.
 */
import * as THREE from 'three';
import { PlaceKit } from '../world/PlaceKit';
import type { V3 } from '../world/LevelKit';
import type { OfficeInterior } from '../world/OfficeLevel';
import type { BuiltLevelDef, Footprint } from '../world/LevelRegistry';
import type { LevelData } from '../levels/LevelData';
import { parkGoalSet, type LevelGoalSet } from '../gameplay/GoalSystem';
import { clearRecords } from '../gameplay/Records';
import { piece, pieceById, type Piece } from './Pieces';
import { levelOf, siteById, SITES, type SiteId } from './Sites';

/** One piece on the floor. Metres on a half-metre grid, height on whatever it stands on, and quarter-hours of turn (24 to the circle). */
export interface Placed { id: number; x: number; y: number; z: number; turn: number }
export interface Park { uid: string; name: string; site: SiteId; pieces: Placed[] }
export const TURNS = 24, GRID = 0.5, MOST = 200, NAME_MOST = 28;
export const yawOf = (turn: number): number => (turn / TURNS) * Math.PI * 2;

const uid = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
/** "Untitled floor", or "Untitled floor 2" if there is one already. */
const freshName = (): string => { const had = new Set(kept().map((k) => decode(k.code)?.name)); let n = 1; while (had.has(n > 1 ? `Untitled floor ${n}` : 'Untitled floor')) n++; return n > 1 ? `Untitled floor ${n}` : 'Untitled floor'; };
export const emptyPark = (site: SiteId, name = freshName()): Park => { const s = siteById(site).start; return { uid: uid(), name, site, pieces: [{ id: piece('start').id, x: s[0], y: 0, z: s[1], turn: Math.round((s[2] / 360) * TURNS) % TURNS }] }; };
export const copyPark = (p: Park, fresh = false): Park => ({ ...p, uid: fresh ? uid() : p.uid, pieces: p.pieces.map((q) => ({ ...q })) });

// ---- into a level --------------------------------------------------------------------------------------------------------------------
/** The corners of a piece's outline where it stands. */
export function outline(q: Placed, p: Piece): [number, number][] { const [x0, x1, z0, z1] = p.foot, a = yawOf(q.turn), c = Math.cos(a), s = Math.sin(a); return ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as [number, number][]).map(([x, z]) => [q.x + x * c + z * s, q.z - x * s + z * c]); }
/** Is all of it on the floor? A hair over the edge is not worth arguing about. */
export function fits(q: Placed, p: Piece, site: SiteId): boolean { const [hx, hz] = siteById(site).half; return outline(q, p).every(([x, z]) => Math.abs(x) <= hx + 0.05 && Math.abs(z) <= hz + 0.05); }

const of = (p: Park, kind: Piece['kind']) => p.pieces.filter((q) => pieceById(q.id)?.kind === kind), at = (q: Placed): V3 => [q.x, q.y, q.z];
/** A ramp pushed up against the wall takes that much of the wall's ledge with it. */
function clearEdges(k: PlaceKit, p: Park): void {
  const things = p.pieces.flatMap((q) => { const t = pieceById(q.id); return t && !t.kind ? [{ q, t, a: yawOf(q.turn) }] : []; }), M = 0.4, all = k.rails.splice(0), tall = new Map<Piece, number>(), at = new THREE.Vector3();
  const top = (t: Piece) => { let h = tall.get(t); if (h === undefined) tall.set(t, (h = new THREE.Box3().setFromObject(look(t)).max.y)); return h; };
  const taken = (v: THREE.Vector3) => things.some(({ q, t, a }) => { const dx = v.x - q.x, dz = v.z - q.z, x = dx * Math.cos(a) - dz * Math.sin(a), z = dx * Math.sin(a) + dz * Math.cos(a); return x > t.foot[0] - M && x < t.foot[1] + M && z > t.foot[2] - M && z < t.foot[3] + M && q.y + top(t) > v.y + 0.1; });
  for (const r of all) {
    const l = r.start.distanceTo(r.end), n = Math.max(1, Math.ceil(l / 0.25)); let from = -1; const put = (i: number, j: number) => { if ((j - i) * (l / n) >= 1.5) k.rails.push({ start: r.start.clone().lerp(r.end, i / n), end: r.start.clone().lerp(r.end, j / n) }); };
    for (let i = 0; i <= n; i++) { const no = taken(at.copy(r.start).lerp(r.end, i / n)); if (!no && from < 0) from = i; if (no && from >= 0) { put(from, i - 1); from = -1; } } if (from >= 0) put(from, n);
  }
}
export function build(p: Park): { interior: OfficeInterior; foot: Footprint[] } {
  const site = siteById(p.site), k = new PlaceKit('park'); site.build(k); clearEdges(k, p);
  for (const q of p.pieces) { const t = pieceById(q.id); if (!t || t.kind) continue; const one = new PlaceKit(t.key); t.build(one); k.graft(one, q.x, q.y, q.z, yawOf(q.turn)); }
  return { interior: site.finish(k), foot: k.foot };
}
export function goalsOf(p: Park): LevelGoalSet {
  return parkGoalSet(levelOf(p.site), p.name, { letters: of(p, 'letter').map(at), smash: of(p, 'smash').map((q) => ({ label: pieceById(q.id)!.smash!, position: at(q) })), rails: p.pieces.filter((q) => ['Rails and ledges', 'Steps'].includes(pieceById(q.id)?.group ?? '')).length });
}
/** Guards walk seven metres the way they were turned, and back. */
export function beatsOf(p: Park): [V3, V3][] { const [hx, hz] = siteById(p.site).half, lim = (v: number, h: number) => Math.max(-h + 1, Math.min(h - 1, v)); return of(p, 'guard').map((q) => { const a = yawOf(q.turn); return [at(q), [lim(q.x + Math.sin(a) * 7, hx), q.y, lim(q.z + Math.cos(a) * 7, hz)]] as [V3, V3]; }); }

const shell = (p: Park): LevelData => {
  const site = siteById(p.site), [hx, hz] = site.half, s = of(p, 'start')[0] ?? { x: site.start[0], y: 0, z: site.start[1], turn: Math.round((site.start[2] / 360) * TURNS) };
  return { id: levelOf(p.site), chapter: 99, name: p.name, subtitle: site.name, description: site.about, groundSize: 60, spawnPoint: { position: [s.x, s.y + 0.7, s.z], rotation: (s.turn / TURNS) * 360 }, bounds: { minX: -hx, maxX: hx, minZ: -hz, maxZ: hz }, goals: [], timeLimit: 0 } as unknown as LevelData;
};
/** What is on the floor just now. The empty sites are levels too, for the tools that bake their light. */
let current: Park | null = null;
export const usePark = (p: Park | null): void => { current = p; };
const on = (site: SiteId): Park => (current?.site === site ? current : { uid: 'empty', name: siteById(site).name, site, pieces: [] });
export const parkLevel = (levelId: string): LevelData | undefined => { const s = SITES.find((q) => levelOf(q.id) === levelId); return s && shell(on(s.id)); };
export const parkGoals = (levelId: string): LevelGoalSet | null => { const s = SITES.find((q) => levelOf(q.id) === levelId); return s ? goalsOf(on(s.id)) : null; };
let foot: Footprint[] = [];
export const parkDef = (levelId: string): BuiltLevelDef | undefined => { const s = SITES.find((q) => levelOf(q.id) === levelId); return s && { build: () => { const b = build(on(s.id)); foot = b.foot; return b.interior; }, minimap: () => foot, get police() { return beatsOf(on(s.id)); } }; };

/** A piece as it looks, for the planner: made once, and copied for as many as there are. Its lamp is out: one light more or less in the
 * scene and every shader in it is built again. LampPool lends it one of its own. */
const looks = new Map<number, THREE.Object3D>();
export function look(p: Piece): THREE.Object3D { let o = looks.get(p.id); if (!o) { const k = new PlaceKit(p.key); p.build(k); o = k.done({ width: 1, depth: 1, height: 1 }, 1).root; o.name = `look:${p.key}`; o.traverse((l) => { if ((l as THREE.Light).isLight) { l.visible = false; l.userData.planned = true; } }); looks.set(p.id, o); } return o.clone(); }

// ---- into a line of text ---------------------------------------------------------------------------------------------------------------
const PREFIX = 'TSP1.';
export function encode(p: Park): string {
  const name = new TextEncoder().encode(p.name.slice(0, NAME_MOST)), n = Math.min(p.pieces.length, MOST), b = new Uint8Array(4 + name.length + n * 5 + 1); b[0] = 1; b[1] = SITES.findIndex((s) => s.id === p.site); b[2] = n; b[3] = name.length; b.set(name, 4); let i = 4 + name.length;
  for (const q of p.pieces.slice(0, n)) { b[i++] = q.id; b[i++] = Math.round(q.x / GRID) + 128; b[i++] = Math.round(q.z / GRID) + 128; b[i++] = Math.round(q.y / 0.05); b[i++] = q.turn % TURNS; }
  let sum = 7; for (let j = 0; j < i; j++) sum = (sum * 31 + b[j]) & 255; b[i] = sum;
  return PREFIX + btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** Null if it is not one of ours, or did not arrive whole. Pieces this version does not know are left out. */
export function decode(text: string): Park | null {
  const m = text.replace(/\s+/g, '').match(/TSP1\.([A-Za-z0-9_-]{8,})/); if (!m) return null;
  try {
    const raw = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), b = Uint8Array.from(raw, (c) => c.charCodeAt(0)), len = 4 + b[3] + b[2] * 5; if (b[0] !== 1 || !SITES[b[1]] || b[2] > MOST || b.length < len + 1) return null;
    let sum = 7; for (let j = 0; j < len; j++) sum = (sum * 31 + b[j]) & 255; if (sum !== b[len]) return null;
    const pieces: Placed[] = [], n = new Map<number, number>(); for (let i = 4 + b[3]; i < len; i += 5) { const t = pieceById(b[i]), had = n.get(b[i]) ?? 0; if (!t || had >= (t.most ?? MOST)) continue; n.set(t.id, had + 1); pieces.push({ id: b[i], x: (b[i + 1] - 128) * GRID, z: (b[i + 2] - 128) * GRID, y: b[i + 3] * 0.05, turn: b[i + 4] % TURNS }); }
    if (!n.has(piece('start').id)) pieces.unshift(emptyPark(SITES[b[1]].id, '').pieces[0]);
    return { uid: uid(), name: clean(new TextDecoder().decode(b.slice(4, 4 + b[3]))), site: SITES[b[1]].id, pieces };
  } catch { return null; }
}
export const clean = (name: string): string => name.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, NAME_MOST) || 'Untitled floor';

// ---- kept between visits -----------------------------------------------------------------------------------------------------------------
const KEEP = 'tsp_parks', DRAFT = 'tsp_park_draft';
export interface Kept { uid: string; code: string; thumb: string; changed: number }
const read = <T,>(k: string, none: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? none; } catch { return none; } }, write = (k: string, v: unknown): boolean => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
export const kept = (): Kept[] => read<Kept[]>(KEEP, []).filter((q) => q && q.uid && q.code).sort((a, b) => b.changed - a.changed);

/** Levels made in the old editor, carried over once: each thing becomes the nearest piece there is, on the square. The old ones stay where they were. */
const WAS: Record<string, string> = { rail: 'rail', rail_angled: 'railKink', rail_curved: 'railCurve', ramp: 'kicker', kicker: 'kicker', quarter_pipe: 'quarter', quarter_pipe_small: 'quarter', quarter_pipe_med: 'quarterWide', quarter_pipe_large: 'vert', half_pipe: 'spine', fun_box: 'funbox', stairs: 'steps', platform: 'platform', manual_pad: 'pad', desk: 'desk', cubicle: 'cubicles', water_cooler: 'cooler', planter: 'planter', car: 'sedan', bench: 'bench', trash_can: 'bin', cone: 'cone', barrier: 'barrier', tree_small: 'tree', shrub_small: 'plant', shrub_medium: 'plant', shrub_large: 'plant', filing_cabinet: 'servers' };
interface OldLevel { name?: string; spawnPoint?: { position?: number[]; rotation?: number }; objects?: { type: string; position: number[]; rotation?: number[] }[] }
export function adoptOld(): number {
  if (read('tsp_parks_adopted', 0)) return 0; write('tsp_parks_adopted', 1); let n = 0; const turnOf = (deg = 0) => ((Math.round((deg / 360) * TURNS) % TURNS) + TURNS) % TURNS;
  for (const old of read<OldLevel[]>('tony-stonks-editor-levels', [])) try {
    const p = emptyPark('square', clean(old.name ?? '')), [hx, hz] = siteById('square').half, far = Math.max(1, ...(old.objects ?? []).map((o) => Math.max(Math.abs(o.position[0]) / (hx - 5), Math.abs(o.position[2]) / (hz - 5)))), put = (v: number) => Math.round(v / far / GRID) * GRID;
    const s = old.spawnPoint; if (s?.position) Object.assign(p.pieces[0], { x: put(s.position[0]), z: put(s.position[2]), turn: turnOf(s.rotation) });
    for (const o of old.objects ?? []) if (WAS[o.type] && p.pieces.length < MOST) p.pieces.push({ id: piece(WAS[o.type]).id, x: put(o.position[0]), y: 0, z: put(o.position[2]), turn: turnOf(o.rotation?.[1]) });
    if (p.pieces.length > 1 && keep({ ...p, uid: `old${n}` }, './ui/levels/park_square.jpg')) n++;
  } catch { /* not a level after all */ }
  return n;
}
export function keep(p: Park, thumb: string): boolean { const all = kept(), was = all.find((q) => q.uid === p.uid), code = encode(p); if (was?.code !== code) clearRecords(`park:${p.uid}`); return write(KEEP, [{ uid: p.uid, code, thumb, changed: Date.now() }, ...all.filter((q) => q.uid !== p.uid)]); }
export const forget = (id: string): void => { write(KEEP, kept().filter((q) => q.uid !== id)); clearRecords(`park:${id}`); };
/** The floor on the drawing board, while it is ridden from there: until the next one, its number means it as it stands, not as it was saved. */
let trying: Park | null = null;
export const tryOut = (p: Park | null): void => { trying = p; };
export function find(id: string): Park | null { if (trying?.uid === id) return trying; const k = kept().find((q) => q.uid === id); const p = (k && decode(k.code)) || samples().find((q) => q.uid === id) || null; return p && { ...p, uid: id }; }
/** Whatever was on the drawing board, saved or not. */
export const setDraft = (p: Park): void => { write(DRAFT, { uid: p.uid, code: encode(p) }); };
export function draft(): Park | null { const d = read<{ uid: string; code: string } | null>(DRAFT, null), p = d && decode(d.code); return p ? { ...p, uid: d!.uid } : null; }

// ---- to start from ---------------------------------------------------------------------------------------------------------------------------
type Row = [string, number, number, number?, number?];
const plan = (id: string, name: string, site: SiteId, rows: Row[]): Park => ({ uid: id, name, site, pieces: rows.map(([key, x, z, deg = 0, y = 0]) => ({ id: piece(key).id, x, y, z, turn: ((Math.round((deg / 360) * TURNS) % TURNS) + TURNS) % TURNS })) });
export const samples = (): Park[] => [
  plan('sample-friday', 'Casual Friday', 'floor', [
    ['start', -14, 14, 135], ['quarterCorner', 23, 23, 0], ['quarterWide', 14, 23, 0], ['quarterWide', 2, 23, 0], ['quarterWide', 23, 14, 90], ['quarter', 23, 5, 90],
    ['quarterCorner', -23, -23, 180], ['quarterWide', -14, -23, 180], ['quarterWide', -2, -23, 180], ['quarterWide', -23, -14, 270], ['quarter', -23, -5, 270],
    ['funbox', 0, 0, 45], ['railKink', 5, 9, 135], ['ledgeLong', -9, 1, 45], ['rail', 9, -5, 45], ['pad', -2, 12, 90], ['steps', 13, -14, 90], ['whiteboard', -9, -11, 180], ['coffee', -9, -7, 0], ['board', 1.5, -14, 0],
    ['cubicles', -18, 8, 0], ['cubicles', -18, 13, 0], ['servers', 19, -21, 0], ['vending', 22.5, -13, 270], ['officePlanter', 17, 4, 90], ['couch', -20, 19, 135],
    ['cooler', -13.5, 7, 0], ['cooler', 21.5, -8, 0], ['plant', 9, 17, 0], ['plant', -13, -17, 0], ['bin', 1.5, -18, 0], ['box', 16, -8, 0],
    ['letter', 0, 0, 0, 0.95], ['letter', 5, 9, 0, 0.8], ['letter', -9, 1, 0, 0.45], ['letter', 14, 21.5, 0, 1], ['letter', 17, -14, 0, 0.5], ['letter', -21.5, -14, 0, 1], ['guard', 8, 1, 180], ['guard', -5, 16, 90],
  ]),
  plan('sample-sky', 'Sky High', 'roof', [
    ['start', 0, 13, 180], ['rollin', 0, 20, 180], ['vert', 0, -23.5, 180], ['vert', -8, -23.5, 180], ['quarterCorner', 24, -24, 90], ['quarterWide', 24, -15, 90], ['quarterCorner', 24, 24, 0], ['quarterWide', 15, 24, 0], ['quarterWide', 24, 15, 90],
    ['quarterWide', -24, 10, 270], ['quarter', -24, 1, 270], ['spine', -9, 4, 90], ['kickerBig', 8, 4, 180], ['container', 8, -2, 90], ['railLong', 3, -9, 0], ['railCurve', -8, -12, 0], ['ledgeLong', 15, 3, 0], ['barrier', -15, -6, 90], ['barrier', -11, -6, 90],
    ['crates', -20, -18, 45], ['platform', -14, 18, 0], ['wedge', -10, 18, 270], ['rail', -14, 18, 90, 1], ['lamp', 20, 0, 270], ['lamp', -20, -8, 90],
    ['cone', 4.5, 1, 0], ['cone', 11.5, 1, 0], ['plant', -21, 21, 0], ['plant', 21, -9, 0], ['bin', 6, 16, 0],
    ['letter', 8, -2, 0, 2.6], ['letter', 0, -21, 0, 1.6], ['letter', -9, 4, 0, 1.7], ['letter', 3, -9, 0, 0.5], ['letter', -14, 18, 0, 1.3], ['letter', 22, 22, 0, 1], ['guard', 12, 10, 270],
  ]),
  plan('sample-lunch', 'Lunch Break', 'square', [
    ['start', 0, 22, 180], ['stepsBig', 0, 6, 180], ['steps', -15, -4, 90], ['steps', 15, -4, 270], ['bank', 0, -25, 180], ['bank', -6, -25, 180], ['bank', 6, -25, 180], ['quarterWide', -25, 12, 270], ['quarterWide', 25, 12, 90], ['quarter', -25, -20, 270], ['quarter', 25, -20, 90],
    ['planter', -8, 14, 0], ['planter', 8, 14, 0], ['ledgeLong', -8, -12, 90], ['ledgeLong', 8, -12, 90], ['bench', -12, 8, 90], ['bench', 12, 8, 90], ['railLong', 0, -14, 90], ['tree', -17, 20, 0], ['tree', 17, 20, 0], ['tree', -17, -15, 0], ['tree', 17, -15, 0],
    ['taxi', 14, 17, 90], ['kicker', 9.5, 17, 90], ['pad', -14, 16, 90], ['bin', -3.5, 17, 0], ['bin', 3.5, 17, 0], ['bin', -21, 2, 0], ['bin', 21, 2, 0], ['cone', 14, 14, 0], ['cooler', 0, -21, 0],
    ['letter', 0, 2, 0, 1], ['letter', -13, -4, 0, 1], ['letter', 13, -4, 0, 1], ['letter', 14, 17, 0, 1.5], ['letter', 0, -14, 0, 0.6], ['letter', -23.5, 12, 0, 1], ['guard', -20, 6, 180], ['guard', 20, -8, 0],
  ]),
];
