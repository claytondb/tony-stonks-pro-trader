/**
 * THE FLOOR PLANNER — pick a piece, put it down, turn it, ride it. It runs in the game's own renderer on the real floor in its real light, so
 * what is on the plan is what is skated. This file is the floor: camera, hands, undo. PlannerUI.ts is the paper round the edge.
 *
 *   mouse     left puts down or picks up, right lets go, right-drag looks round, wheel zooms
 *   keys      WASD or arrows move the view, Q/E swing it, R turns (Shift the other way), C copies, X removes, Ctrl+Z / Ctrl+Y
 *   pad       left stick moves, right stick looks, A down/up, B let go, X remove, Y copy, triggers turn, shoulders next piece, d-pad next group
 */
import * as THREE from 'three';
import { LightVolume } from '../rendering/LightVolume';
import { proceduralSounds } from '../audio/ProceduralSounds';
import { letterLook, piece, pieceById, PIECES, GROUPS, type Piece } from './Pieces';
import { siteById } from './Sites';
import { adoptOld, copyPark, encode, fits, GRID, keep, kept, look, MOST, outline, samples, setDraft, TURNS, yawOf, type Park, type Placed } from './Park';
import { PlannerUI } from './PlannerUI';

export interface PlannerHost {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement;
  /** Tony on his chair, to stand where he will start. */
  rider: THREE.Object3D;
  /** A lamp has come, gone or moved. */
  relight(): void;
  /** Draw the floor now, from where the camera is, and hand back a small picture. */
  snapshot(w: number, h: number): string;
}
export interface PlannerEvents { ride(p: Park): void; leave(): void; open(p: Park): void }

const STEP = 3;                                    // forty-five degrees, in quarter-hours
const PITCH: [number, number] = [0.42, 1.35], DIST: [number, number] = [9, 58];
const GOOD = new THREE.Color(0.0, 0.62, 0.2), BAD = new THREE.Color(1.0, 0.03, 0.01), PICK = new THREE.Color(1.0, 0.46, 0.0);

/** A bright line round a piece's footprint, with a mark on the side it faces. */
class Frame {
  readonly root = new THREE.Group();
  readonly mat = new THREE.MeshBasicMaterial({ color: GOOD, toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false });
  private bars = [0, 1, 2, 3].map(() => new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 1), this.mat));
  private mark: THREE.Mesh;
  constructor() { const s = new THREE.Shape([new THREE.Vector2(-0.34, 0), new THREE.Vector2(0.34, 0), new THREE.Vector2(0, 0.46)]), g = new THREE.ShapeGeometry(s); g.rotateX(Math.PI / 2); this.mark = new THREE.Mesh(g, this.mat.clone()); (this.mark.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide; this.root.add(...this.bars, this.mark); for (const m of this.root.children) { m.renderOrder = 5; (m as THREE.Mesh).castShadow = false; } this.root.visible = false; this.root.name = 'plannerFrame'; }
  show(q: Placed, p: Piece, c: THREE.Color): void {
    const e = 0.1, [x0, x1, z0, z1] = p.foot.map((v, i) => v + (i % 2 ? e : -e)), t = 0.12, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; const set = (i: number, x: number, z: number, sx: number, sz: number) => { this.bars[i].position.set(x, 0, z); this.bars[i].scale.set(sx, 1, sz); };
    set(0, cx, z0, w + t, t); set(1, cx, z1, w + t, t); set(2, x0, cz, t, d); set(3, x1, cz, t, d); this.mark.position.set(cx, 0, z1 + 0.1); this.mat.color.copy(c); (this.mark.material as THREE.MeshBasicMaterial).color.copy(c);
    this.root.position.set(q.x, q.y + 0.03, q.z); this.root.rotation.y = yawOf(q.turn); this.root.visible = true;
  }
  hide(): void { this.root.visible = false; }
  dispose(): void { for (const m of this.root.children) (m as THREE.Mesh).geometry.dispose(); this.mat.dispose(); (this.mark.material as THREE.Material).dispose(); this.root.removeFromParent(); }
}

export class Planner {
  readonly focus = new THREE.Vector3();
  park: Park;
  private things = new THREE.Group();
  private nodes = new Map<Placed, THREE.Object3D>();
  private frame = new Frame();
  private grid: THREE.Mesh;
  private ring: THREE.Mesh;
  /** What is in hand. `from` is where it was picked up, if it was: letting go puts it back. */
  private hand: { p: Piece; q: Placed; node: THREE.Object3D; from: Placed | null; /** Its place in the list, kept: the letters spell by order. */ at: number } | null = null;
  private over: Placed | null = null;
  private past: Placed[][] = [];
  private next: Placed[][] = [];
  private cam = { x: 0, z: 0, yaw: 0.6, pitch: 0.86, dist: 34 };
  private want = { ...this.cam };
  private keys = new Set<string>();
  private pointer = new THREE.Vector2(0, -0.2);
  private drag: { x: number; y: number; moved: number; button: number } | null = null;
  private pad = false;
  private padWas = new Set<number>();
  private group = 0;
  private lastOf = GROUPS.map(() => 0);
  private lastTurn = 0;
  private stale = true;
  private saveAt = 0;
  private seat = 0;
  private ui: PlannerUI;
  private ray = new THREE.Raycaster();
  private off: (() => void)[] = [];
  /** The text of it as it was last saved. */
  private saved: string | null;
  private wasOpen = false;
  /** Something has been put out or taken away since the lamps were last counted. */
  private unlit = true;

  constructor(private host: PlannerHost, container: HTMLElement, park: Park, private events: PlannerEvents) {
    this.park = copyPark(park); this.saved = kept().find((k) => k.uid === park.uid)?.code ?? null; this.seat = host.rider.position.y; const [hx, hz] = siteById(park.site).half;
    this.things.name = 'planner'; host.scene.add(this.things, this.frame.root); this.grid = grid(hx, hz); this.ring = ring(); host.scene.add(this.grid, this.ring);
    this.ui = new PlannerUI(container, {
      take: (p) => this.take(p), group: (i) => this.setGroup(i), undo: () => this.undo(), redo: () => this.redo(), ride: () => this.ride(), leave: () => { this.store(); events.leave(); },
      open: (p) => { if (this.unsaved()) keep(this.park, this.picture()); this.store(); events.open(p); },      // nothing is lost by opening another
      rename: (n) => { this.park.name = n; this.changed(); }, picture: () => this.picture(), park: () => this.park, saved: () => { this.saved = encode(this.park); this.refresh(); },
    });
    this.lay(); this.want.dist = this.cam.dist = hx * 2.1; this.listen(); this.setGroup(0); this.refresh(); const old = adoptOld(); if (old) this.ui.say(`${old === 1 ? 'A level' : `${old} levels`} from the old editor carried over. See Menu, Open a floor`);
  }
  /** Every piece there is, under the floor, so that the card has seen them all before the first one is asked for. */
  static catalogue(): THREE.Group { const g = new THREE.Group(); for (const p of PIECES) { const o = look(p); o.position.set((p.id % 10) * 4 - 20, -60, Math.floor(p.id / 10) * 4 - 20); g.add(o); } g.name = 'catalogue'; return g; }

  /** The page that is open over the floor, if one is: MenuNav works on that. */
  get screen(): HTMLElement | null { return this.ui.screen; }
  menu(): void { if (this.ui.open) this.ui.close(); else { this.drop(); this.ui.menu(); } }

  // ---- the floor -----------------------------------------------------------------------------------------------------------------------
  private node(q: Placed): THREE.Object3D {
    this.unlit = true; const p = pieceById(q.id)!, o = p.kind === 'letter' ? letterLook('STONKS'[Math.max(0, this.letters().indexOf(q)) % 6]) : p.kind === 'start' ? new THREE.Group() : look(p); o.traverse((m) => { m.receiveShadow = true; }); o.userData.placed = q; LightVolume.adopt(o); this.things.add(o); this.stand(o, q); return o;
  }
  private stand(o: THREE.Object3D, q: Placed): void { o.position.set(q.x, q.y, q.z); o.rotation.y = yawOf(q.turn); if (pieceById(q.id)?.kind === 'start') { this.host.rider.position.set(q.x, q.y + this.seat, q.z); this.host.rider.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawOf(q.turn)); this.host.rider.visible = true; } }
  private letters(): Placed[] { return this.park.pieces.filter((q) => pieceById(q.id)?.kind === 'letter'); }
  /** Put the whole plan out again from the list. */
  private lay(): void { this.unlit = true; this.things.clear(); this.nodes.clear(); this.over = null; for (const q of this.park.pieces) this.nodes.set(q, this.node(q)); this.stale = true; }

  /** The height of whatever flat thing is under (x, z), leaving `not` out of it. */
  private under(x: number, z: number, not: THREE.Object3D | null, from = 30): number {
    this.ray.set(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0)); this.ray.far = from + 1; const list = this.things.children.filter((o) => o !== not && o.visible && !pieceById((o.userData.placed as Placed).id)?.kind);
    for (const h of this.ray.intersectObjects(list, true)) { if (!h.face || /^(leaves|timber)/.test((h.object as THREE.Mesh).name) || /leaves/.test(((h.object as THREE.Mesh).material as THREE.Material)?.name ?? '')) continue; const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); return n.y > 0.94 ? Math.round(h.point.y / 0.05) * 0.05 : 0; }
    return 0;
  }
  private middle(q: Placed, p: Piece): [number, number] { const c = outline(q, p); return [(c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2]; }
  /** Whatever stood on something that has gone comes down. */
  private settle(): void { this.things.updateMatrixWorld(true); for (const q of this.park.pieces.filter((k) => k.y > 0.01).sort((a, b) => a.y - b.y)) { const p = pieceById(q.id)!, [x, z] = this.middle(q, p), y = this.under(x, z, this.nodes.get(q) ?? null, q.y + 0.2); if (y < q.y - 0.04) { q.y = y; this.stand(this.nodes.get(q)!, q); } } }

  private remember(): void { this.past.push(this.park.pieces.map((q) => ({ ...q }))); if (this.past.length > 80) this.past.shift(); this.next = []; }
  private step(from: Placed[][], to: Placed[][]): void { this.drop(); const was = from.pop(); if (!was) { this.ui.say('Nothing to undo'); return; } to.push(this.park.pieces); this.park.pieces = was; this.lay(); this.changed(); proceduralSounds.playMenuBack(); }
  undo(): void { this.step(this.past, this.next); }
  redo(): void { if (!this.next.length) { this.ui.say('Nothing to put back'); return; } this.step(this.next, this.past); }
  /** Is there anything here that would be missed? Not an empty floor, nor one of the ready-made ones just as it came. */
  private unsaved(): boolean { const code = encode(this.park); return code !== this.saved && this.park.pieces.length > 1 && !samples().some((s) => encode(s) === code); }
  private changed(): void { this.saveAt = performance.now() + 400; this.refresh(); }
  private refresh(): void { this.ui.count(this.park.pieces.length, MOST, this.past.length > 0, this.next.length > 0, this.unsaved()); }
  private store(): void { this.drop(); setDraft(this.park); this.saveAt = 0; }

  // ---- hands ------------------------------------------------------------------------------------------------------------------------------
  private setGroup(i: number): void { this.group = (i + GROUPS.length) % GROUPS.length; this.ui.showGroup(this.group, this.hand?.p ?? null); }
  /** Take a new one off the shelf. */
  take(p: Piece): void {
    const turn = this.hand?.q.turn ?? this.lastTurn; this.drop(); this.lastOf[GROUPS.indexOf(p.group)] = PIECES.filter((q) => q.group === p.group).indexOf(p);
    if (p.kind === 'start') { const s = this.park.pieces.find((q) => q.id === p.id); if (s) { this.lift(s); return; } }
    if (p.most && this.park.pieces.filter((q) => q.id === p.id).length >= p.most) { this.ui.say(p.kind === 'letter' ? 'All six letters are down' : `No more than ${p.most} of those`); return; }
    this.hold(p, { id: p.id, x: Math.round(this.cam.x), y: 0, z: Math.round(this.cam.z), turn }, null);
  }
  private hold(p: Piece, q: Placed, from: Placed | null, at = -1): void { this.unlit = true; const nth = at < 0 ? this.letters().length : this.park.pieces.slice(0, at).filter((k) => k.id === p.id).length, node = p.kind === 'letter' ? letterLook('STONKS'[Math.min(5, nth)]) : p.kind === 'start' ? new THREE.Group() : look(p); node.traverse((m) => { m.receiveShadow = true; }); LightVolume.adopt(node); node.userData.placed = q; this.things.add(node); this.hand = { p, q, node, from, at }; this.over = null; this.ui.showGroup(this.group = GROUPS.indexOf(p.group), p); this.stale = true; }
  /** Pick up one that is on the floor. */
  private lift(q: Placed): void { const p = pieceById(q.id)!, i = this.park.pieces.indexOf(q); this.remember(); this.park.pieces.splice(i, 1); this.nodes.get(q)?.removeFromParent(); this.nodes.delete(q); this.hold(p, { ...q }, { ...q }, i); proceduralSounds.playMenuSelect(); }
  /** Let go: back on the shelf, or back where it was. */
  drop(): void { const h = this.hand; if (!h) return; this.unlit = true; h.node.removeFromParent(); this.hand = null; if (h.from) { this.park.pieces.splice(h.at, 0, h.from); this.nodes.set(h.from, this.node(h.from)); this.past.pop(); } this.frame.hide(); this.stale = true; this.ui.showGroup(this.group, null); this.refresh(); }
  private put(): void {
    const h = this.hand; if (!h) return; if (!fits(h.q, h.p, this.park.site)) { this.ui.say('That hangs over the edge'); proceduralSounds.playMenuBack(); return; } if (h.q.y > siteById(this.park.site).tall) { this.ui.say('That is high enough'); proceduralSounds.playMenuBack(); return; } if (this.park.pieces.length >= MOST) { this.ui.say(`A floor holds ${MOST} pieces`); return; }
    if (this.park.pieces.some((q) => q.id === h.q.id && q.x === h.q.x && q.z === h.q.z && Math.abs(q.y - h.q.y) < 0.03 && q.turn === h.q.turn)) { this.ui.say('There is one there already'); return; }
    if (!h.from) this.remember(); const q = { ...h.q }; if (h.at < 0) this.park.pieces.push(q); else this.park.pieces.splice(h.at, 0, q); this.nodes.set(q, this.node(q)); this.lastTurn = q.turn; proceduralSounds.playLand(0.3); h.node.removeFromParent(); this.hand = null; const again = !h.from && !h.p.kind?.match(/start/); if (h.from) this.lay(); this.settle(); this.changed();
    if (again) this.take(h.p); else { this.frame.hide(); this.ui.showGroup(this.group, null); } this.stale = true;
  }
  private remove(q: Placed | null): void { if (this.hand) { if (this.hand.from && this.hand.p.kind !== 'start') { this.hand.from = null; this.hand.node.removeFromParent(); this.hand = null; this.lay(); this.settle(); this.changed(); this.frame.hide(); this.ui.showGroup(this.group, null); proceduralSounds.playMenuBack(); } else this.drop(); return; } if (!q) return; if (pieceById(q.id)?.kind === 'start') { this.ui.say('He has to start somewhere'); return; } this.remember(); this.park.pieces.splice(this.park.pieces.indexOf(q), 1); this.lay(); this.settle(); this.changed(); proceduralSounds.playMenuBack(); }
  private turn(by: number): void { if (this.hand) { this.hand.q.turn = (this.hand.q.turn + by + TURNS) % TURNS; this.lastTurn = this.hand.q.turn; } else if (this.over) { this.remember(); this.over.turn = (this.over.turn + by + TURNS) % TURNS; this.stand(this.nodes.get(this.over)!, this.over); this.settle(); this.changed(); } else return; this.stale = true; proceduralSounds.playMenuSelect(); }
  private copy(): void { const q = this.over; if (q && !this.hand) { const p = pieceById(q.id)!; if (p.kind === 'start') return; this.lastTurn = q.turn; this.take(p); } }
  private browse(by: number): void { const list = PIECES.filter((p) => p.group === GROUPS[this.group]), i = this.hand && this.hand.p.group === GROUPS[this.group] ? list.indexOf(this.hand.p) + by : this.lastOf[this.group]; this.take(list[(i + list.length) % list.length]); }
  ride(): void { this.store(); this.events.ride(copyPark(this.park)); }

  // ---- input -----------------------------------------------------------------------------------------------------------------------------------
  private listen(): void {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K | string, f: (e: never) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f as EventListener, o); this.off.push(() => t.removeEventListener(k, f as EventListener, o)); }, c = this.host.canvas;
    const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '');
    on(window, 'pointermove', (e: PointerEvent) => { const r = c.getBoundingClientRect(); this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); if (this.pad && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.usePad(false); this.stale = true;
      if (this.drag) { const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.x = e.clientX; this.drag.y = e.clientY; this.drag.moved += Math.abs(dx) + Math.abs(dy); if (this.drag.button === 1) this.pan(-dx * this.cam.dist * 0.0016, -dy * this.cam.dist * 0.0016); else if (this.drag.moved > 5) { this.want.yaw -= dx * 0.006; this.want.pitch = clamp(this.want.pitch + dy * 0.005, ...PITCH); this.cam.yaw = this.want.yaw; this.cam.pitch = this.want.pitch; } } });
    on(c, 'pointerdown', (e: PointerEvent) => { if (this.ui.open) return; (document.activeElement as HTMLElement | null)?.blur?.(); if (e.button === 0) this.act(); else { this.drag = { x: e.clientX, y: e.clientY, moved: 0, button: e.button }; e.preventDefault(); } });
    on(window, 'pointerup', (e: PointerEvent) => { const d = this.drag; if (d && d.button === e.button) { this.drag = null; if (e.button === 2 && d.moved <= 5) this.drop(); } });
    on(c, 'contextmenu', (e: Event) => e.preventDefault());
    on(c, 'wheel', (e: WheelEvent) => { e.preventDefault(); if (this.ui.open) return; if (e.shiftKey && this.hand) this.turn(Math.sign(e.deltaY || e.deltaX)); else this.want.dist = clamp(this.want.dist * Math.exp(Math.sign(e.deltaY) * 0.12), ...DIST); }, { passive: false });
    on(window, 'keydown', (e: KeyboardEvent) => {
      if (typing()) { if (e.code === 'Escape' || e.code === 'Enter') (document.activeElement as HTMLElement).blur(); return; }
      if (e.code === 'Escape') { if (this.ui.open) this.ui.back(); else if (this.hand) this.drop(); else this.menu(); e.preventDefault(); return; } if (this.ui.open) return;
      if (e.ctrlKey || e.metaKey) { if (e.code === 'KeyZ') { if (e.shiftKey) this.redo(); else this.undo(); e.preventDefault(); } else if (e.code === 'KeyY') { this.redo(); e.preventDefault(); } else if (e.code === 'KeyS') { this.drop(); this.ui.save(); e.preventDefault(); } return; }
      this.keys.add(e.code); const g = /^Digit([1-6])$/.exec(e.code); if (g) this.setGroup(+g[1] - 1);
      if (e.repeat) return;
      switch (e.code) { case 'KeyR': this.turn(e.shiftKey ? -STEP : STEP); break; case 'KeyT': this.turn(e.shiftKey ? -1 : 1); break; case 'KeyC': this.copy(); break; case 'KeyX': case 'Delete': case 'Backspace': this.remove(this.over); e.preventDefault(); break; case 'KeyQ': this.want.yaw += Math.PI / 4; break; case 'KeyE': this.want.yaw -= Math.PI / 4; break; case 'Enter': if (document.activeElement?.tagName !== 'BUTTON') this.ride(); break; case 'Comma': this.browse(-1); break; case 'Period': this.browse(1); break; case 'KeyF': this.want.x = this.want.z = 0; break; }
    }, { capture: true });      // before the menus hear it: the Enter that shuts a page is not also for the floor
    on(window, 'keyup', (e: KeyboardEvent) => { this.keys.delete(e.code); }); on(window, 'blur', () => { this.keys.clear(); this.drag = null; });
  }
  /** The main button: put down what is in hand, or pick up what is under it. */
  private act(): void { this.aim(); if (this.hand) this.put(); else if (this.over) this.lift(this.over); }
  private pan(x: number, z: number): void { const c = Math.cos(this.cam.yaw), s = Math.sin(this.cam.yaw), [hx, hz] = siteById(this.park.site).half; this.want.x = clamp(this.want.x + x * c + z * s, -hx, hx); this.want.z = clamp(this.want.z - x * s + z * c, -hz, hz); }
  private usePad(on: boolean): void { this.pad = on; this.ring.visible = on; this.ui.pad(on); this.stale = true; }
  private pads(dt: number): void {
    const p = [...(navigator.getGamepads?.() ?? [])].find((q) => q?.connected && q.mapping === 'standard'); if (!p) { this.padWas.clear(); return; } const down = new Set<number>(); p.buttons.forEach((b, i) => { if (b.pressed) down.add(i); }); const hit = (i: number) => down.has(i) && !this.padWas.has(i), dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v), [lx, ly, rx, ry] = [0, 1, 2, 3].map((i) => dead(p.axes[i] ?? 0));
    if (!this.pad && (down.size || lx || ly || rx || ry)) this.usePad(true);
    if (!this.ui.open && !this.wasOpen) {      // the press that shut a page is not for the floor
      const v = this.cam.dist * 0.75 * dt; if (lx || ly) this.pan(lx * v, ly * v); if (rx) this.want.yaw -= rx * 2.4 * dt; if (ry) { if (down.has(11)) this.want.dist = clamp(this.want.dist * Math.exp(ry * 1.6 * dt), ...DIST); else this.want.pitch = clamp(this.want.pitch + ry * 1.4 * dt, ...PITCH); }
      if (hit(0)) this.act(); if (hit(1)) this.drop(); if (hit(2)) this.remove(this.over); if (hit(3)) this.copy(); if (hit(4)) this.browse(-1); if (hit(5)) this.browse(1); if (hit(6)) this.turn(-STEP); if (hit(7)) this.turn(STEP); if (hit(12)) this.want.dist = clamp(this.want.dist * 0.8, ...DIST); if (hit(13)) this.want.dist = clamp(this.want.dist * 1.25, ...DIST); if (hit(14)) this.setGroup(this.group - 1); if (hit(15)) this.setGroup(this.group + 1); if (hit(8)) this.undo();
    }
    this.padWas = down; this.wasOpen = this.ui.open;
  }

  // ---- every frame -----------------------------------------------------------------------------------------------------------------------------
  update(dt: number): void {
    this.pads(dt); const k = this.keys, v = this.cam.dist * 0.8 * dt; if (k.size && !this.ui.open) { const x = +(k.has('KeyD') || k.has('ArrowRight')) - +(k.has('KeyA') || k.has('ArrowLeft')), z = +(k.has('KeyS') || k.has('ArrowDown')) - +(k.has('KeyW') || k.has('ArrowUp')); if (x || z) this.pan(x * v, z * v); }
    const a = 1 - Math.exp(-dt * 11), c = this.cam, w = this.want; let moved = 0; for (const q of ['x', 'z', 'yaw', 'pitch', 'dist'] as const) { const d = (w[q] - c[q]) * a; c[q] += d; moved += Math.abs(d); } if (moved > 1e-3) this.stale = true;
    this.placeCamera(); if (this.stale) { this.aim(); this.stale = false; } if (this.unlit) { this.unlit = false; this.host.relight(); } if (this.saveAt && performance.now() > this.saveAt) { this.saveAt = 0; if (!this.hand?.from) setDraft(this.park); }
  }
  /** The shelf covers the bottom of the screen, so the middle of the view is a little above the middle of the picture. */
  private placeCamera(shelf = true): void { const c = this.cam, cam = this.host.camera; this.focus.set(c.x, 0, c.z); cam.position.set(c.x + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, Math.sin(c.pitch) * c.dist, c.z + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist); cam.up.set(0, 1, 0); cam.lookAt(c.x, 0.4, c.z); cam.fov = 48; const { width, height } = this.host.canvas; cam.setViewOffset(width, height, 0, shelf ? height * 0.1 : 0, width, height); cam.updateMatrixWorld(); this.ring.position.set(c.x, 0.03, c.z); }
  /** What the pointer, or the middle of the screen, is on; and where the thing in hand would go. */
  private aim(): void {
    this.things.updateMatrixWorld(true); this.ray.far = 400; if (this.pad) this.ray.set(new THREE.Vector3(this.cam.x, 40, this.cam.z), new THREE.Vector3(0, -1, 0)); else this.ray.setFromCamera(this.pointer, this.host.camera); const h = this.hand;
    if (h) {
      const list = this.things.children.filter((o) => o !== h.node && !pieceById((o.userData.placed as Placed).id)?.kind), hit = this.ray.intersectObjects(list, true).find((q) => q.face && !/leaves/.test(((q.object as THREE.Mesh).material as THREE.Material)?.name ?? '')), flat = hit && hit.face!.normal.clone().transformDirection(hit.object.matrixWorld).y > 0.94; const at = new THREE.Vector3();
      if (hit && flat) at.copy(hit.point); else if (!this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), at)) return;
      const [mx, mz] = this.middle({ ...h.q, x: 0, z: 0 }, h.p); h.q.x = Math.round((at.x - mx) / GRID) * GRID; h.q.z = Math.round((at.z - mz) / GRID) * GRID; const [cx, cz] = this.middle(h.q, h.p); h.q.y = this.under(cx, cz, h.node); this.stand(h.node, h.q); this.frame.show(h.q, h.p, fits(h.q, h.p, this.park.site) && h.q.y <= siteById(this.park.site).tall ? GOOD : BAD); this.ui.hint(h.from ? 'move' : 'place'); return;
    }
    const hit = this.pad ? null : this.ray.intersectObjects(this.things.children, true)[0]; let q: Placed | null = null; for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) if (o.userData.placed) { q = o.userData.placed as Placed; break; }
    // Thin things, and Tony: near enough on the floor will do.
    if (!q) { const at = new THREE.Vector3(); if (this.pad) at.copy(this.focus); else if (!this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), at)) return; let best = 1.1; for (const t of this.park.pieces) { const p = pieceById(t.id)!, a = yawOf(t.turn), dx = at.x - t.x, dz = at.z - t.z, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a), ex = Math.max(p.foot[0] - lx, 0, lx - p.foot[1]), ez = Math.max(p.foot[2] - lz, 0, lz - p.foot[3]), d = Math.hypot(ex, ez) + (this.pad ? 0 : 0.2); if (d < best) { best = d; q = t; } } }
    this.over = q; if (q) this.frame.show(q, pieceById(q.id)!, PICK); else this.frame.hide(); this.ui.hint(q ? 'over' : 'none', q ? pieceById(q.id)!.name : '');
  }
  /** A picture for the list: the whole floor, from one corner, with nothing of the planner's in it. */
  private picture(): string {
    this.drop(); const was = { ...this.cam }, hid = [this.grid, this.ring, this.frame.root].map((o) => { const v = o.visible; o.visible = false; return () => { o.visible = v; }; }); Object.assign(this.cam, { x: 0, z: 0, yaw: 0.62, pitch: 0.62, dist: siteById(this.park.site).half[0] * 1.62 }); this.placeCamera(false); let s = ''; try { s = this.host.snapshot(480, 270); } finally { Object.assign(this.cam, was); this.placeCamera(); for (const b of hid) b(); } return s;
  }
  dispose(): void { this.host.camera.clearViewOffset(); if (this.saveAt) setDraft(this.park); for (const f of this.off) f(); this.ui.dispose(); this.frame.dispose(); this.things.removeFromParent(); for (const m of [this.grid, this.ring]) { m.removeFromParent(); m.geometry.dispose(); ((m.material as THREE.MeshBasicMaterial).map)?.dispose(); (m.material as THREE.Material).dispose(); } }
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Metre squares, and a heavier line every five. */
function grid(hx: number, hz: number): THREE.Mesh {
  const S = 640, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; for (let i = 0; i <= 5; i++) { const p = (i * S) / 5; g.fillStyle = i % 5 ? 'rgba(255,255,255,.20)' : 'rgba(255,255,255,.55)'; const w = i % 5 ? 2 : 5; g.fillRect(p - w / 2, 0, w, S); g.fillRect(0, p - w / 2, S, w); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set((2 * hx) / 5, (2 * hz) / 5); t.offset.set(((-hx / 5) % 1 + 1) % 1, ((-hz / 5) % 1 + 1) % 1); t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * hx, 2 * hz), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.014; m.renderOrder = 2; m.name = 'plannerGrid'; return m;
}
function ring(): THREE.Mesh { const m = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 32), new THREE.MeshBasicMaterial({ color: PICK, toneMapped: false, transparent: true, depthWrite: false, depthTest: false })); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 6; m.name = 'plannerRing'; return m; }
export const startPiece = () => piece('start');
