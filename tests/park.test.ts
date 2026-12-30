/** Planned floors: a share code carries all of it and nothing broken gets in; the pieces are numbered for good; what is kept is kept. */
import { beforeEach, describe, expect, it } from 'vitest';
import { adoptOld, clean, copyPark, decode, draft, emptyPark, encode, find, fits, forget, keep, kept, MOST, NAME_MOST, samples, setDraft, tryOut, TURNS, type Park } from '../src/park/Park';
import { GROUPS, piece, pieceById, PIECES } from '../src/park/Pieces';
import { SITES } from '../src/park/Sites';
import { clearRecords, getHighScore, updateHighScore } from '../src/gameplay/Records';

const shape = (p: Park) => p.pieces.map((q) => [q.id, q.x, +q.y.toFixed(2), q.z, q.turn]);
beforeEach(() => { localStorage.clear(); tryOut(null); });

describe('the catalogue', () => {
  it('has a number and a name of its own for every piece, for good', () => {
    expect(new Set(PIECES.map((p) => p.id)).size).toBe(PIECES.length); expect(new Set(PIECES.map((p) => p.key)).size).toBe(PIECES.length); expect(Math.max(...PIECES.map((p) => p.id))).toBeLessThan(256);
    // Codes people have sent each other depend on these. Add to the list; never change it.
    expect([1, 5, 10, 20, 29, 40, 44, 60, 72, 80, 87, 100, 107].map((n) => pieceById(n)?.key)).toEqual(['kicker', 'quarterCorner', 'rollin', 'rail', 'bench', 'steps', 'wedgeHalf', 'whiteboard', 'officePlanter', 'taxi', 'lamp', 'start', 'guard']);
  });
  it('puts every piece on a shelf that exists, with an outline that has a size', () => { for (const p of PIECES) { expect(GROUPS).toContain(p.group); expect(p.foot[1]).toBeGreaterThan(p.foot[0]); expect(p.foot[3]).toBeGreaterThan(p.foot[2]); } });
});

describe('share codes', () => {
  it.each(samples().map((s) => [s.name, s] as const))('%s goes out and comes back the same', (_n, s) => { const back = decode(encode(s))!; expect(back.name).toBe(s.name); expect(back.site).toBe(s.site); expect(shape(back)).toEqual(shape(s)); });
  it('takes a full floor, every way round and every corner of the site', () => {
    const p = emptyPark('square', 'All of it'), any = PIECES.filter((q) => !q.most); while (p.pieces.length < MOST) { const i = p.pieces.length; p.pieces.push({ id: any[i % any.length].id, x: ((i * 7) % 105) / 2 - 26, z: ((i * 13) % 105) / 2 - 26, y: ((i * 3) % 60) * 0.05, turn: i % TURNS }); }
    expect(shape(decode(encode(p))!)).toEqual(shape(p));
  });
  it('is found inside a message, and broken over lines', () => { const c = encode(samples()[0]); expect(decode(`Try this: ${c}  - Dave`)).not.toBeNull(); expect(decode(c.replace(/(.{40})/g, '$1\n'))).not.toBeNull(); });
  it('turns away what is not whole', () => { const c = encode(samples()[0]); for (const bad of ['', 'hello', 'TSP1.', c.slice(0, -4), c.slice(0, 60) + (c[60] === 'A' ? 'B' : 'A') + c.slice(61)]) expect(decode(bad)).toBeNull(); });
  it('lets in one start and six letters, whatever it was sent, and finds him a start if there is none', () => {
    const p = emptyPark('roof', 'Crowded'), one = p.pieces[0]; p.pieces = [...Array(3).fill(one), ...Array.from({ length: 9 }, (_, i) => ({ ...one, id: piece('letter').id, x: i }))]; const q = decode(encode(p))!; expect(q.pieces.filter((k) => k.id === one.id)).toHaveLength(1); expect(q.pieces.filter((k) => k.id === piece('letter').id)).toHaveLength(6);
    p.pieces = [{ ...one, id: piece('rail').id }]; expect(decode(encode(p))!.pieces.map((k) => pieceById(k.id)!.key)).toEqual(['start', 'rail']);
  });
  it('leaves nothing in a name that a page could run', () => { expect(clean('<img src=x onerror=alert(1)>')).not.toMatch(/[<>]/); expect(clean('   ')).toBe('Untitled floor'); expect(clean('x'.repeat(99))).toHaveLength(NAME_MOST); });
});

describe('the ready-made floors', () => {
  it.each(samples().map((s) => [s.name, s] as const))('%s has one start, six letters, something to knock over, and nothing over the edge', (_n, s) => {
    const n = (kind: string) => s.pieces.filter((q) => pieceById(q.id)!.kind === kind).length; expect(n('start')).toBe(1); expect(n('letter')).toBe(6); expect(n('smash')).toBeGreaterThan(4);
    expect(s.pieces.filter((q) => !fits(q, pieceById(q.id)!, s.site)).map((q) => pieceById(q.id)!.key)).toEqual([]);
  });
  it('start on a site that exists', () => { for (const s of samples()) expect(SITES.map((q) => q.id)).toContain(s.site); });
});

describe('what is kept', () => {
  it('saves, finds, and forgets', () => { const p = emptyPark('roof', 'Mine'); expect(keep(p, 'pic')).toBe(true); expect(kept()).toHaveLength(1); expect(find(p.uid)?.name).toBe('Mine'); expect(find(p.uid)?.uid).toBe(p.uid); forget(p.uid); expect(find(p.uid)).toBeNull(); });
  it('is one entry however often it is saved, and a copy is another', () => { const p = emptyPark('roof', 'Mine'); keep(p, ''); keep(p, ''); keep(copyPark(p, true), ''); expect(kept()).toHaveLength(2); });
  it('remembers the drawing board', () => { const p = emptyPark('floor', 'Half done'); setDraft(p); expect(draft()?.uid).toBe(p.uid); expect(draft()?.name).toBe('Half done'); });
  it('rides what is on the board, not what was saved', () => { const p = emptyPark('floor', 'Before'); keep(p, ''); tryOut({ ...p, name: 'After' }); expect(find(p.uid)?.name).toBe('After'); tryOut(null); expect(find(p.uid)?.name).toBe('Before'); });
  it('numbers the untitled ones', () => { const p = emptyPark('floor'); expect(p.name).toBe('Untitled floor'); keep(p, ''); expect(emptyPark('roof').name).toBe('Untitled floor 2'); });
  it('carries levels over from the old editor, once, and leaves the old ones alone', () => {
    const old = JSON.stringify([{ name: 'March <b>test</b>', spawnPoint: { position: [0, 0.5, 40], rotation: 180 }, objects: [{ type: 'rail', position: [10, 0, -44], rotation: [0, 90, 0] }, { type: 'building_large', position: [40, 0, 0] }, { type: 'quarter_pipe_med', position: [-44, 0, 0], rotation: [0, -90, 0] }] }, { name: 'Empty' }, 'rubbish']); localStorage.setItem('tony-stonks-editor-levels', old);
    expect(adoptOld()).toBe(1); expect(adoptOld()).toBe(0); expect(kept()).toHaveLength(1); const p = find(kept()[0].uid)!; expect(p.name).not.toMatch(/[<>]/); expect(p.pieces.map((q) => pieceById(q.id)!.key)).toEqual(['start', 'rail', 'quarterWide']); expect(p.pieces[2].turn).toBe(18);
    expect(p.pieces.filter((q) => Math.abs(q.x) > 26 || Math.abs(q.z) > 26)).toEqual([]); expect(localStorage.getItem('tony-stonks-editor-levels')).toBe(old);
  });
  it('does not carry a record over to a floor that has been changed', () => {
    const p = emptyPark('floor', 'Easy'); keep(p, ''); updateHighScore(`park:${p.uid}`, 5000, 'C'); keep(p, ''); expect(getHighScore(`park:${p.uid}`)?.score).toBe(5000);
    p.pieces.push({ id: piece('rail').id, x: 0, y: 0, z: 0, turn: 0 }); keep(p, ''); expect(getHighScore(`park:${p.uid}`)).toBeNull(); updateHighScore('ch1_office', 7, 'D'); clearRecords(`park:${p.uid}`); expect(getHighScore('ch1_office')?.score).toBe(7);
  });
});
