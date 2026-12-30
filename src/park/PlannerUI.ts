/**
 * THE PAPER ROUND THE EDGE of the floor planner: the shelf of pieces along the bottom, what the keys do right now, and the pages behind Esc
 * (open, new, share). In the front end's hand; it knows nothing about the floor beyond what Planner tells it.
 */
import { bindRows, esc, frame } from '../ui/FrontEnd';
import { GROUPS, PIECES, type Piece } from './Pieces';
import { siteById, SITES } from './Sites';
import { clean, copyPark, decode, emptyPark, encode, forget, keep, kept, NAME_MOST, samples, type Park } from './Park';

export interface UIHooks {
  take(p: Piece): void; group(i: number): void; undo(): void; redo(): void; ride(): void; leave(): void; open(p: Park): void; rename(n: string): void;
  /** A picture of the floor as it stands. */
  picture(): string; park(): Park; saved(): void;
}
type Hint = 'none' | 'over' | 'place' | 'move';
const K = (k: string, t: string) => `<span><kbd>${k}</kbd>${t}</span>`;
const HINTS: Record<'mouse' | 'pad', Record<Hint, string>> = {
  mouse: {
    none: K('Click', 'a piece below') + K('Right-drag', 'look round') + K('W A S D', 'move') + K('Wheel', 'zoom'),
    over: K('Click', 'pick up') + K('R', 'turn') + K('C', 'another like it') + K('X', 'remove'),
    place: K('Click', 'put down') + K('R', 'turn') + K('T', 'turn a little') + K('Right-click', 'done'),
    move: K('Click', 'put down') + K('R', 'turn') + K('X', 'remove') + K('Right-click', 'put it back'),
  },
  pad: {
    none: K('LB RB', 'pick a piece') + K('◄ ►', 'shelf') + K('Right stick', 'look') + K('▲ ▼', 'zoom'),
    over: K('A', 'pick up') + K('LT RT', 'turn') + K('Y', 'another like it') + K('X', 'remove'),
    place: K('A', 'put down') + K('LT RT', 'turn') + K('LB RB', 'next piece') + K('B', 'done'),
    move: K('A', 'put down') + K('LT RT', 'turn') + K('X', 'remove') + K('B', 'put it back'),
  },
};
const STYLE = `<style>
  .pl { position:absolute; inset:0; pointer-events:none; color:#fff; font-family:'Kanit',sans-serif; --u:clamp(9px,1.48vh,22px); font-size:calc(var(--u)*1.4); }
  .pl button, .pl input { font-family:inherit; pointer-events:auto; } .pl [hidden] { display:none !important; }
  .pl-sky { position:absolute; left:0; right:0; top:0; height:calc(var(--u)*13); background:linear-gradient(180deg, rgba(8,13,22,.82), rgba(8,13,22,.5) 45%, rgba(8,13,22,0)); }
  .pl-top { position:absolute; left:calc(var(--u)*2.4); top:calc(var(--u)*1.8); text-shadow:0 1px 6px rgba(0,0,0,.75); } .pl-top small { display:block; font-weight:700; letter-spacing:.16em; text-transform:uppercase; color:#3BE38B; font-size:calc(var(--u)*1.2); }
  .pl-name { all:unset; pointer-events:auto; cursor:text; display:block; font:italic 900 calc(var(--u)*3.2)/1.15 'Kanit',sans-serif; text-transform:uppercase; border-bottom:2px solid transparent; min-width:8ch; max-width:44vw; text-shadow:0 2px 8px rgba(0,0,0,.7); } .pl-name:hover { border-color:rgba(255,255,255,.4); } .pl-name:focus { border-color:#FFC01E; }
  .pl-count { font-size:calc(var(--u)*1.35); color:rgba(255,255,255,.9); font-variant-numeric:tabular-nums; }
  .pl-do { position:absolute; right:calc(var(--u)*2.4); top:calc(var(--u)*2); display:flex; gap:calc(var(--u)*.7); }
  .pl-btn { border:0; background:rgba(10,15,24,.88); color:#fff; font:italic 800 calc(var(--u)*1.6)/1 'Kanit',sans-serif; text-transform:uppercase; padding:calc(var(--u)*.85) calc(var(--u)*1.5); transform:skewX(-10deg); border-right:calc(var(--u)*.32) solid rgba(255,255,255,.35); cursor:pointer; transition:background .12s, border-color .12s; } .pl-btn > * { display:inline-block; transform:skewX(10deg); } .pl-btn:hover { background:rgba(40,52,70,.95); } .pl-btn:disabled { color:rgba(255,255,255,.4); cursor:default; background:rgba(10,15,24,.7); }
  .pl-btn.go { background:#0E8F57; border-color:#FFC01E; } .pl-btn.go:hover { background:#12A968; }
  .pl-btn kbd, .pl-hint kbd, .pl-tab kbd { font:700 calc(var(--u)*1.05)/1 'Kanit',sans-serif; font-style:normal; color:#10151d; background:#fff; border-radius:calc(var(--u)*.25); padding:calc(var(--u)*.24) calc(var(--u)*.5); margin-left:calc(var(--u)*.6); }
  .pl-shelf { position:absolute; left:0; right:0; bottom:0; padding:calc(var(--u)*.9) calc(var(--u)*2.4) calc(var(--u)*1.2); background:linear-gradient(180deg, rgba(8,13,22,.0), rgba(8,13,22,.86) 22%, rgba(8,13,22,.95)); }
  .pl-hint { display:flex; justify-content:center; gap:calc(var(--u)*2); min-height:calc(var(--u)*2.4); align-items:center; font-size:calc(var(--u)*1.4); text-shadow:0 1px 4px rgba(0,0,0,.9); } .pl-hint kbd { margin:0 calc(var(--u)*.5) 0 0; } .pl-hint b { color:#FFC01E; font-weight:700; }
  .pl-tabs { display:flex; gap:calc(var(--u)*.5); margin:calc(var(--u)*.5) 0 calc(var(--u)*.7); } .pl-tab { border:0; background:rgba(255,255,255,.1); color:rgba(255,255,255,.88); font:italic 800 calc(var(--u)*1.45)/1 'Kanit',sans-serif; text-transform:uppercase; padding:calc(var(--u)*.6) calc(var(--u)*1.3); transform:skewX(-10deg); cursor:pointer; } .pl-tab > * { display:inline-block; transform:skewX(10deg); } .pl-tab kbd { margin:0 calc(var(--u)*.6) 0 0; background:rgba(255,255,255,.75); } .pl-tab:hover { background:rgba(255,255,255,.22); } .pl-tab.on { background:#0E8F57; color:#fff; box-shadow:inset calc(var(--u)*-.32) 0 0 #FFC01E; } .pl-tab.on kbd { background:#fff; }
  .pl-row { display:flex; gap:calc(var(--u)*.8); overflow-x:auto; padding-bottom:calc(var(--u)*.5); scrollbar-width:thin; scrollbar-color:#3BE38B transparent; }
  .pl-card { flex:0 0 auto; width:calc(var(--u)*11.4); border:0; padding:0; background:rgba(20,28,42,.96); color:rgba(255,255,255,.92); text-align:left; cursor:pointer; outline:calc(var(--u)*.2) solid transparent; transition:outline-color .1s, transform .1s; } .pl-card img { display:block; width:100%; aspect-ratio:4/3; object-fit:cover; background:#1a2333; } .pl-card span { display:block; padding:calc(var(--u)*.45) calc(var(--u)*.7) calc(var(--u)*.55); font-weight:600; font-size:calc(var(--u)*1.26); line-height:1.15; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .pl-card:hover { outline-color:rgba(255,255,255,.6); transform:translateY(calc(var(--u)*-.25)); } .pl-card.on { outline-color:#FFC01E; background:#0E8F57; }
  .pl-say { position:absolute; left:50%; bottom:calc(var(--u)*24); transform:translateX(-50%); background:rgba(8,13,22,.92); border-left:calc(var(--u)*.4) solid #FFC01E; padding:calc(var(--u)*.8) calc(var(--u)*1.6); font-weight:600; font-size:calc(var(--u)*1.6); opacity:0; transition:opacity .15s; } .pl-say.on { opacity:1; }
  .pl.paged > .pl-top, .pl.paged > .pl-do, .pl.paged > .pl-shelf { visibility:hidden; } .pl.paged > .pl-top *, .pl.paged > .pl-do *, .pl.paged > .pl-shelf * { pointer-events:none; }
  .pl-panel .fe-list { max-height:none; } .pl-shot { width:100%; aspect-ratio:16/9; background:#0c121c center/cover no-repeat; border:calc(var(--u)*.22) solid rgba(255,255,255,.85); box-shadow:0 calc(var(--u)*1.2) calc(var(--u)*3) rgba(0,0,0,.55); }
  .pl-code { width:100%; box-sizing:border-box; height:calc(var(--u)*13); resize:none; background:rgba(8,13,22,.92); color:#dff7ea; border:0; border-left:calc(var(--u)*.4) solid #3BE38B; padding:calc(var(--u)*1); font:500 calc(var(--u)*1.3)/1.45 ui-monospace,Consolas,monospace; word-break:break-all; pointer-events:auto; } .pl-code:focus { outline:2px solid #FFC01E; }
  .pl-side { display:flex; flex-direction:column; gap:calc(var(--u)*1.1); } .pl-side p { margin:0; } .pl-kill { align-self:flex-start; }
  .pl-btn, .pl-tab, .pl-hint span, .pl-hint b { white-space:nowrap; } .pl-tabs { overflow-x:auto; scrollbar-width:none; }
  /* A window taller than it is wide: the buttons go under the name, and a page's right-hand side goes under its list. */
  @media (max-aspect-ratio: 11/10) { .pl-do { top:calc(var(--u)*10.4); right:auto; left:calc(var(--u)*2.8); } .pl-sky { height:calc(var(--u)*18); } .pl-name { max-width:88vw; } .pl-hint { flex-wrap:wrap; gap:calc(var(--u)*.5) calc(var(--u)*1.4); }
    .pl-panel .fe-card { display:flex; left:calc(var(--u)*9.4); right:calc(var(--u)*3); width:auto; top:auto; bottom:calc(var(--u)*7); } .pl-panel .fe-keys i { display:none; } .pl-code { height:calc(var(--u)*7.4); } .pl-side { gap:calc(var(--u)*.7); } }
</style>`;
const btn = (id: string, label: string, key = '', cls = '') => `<button class="pl-btn ${cls}" data-do="${id}"><span>${label}</span>${key ? `<kbd>${key}</kbd>` : ''}</button>`;

export class PlannerUI {
  private root = document.createElement('div');
  private hintNow = '';
  private hintKey: [Hint, string] = ['none', ''];
  private onPad = false;
  private sayTimer = 0;
  private dirty = false;
  open = false;

  constructor(container: HTMLElement, private hooks: UIHooks) {
    const r = this.root, p = hooks.park(); r.className = 'pl'; r.id = 'planner'; r.style.pointerEvents = 'none';      // the overlay gives everything in it the mouse: the floor needs it
    r.innerHTML = `${STYLE}<div class="pl-sky"></div><div class="pl-top"><small>Floor planner. ${esc(siteById(p.site).name)}</small><input class="pl-name" id="pl-name" maxlength="${NAME_MOST}" spellcheck="false" aria-label="Name of this floor" value="${esc(p.name)}"><div class="pl-count" id="pl-count"></div></div>
      <div class="pl-do">${btn('undo', 'Undo', 'Ctrl Z')}${btn('redo', 'Redo')}${btn('menu', 'Menu', 'Esc')}${btn('ride', 'Ride it', 'Enter', 'go')}</div>
      <div class="pl-say" id="pl-say" role="status"></div>
      <div class="pl-shelf"><div class="pl-hint" id="pl-hint"></div><div class="pl-tabs">${GROUPS.map((g, i) => `<button class="pl-tab" data-g="${i}"><kbd>${i + 1}</kbd><span>${g}</span></button>`).join('')}</div><div class="pl-row" id="pl-row"></div></div>
      <div id="pl-pages"></div>`;
    container.appendChild(r); this.hint('none');
    r.querySelectorAll<HTMLElement>('.pl-do [data-do]').forEach((b) => b.addEventListener('click', () => { b.blur(); const d = b.dataset.do!; if (d === 'undo') hooks.undo(); else if (d === 'redo') hooks.redo(); else if (d === 'ride') hooks.ride(); else this.menu(); }));
    r.querySelectorAll<HTMLElement>('.pl-tab').forEach((b) => b.addEventListener('click', () => { b.blur(); hooks.group(+b.dataset.g!); }));
    r.querySelector<HTMLElement>('#pl-row')!.addEventListener('wheel', (e) => { (e.currentTarget as HTMLElement).scrollLeft += e.deltaY + e.deltaX; }, { passive: true });
    const name = r.querySelector<HTMLInputElement>('#pl-name')!; const wide = () => { name.style.width = `${Math.max(8, name.value.length + 1)}ch`; }; wide(); name.addEventListener('input', wide); name.addEventListener('change', () => { name.value = clean(name.value); wide(); hooks.rename(name.value); });
  }
  dispose(): void { window.clearTimeout(this.sayTimer); this.root.remove(); }

  showGroup(i: number, held: Piece | null): void {
    this.root.querySelectorAll<HTMLElement>('.pl-tab').forEach((b) => b.classList.toggle('on', +b.dataset.g! === i)); const row = this.root.querySelector<HTMLElement>('#pl-row')!;
    if (row.dataset.g !== String(i)) { this.about = null; row.dataset.g = String(i); row.innerHTML = PIECES.filter((p) => p.group === GROUPS[i]).map((p) => `<button class="pl-card" data-key="${p.key}" ><img src="./ui/pieces/${p.key}.jpg" alt="" draggable="false"><span>${esc(p.name)}</span></button>`).join(''); row.scrollLeft = 0; row.querySelectorAll<HTMLElement>('.pl-card').forEach((b) => { const p = PIECES.find((q) => q.key === b.dataset.key)!; b.addEventListener('click', () => { b.blur(); this.hooks.take(p); }); b.addEventListener('mouseenter', () => { this.about = p; this.write(); }); b.addEventListener('mouseleave', () => { this.about = null; this.write(); }); }); }
    row.querySelectorAll<HTMLElement>('.pl-card').forEach((b) => { const on = b.dataset.key === held?.key; if (on && !b.classList.contains('on')) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); b.classList.toggle('on', on); });
  }
  hint(h: Hint, name = ''): void { this.hintKey = [h, name]; this.write(); }
  /** The card the mouse is on, which says what it is for. */
  private about: Piece | null = null;
  private write(): void { const [h, name] = this.hintKey, a = this.about, s = a ? `<b>${esc(a.name)}</b><span>${esc(a.note)}</span>` : `${name ? `<b>${esc(name)}</b>` : ''}${HINTS[this.onPad ? 'pad' : 'mouse'][h]}`; if (s !== this.hintNow) { this.hintNow = s; this.root.querySelector('#pl-hint')!.innerHTML = s; } }
  pad(on: boolean): void { this.onPad = on; this.hint(...this.hintKey); }
  say(text: string): void { const e = this.root.querySelector<HTMLElement>('#pl-say')!; e.textContent = text; e.classList.add('on'); window.clearTimeout(this.sayTimer); this.sayTimer = window.setTimeout(() => e.classList.remove('on'), 2200); }
  count(n: number, most: number, undo: boolean, redo: boolean, dirty: boolean): void {
    this.dirty = dirty; const saved = kept().some((k) => k.uid === this.hooks.park().uid); this.root.querySelector('#pl-count')!.textContent = `${n} of ${most} pieces. ${dirty ? 'Not saved' : saved ? 'Saved' : 'Not saved yet'}`; const b = (d: string) => this.root.querySelector<HTMLButtonElement>(`.pl-do [data-do="${d}"]`)!; b('undo').disabled = !undo; b('redo').disabled = !redo;
  }

  // ---- pages ----------------------------------------------------------------------------------------------------------------------------
  private page(html: string, back: () => void): HTMLElement { const e = this.root.querySelector<HTMLElement>('#pl-pages')!; e.innerHTML = `<div class="pl-panel">${html}</div>`; this.open = true; this.root.classList.add('paged'); e.querySelector('#back-btn')?.addEventListener('click', back); return e; }
  /** The page the arrows and the controller should work on, if one is open. */
  get screen(): HTMLElement | null { return this.open ? this.root.querySelector<HTMLElement>('#pl-pages') : null; }
  close(): void { this.root.querySelector('#pl-pages')!.innerHTML = ''; this.open = false; this.root.classList.remove('paged'); }
  back(): void { this.root.querySelector<HTMLElement>('#pl-pages #back-btn')?.click(); }

  save(): void { const p = this.hooks.park(), pic = this.hooks.picture(); if (keep(p, pic)) { this.hooks.saved(); this.say(`Saved. ${p.name} is in Free skate now`); } else this.say('No room left to save. Remove a floor first'); }
  menu(): void {
    const p = this.hooks.park(), rows: [string, string, string][] = [['back', 'Back to the floor', 'Carry on where you were.'], ['ride', 'Ride it', 'Two minutes on it, with goals. Pause to come back here.'], ['save', 'Save', this.dirty ? 'Keeps this floor, and puts it in Free skate.' : 'Nothing here has changed since it was opened or saved.'], ['load', 'Open a floor', 'Yours, and three to pull apart.'], ['new', 'New floor', 'Empty, on a site of your choosing. This one is saved first.'], ['share', 'Share', 'A line of text that is the whole floor. Send it, or paste one in.'], ['leave', 'Leave', 'To the main menu. What is on the floor will still be here.']];
    const e = this.page(frame(`<div class="fe-main"><h1><small>Floor planner</small>${esc(p.name)}</h1><div class="fe-list">${rows.map(([k, l, n], i) => `<button class="fe-row" data-k="${k}" data-note="${esc(n)}" ${i ? '' : 'data-primary'}>${l}</button>`).join('')}</div><div class="fe-note" aria-live="polite"></div></div>`), () => this.close());
    bindRows(e, (r) => { e.querySelector('.fe-note')!.textContent = r.dataset.note ?? ''; });
    e.querySelectorAll<HTMLElement>('.fe-row').forEach((b) => b.addEventListener('click', () => ({ back: () => this.close(), ride: () => { this.close(); this.hooks.ride(); }, save: () => { this.close(); this.save(); }, load: () => this.load(), new: () => this.fresh(), share: () => this.share(), leave: () => this.hooks.leave() } as Record<string, () => void>)[b.dataset.k!]?.()));
  }
  private load(): void {
    const mine = kept(), rows = [...mine.map((k) => ({ uid: k.uid, park: decode(k.code), pic: k.thumb, mine: true })), ...samples().map((s) => ({ uid: s.uid, park: s as Park | null, pic: `./ui/levels/${s.uid}.jpg`, mine: false }))].filter((r) => r.park);
    const side = (r: (typeof rows)[number]) => `<div class="pl-side"><div class="pl-shot" style="background-image:url('${r.pic}')"></div><p class="fe-about">${esc(siteById(r.park!.site).name)}, ${r.park!.pieces.length} pieces.${r.mine ? '' : ' Opens as a copy of your own.'}</p>${r.mine ? btn('kill', 'Remove this floor', '', 'pl-kill') : ''}</div>`;
    const e = this.page(frame(`<div class="fe-main"><h1><small>Floor planner</small>Open a floor</h1><div class="fe-list">${rows.map((r, i) => `${i === 0 && r.mine ? '<div class="fe-chapter">Yours</div>' : ''}${!r.mine && (i === 0 || rows[i - 1].mine) ? '<div class="fe-chapter">To pull apart</div>' : ''}<button class="fe-row small" data-id="${esc(r.uid)}" ${i ? '' : 'data-primary'}>${esc(r.park!.name)}</button>`).join('')}</div></div><div class="fe-card" id="pl-side"></div>`), () => this.menu());
    bindRows(e, (b) => { const r = rows.find((q) => q.uid === b.dataset.id)!, s = e.querySelector<HTMLElement>('#pl-side')!; s.innerHTML = side(r); let sure = false; const k = s.querySelector<HTMLElement>('[data-do="kill"]'); k?.addEventListener('click', () => { if (!sure) { sure = true; k.innerHTML = '<span>Sure? It cannot be undone</span>'; return; } forget(r.uid); this.load(); }); });
    e.querySelectorAll<HTMLElement>('.fe-row').forEach((b) => b.addEventListener('click', () => { const r = rows.find((q) => q.uid === b.dataset.id)!; this.hooks.open(r.mine ? { ...r.park!, uid: r.uid } : copyPark(r.park!, true)); }));
  }
  private fresh(): void {
    const e = this.page(frame(`<div class="fe-main"><h1><small>Floor planner</small>New floor</h1><div class="fe-list">${SITES.map((s, i) => `<button class="fe-row" data-id="${s.id}" ${i ? '' : 'data-primary'}>${esc(s.name)}</button>`).join('')}</div></div><div class="fe-card" id="pl-side"></div>`), () => this.menu());
    bindRows(e, (b) => { const s = siteById(b.dataset.id!); e.querySelector('#pl-side')!.innerHTML = `<div class="pl-side"><div class="pl-shot" style="background-image:url('./ui/levels/park_${s.id}.jpg')"></div><p class="fe-about">${esc(s.about)}</p></div>`; });
    e.querySelectorAll<HTMLElement>('.fe-row').forEach((b) => b.addEventListener('click', () => this.hooks.open(emptyPark(siteById(b.dataset.id!).id))));
  }
  private share(): void {
    const code = encode(this.hooks.park()), e = this.page(frame(`<div class="fe-main"><h1><small>Floor planner</small>Share</h1><div class="fe-list"><button class="fe-row" data-k="copy" data-primary>Copy this floor<em>${code.length} characters, and it is all in there</em></button><button class="fe-row" data-k="paste">Open one you were sent<em>Paste its text in the lower box first</em></button></div><div class="fe-note" aria-live="polite"></div></div><div class="fe-card"><div class="pl-side"><p class="fe-about">This floor</p><textarea class="pl-code" id="pl-out" readonly>${code}</textarea><p class="fe-about">One you were sent</p><textarea class="pl-code" id="pl-in" placeholder="TSP1." spellcheck="false"></textarea></div></div>`), () => this.menu());
    bindRows(e, () => undefined); const note = (t: string) => { e.querySelector('.fe-note')!.textContent = t; }, out = e.querySelector<HTMLTextAreaElement>('#pl-out')!, into = e.querySelector<HTMLTextAreaElement>('#pl-in')!; out.addEventListener('focus', () => out.select());
    e.querySelector('[data-k="copy"]')!.addEventListener('click', () => { const old = () => { out.focus(); out.select(); const ok = document.execCommand('copy'); out.blur(); return ok; }; (navigator.clipboard?.writeText(code) ?? Promise.reject()).then(() => true, old).then((ok) => note(ok ? 'Copied. Paste it anywhere.' : 'Select the text and copy it by hand.')); });
    e.querySelector('[data-k="paste"]')!.addEventListener('click', () => { const p = decode(into.value); if (p) this.hooks.open(p); else { note(into.value.trim() ? 'That is not a whole floor. Check that all of it was copied.' : 'Paste the text into the lower box first.'); into.focus(); } });
  }
}
