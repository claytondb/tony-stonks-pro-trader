/**
 * FRONT END — title, main menu, level select, story and credits, in one style: a dark slanted panel down the left with a
 * list in heavy italics, the picture on the right, what the keys do along the bottom. Everything is a real <button>, so
 * MenuNav's keyboard and pad focus works on it, and the focused row is the highlighted one.
 *
 * Pure builders, like SessionScreens: markup out, GameStateManager owns the clicks (`data-action`, `data-id`).
 */
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

const CSS = `<style>
  .fe { position:absolute; inset:0; overflow:hidden; pointer-events:auto; color:#fff; font-family:'Kanit',sans-serif; --u:clamp(9px,1.48vh,22px); font-size:calc(var(--u)*1.5); }
  .fe-shade { position:absolute; inset:0; background:linear-gradient(100deg, rgba(8,13,22,.95) 0 34%, rgba(8,13,22,.72) 46%, rgba(8,13,22,.12) 72%); }
  .fe-spine { position:absolute; left:0; top:0; bottom:0; width:calc(var(--u)*5); background:#0E8F57; transform:skewX(-6deg) translateX(-38%); }
  .fe-spine::after { content:''; position:absolute; right:calc(var(--u)*-.9); top:0; bottom:0; width:calc(var(--u)*.45); background:#FFC01E; }
  .fe-main { position:absolute; left:calc(var(--u)*9.4); top:calc(var(--u)*5); bottom:calc(var(--u)*6); width:min(46vw, calc(var(--u)*46)); display:flex; flex-direction:column; }
  .fe h1 { margin:0 0 calc(var(--u)*2.2); font-size:calc(var(--u)*4.6); line-height:1; font-weight:900; font-style:italic; text-transform:uppercase; letter-spacing:.005em; }
  .fe h1 small { display:block; font-size:calc(var(--u)*1.45); font-weight:700; font-style:normal; letter-spacing:.18em; color:#3BE38B; margin-bottom:calc(var(--u)*.6); }
  .fe-list { display:flex; flex-direction:column; align-items:flex-start; gap:calc(var(--u)*.35); overflow-y:auto; margin-left:calc(var(--u)*-1.4); padding:calc(var(--u)*.4) calc(var(--u)*1.4); scrollbar-width:thin; scrollbar-color:#3BE38B transparent; }
  .fe-row { position:relative; border:0; background:none; color:rgba(255,255,255,.8); font:italic 800 calc(var(--u)*2.75)/1.12 'Kanit',sans-serif; text-transform:uppercase; text-align:left; padding:calc(var(--u)*.38) calc(var(--u)*2.6) calc(var(--u)*.38) calc(var(--u)*1.2); cursor:pointer; transition:color .1s, transform .1s ease-out; }
  .fe-row::before { content:''; position:absolute; inset:0; background:#0E8F57; border-right:calc(var(--u)*.5) solid #FFC01E; transform:skewX(-12deg) scaleX(0); transform-origin:0 50%; transition:transform .12s ease-out; z-index:-1; }
  .fe-list { isolation:isolate; }
  .fe-row.on, .fe-row.nav-focus { color:#fff; transform:translateX(calc(var(--u)*.8)); outline:none !important; }
  .fe-row.on::before, .fe-row.nav-focus::before { transform:skewX(-12deg) scaleX(1); }
  .fe-row.small { font-size:calc(var(--u)*2); } .fe-row[disabled] { color:rgba(255,255,255,.34); cursor:default; }
  .fe-row em { font:500 calc(var(--u)*1.3)/1.2 'Kanit',sans-serif; text-transform:none; display:block; color:rgba(255,255,255,.66); } .fe-row.on em, .fe-row.nav-focus em { color:rgba(255,255,255,.92); }
  .fe-note { margin-top:auto; padding-top:calc(var(--u)*1.5); min-height:calc(var(--u)*2.2); color:rgba(255,255,255,.78); font-size:calc(var(--u)*1.6); }
  .fe-keys { position:absolute; left:calc(var(--u)*9.4); right:calc(var(--u)*3); bottom:calc(var(--u)*2); display:flex; gap:calc(var(--u)*2.4); align-items:center; color:rgba(255,255,255,.8); font-size:calc(var(--u)*1.4); }
  .fe-keys kbd { font:700 calc(var(--u)*1.2)/1 'Kanit',sans-serif; color:#10151d; background:#fff; border-radius:calc(var(--u)*.3); padding:calc(var(--u)*.32) calc(var(--u)*.65); margin-right:calc(var(--u)*.6); }
  .fe-keys button { all:unset; cursor:pointer; }  .fe-keys i { margin-left:auto; font-style:normal; opacity:.75; text-shadow:0 1px 4px rgba(0,0,0,.9); }
  .fe-hero { position:absolute; right:5vw; bottom:9vh; height:80vh; max-width:52vw; object-fit:contain; filter:drop-shadow(0 calc(var(--u)*1.2) calc(var(--u)*2) rgba(0,0,0,.5)); animation:feBob 5.5s ease-in-out infinite; }
  @keyframes feBob { 50% { transform:translateY(-1.4vh) rotate(.8deg); } }
  .fe-logo { width:min(34vw, calc(var(--u)*30)); margin:0 0 calc(var(--u)*3) calc(var(--u)*-1); filter:drop-shadow(0 calc(var(--u)*.4) calc(var(--u)*.8) rgba(0,0,0,.6)); }
  .fe-card { position:absolute; right:4vw; top:calc(var(--u)*5); bottom:calc(var(--u)*6); width:min(44vw, calc(var(--u)*62)); display:flex; flex-direction:column; justify-content:center; gap:calc(var(--u)*1.6); }
  .fe-shot { position:relative; aspect-ratio:16/9; background:#0c121c center/cover no-repeat; border:calc(var(--u)*.22) solid rgba(255,255,255,.85); box-shadow:0 calc(var(--u)*1.2) calc(var(--u)*3) rgba(0,0,0,.55); transform:rotate(.7deg); }
  .fe-shot b { position:absolute; left:calc(var(--u)*-1); bottom:calc(var(--u)*-1); padding:calc(var(--u)*.3) calc(var(--u)*1.4); background:#FFC01E; color:#14161c; font:italic 900 calc(var(--u)*2.3)/1.2 'Kanit',sans-serif; text-transform:uppercase; transform:skewX(-10deg); }
  .fe-stats { display:grid; grid-template-columns:1.3fr 1fr 1fr; gap:calc(var(--u)*.9); }
  .fe-stat { background:rgba(8,13,22,.9); border-left:calc(var(--u)*.4) solid #3BE38B; padding:calc(var(--u)*.8) calc(var(--u)*1.3); }
  .fe-stat span { display:block; font-size:calc(var(--u)*1.2); font-weight:700; letter-spacing:.12em; text-transform:uppercase; color:rgba(255,255,255,.66); } .fe-stat b { font-size:calc(var(--u)*2.8); line-height:1.1; font-weight:900; font-variant-numeric:tabular-nums; }
  .fe-stat b small { font-size:.55em; font-weight:700; opacity:.66; }
  .fe-about { margin:0; font-size:calc(var(--u)*1.7); line-height:1.4; color:rgba(255,255,255,.92); background:rgba(8,13,22,.82); padding:calc(var(--u)*1) calc(var(--u)*1.4); }
  .fe-chapter { font-size:calc(var(--u)*1.4); font-weight:800; letter-spacing:.14em; text-transform:uppercase; color:#FFC01E; margin:calc(var(--u)*1.2) 0 calc(var(--u)*.2) calc(var(--u)*1.2); }
  .fe-title { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; padding-bottom:7vh; box-sizing:border-box; background:linear-gradient(180deg, transparent 58%, rgba(8,13,22,.72)); }
  .fe-start { all:unset; cursor:pointer; margin-top:3.2vh; font:italic 800 calc(var(--u)*2.5)/1 'Kanit',sans-serif; text-transform:uppercase; padding:calc(var(--u)*1) calc(var(--u)*3); background:#0E8F57; border-right:calc(var(--u)*.6) solid #FFC01E; transform:skewX(-12deg); box-shadow:0 calc(var(--u)*.5) calc(var(--u)*1.6) rgba(0,0,0,.4); }
  .fe-start:hover { background:#12A968; } .fe-start span { display:inline-block; transform:skewX(12deg); }
  .fe-legal { position:absolute; bottom:2vh; font-size:calc(var(--u)*1.15); color:rgba(255,255,255,.72); }
  .fe-credits { font-size:calc(var(--u)*1.75); line-height:1.6; color:rgba(255,255,255,.88); } .fe-credits b { color:#fff; }
  @media (max-aspect-ratio: 11/10) { .fe-hero, .fe-card { display:none; } .fe-main { width:auto; right:calc(var(--u)*3); } }
  @media (prefers-reduced-motion: reduce) { .fe-hero { animation:none; } }
</style>`;

const keys = (back: string) => `<div class="fe-keys"><span><kbd>↑ ↓</kbd>Choose</span><span><kbd>Enter</kbd>Select</span>${back ? `<button id="back-btn"><kbd>Esc</kbd>${back}</button>` : ''}<i>© 2026 Diamond Hands Studios</i></div>`;
export const frame = (body: string, back = 'Back') => `${CSS}<div class="fe"><div class="fe-shade"></div><div class="fe-spine"></div>${body}${keys(back)}</div>`;

export function titleMarkup(): string {
  return `${CSS}<div class="fe"><div class="fe-title">
    <img id="tony-float" src="./ui/tony2.png" alt="Tony riding his office chair" style="max-width:74%;max-height:56vh;object-fit:contain;animation:feBob 5.5s ease-in-out infinite;filter:drop-shadow(0 1.6vh 2.4vh rgba(0,0,0,.45))">
    <div id="logo-container" style="position:relative;margin-top:-9vh;z-index:2">
      <img id="logotype" src="./ui/logotype.png" alt="Tony Stonks Pro Trader" style="max-width:88vw;max-height:31vh;object-fit:contain">
      ${['r', 'b'].map((k) => `<img id="logotype-glitch-${k}" src="./ui/logotype.png" alt="" style="position:absolute;inset:0;max-width:88vw;max-height:31vh;object-fit:contain;opacity:0;pointer-events:none">`).join('')}
    </div>
    <button class="fe-start" id="title-start" data-primary><span>Press Enter</span></button><div class="fe-legal">© 2026 Diamond Hands Studios. Not financial advice.</div></div></div>`;
}

export interface MenuItem { label: string; action: string; note: string }
export function menuMarkup(items: MenuItem[]): string {
  return frame(`<img class="fe-hero" src="./ui/tony2.png" alt="">
    <div class="fe-main"><img class="fe-logo" src="./ui/logotype.png" alt="Tony Stonks Pro Trader">
      <div class="fe-list">${items.map((m, i) => `<button class="fe-row" data-action="${m.action}" data-note="${esc(m.note)}" ${i === 0 ? 'data-primary' : ''}>${esc(m.label)}</button>`).join('')}</div>
      <div class="fe-note" aria-live="polite">${esc(items[0]?.note ?? '')}</div></div>`, '');
}

export interface LevelCard { /** A heading that starts with this one. */ part?: string; /** Its picture, if it is not one of the game's own. */ pic?: string; /** Not reached in Career yet. */ locked?: boolean; id: string; name: string; about: string; best: number | null; goals: number; goalsTotal: number; gaps: number; gapsTotal: number }
export const cardMarkup = (l: LevelCard) => {
  const of = (n: number, t: number) => (t ? `${n} <small>/ ${t}</small>` : `<small>${l.goalsTotal ? 'None here' : 'Not played'}</small>`);
  return `<div class="fe-shot" style="background-image:url('${esc(l.pic ?? `./ui/levels/${l.id.split('~')[0]}.jpg`)}')"><b>${esc(l.name)}</b></div>
    <div class="fe-stats"><div class="fe-stat"><span>All-time high</span><b>${l.best === null ? '<small>No position</small>' : '$' + l.best.toLocaleString('en-US')}</b></div>
      <div class="fe-stat"><span>Goals</span><b>${of(l.goals, l.goalsTotal)}</b></div><div class="fe-stat"><span>Gaps</span><b>${of(l.gaps, l.gapsTotal)}</b></div></div>
    <p class="fe-about">${esc(l.about)}</p>`;
};
export function levelsMarkup(levels: LevelCard[]): string {
  return frame(`<div class="fe-main"><h1><small>Free skate</small>Pick a level</h1>
      <div class="fe-list">${levels.map((l, i) => `${l.part ? `<div class="fe-chapter">${esc(l.part)}</div>` : ''}<button class="fe-row ${i < 3 ? '' : 'small'}" data-id="${esc(l.id)}" ${i === 0 ? 'data-primary' : ''} ${l.locked ? 'disabled' : ''}>${esc(l.name)}<em>${l.locked ? 'Still early. Reach it in the story first' : l.goalsTotal ? `${l.goals} of ${l.goalsTotal} goals` : 'Not played yet'}</em></button>`).join('')}</div></div>
    <div class="fe-card" id="fe-card">${levels[0] ? cardMarkup(levels[0]) : ''}</div>`);
}

export interface StoryRow { id: string; order: number; name: string; about: string; open: boolean; done: boolean; best: number }
export function storyMarkup(chapters: { name: string; rows: StoryRow[] }[], stonks: number): string {
  const first = chapters.flatMap((c) => c.rows).filter((r) => r.open).pop()?.id;
  return frame(`<img class="fe-hero" src="./ui/tony2.png" alt=""><div class="fe-main"><h1><small>${stonks.toLocaleString('en-US')} stonks banked</small>Story</h1>
    <div class="fe-list">${chapters.map((c) => `<div class="fe-chapter">${esc(c.name)}</div>${c.rows.map((r) => `<button class="fe-row small" data-id="${r.id}" ${r.open ? '' : 'disabled'} ${r.id === first ? 'data-primary' : ''}>${r.order}. ${esc(r.open ? r.name : 'Locked')}<em>${esc(!r.open ? 'HODL. Finish the level before it' : r.done ? `Done. Best $${r.best.toLocaleString('en-US')}` : r.about)}</em></button>`).join('')}`).join('')}</div></div>`);
}

/** Over the game while a level is got ready. Its picture, its name, and a bar that moves for as long as it takes. */
const TIPS = ['Buying the dip.', 'This is not financial advice.', 'Stonks only go up.', 'HODL.', 'We are still early.', 'Time in the market beats timing the ollie.', 'Past performance is not a grind.', 'Diamond hands. Plastic casters.', 'Checking the chart. Line goes up.', 'Do your own research. Then do a flip.', 'It is not a loss until you bail.', 'Two more weeks.'];
export function loadingMarkup(id: string, name: string): string {
  return `${CSS}<style>
    .fe-load { background:#0c121c center/cover no-repeat; } .fe-load::before { content:''; position:absolute; inset:0; background:linear-gradient(180deg, rgba(8,13,22,.1) 45%, rgba(8,13,22,.82)); }
    .fe-load div { position:absolute; left:calc(var(--u)*5); bottom:calc(var(--u)*5); } .fe-load b { display:block; font:italic 900 calc(var(--u)*5)/1.05 'Kanit',sans-serif; text-transform:uppercase; text-shadow:0 2px 10px rgba(0,0,0,.7); }
    .fe-tip { display:block; margin-top:calc(var(--u)*.6); font-size:calc(var(--u)*1.8); text-shadow:0 1px 6px rgba(0,0,0,.8); } .fe-load i { display:block; margin-top:calc(var(--u)*1.2); width:calc(var(--u)*34); height:calc(var(--u)*.7); background:rgba(255,255,255,.22); transform:skewX(-12deg); overflow:hidden; } .fe-load i::after { content:''; display:block; width:38%; height:100%; background:#FFC01E; animation:feLoad 1.1s ease-in-out infinite alternate; }
    @keyframes feLoad { from { transform:translateX(-10%); } to { transform:translateX(175%); } } </style>
    <div class="fe fe-load" role="status" aria-label="Loading ${esc(name)}" style="background-image:url('./ui/levels/${id === 'story_1_office' ? 'ch1_office' : id}.jpg')"><div><b>${esc(name)}</b><span class="fe-tip">${TIPS[Math.floor(Math.random() * TIPS.length)]}</span><i></i></div></div>`;
}

export function creditsMarkup(): string {
  return frame(`<img class="fe-hero" src="./ui/tony2.png" alt=""><div class="fe-main"><h1><small>Tony Stonks Pro Trader</small>Credits</h1><div class="fe-credits">
    <p><b>Diamond Hands Studios</b><br>Design, art direction and too many hours on an office chair.</p>
    <p><b>Built with</b><br>three.js, Rapier, Howler.js, Vite and Electron.<br>Lettering in Kanit, by Cadson Demak, under the SIL Open Font License.</p>
    <p>No chairs were returned to the supply cupboard. We like the chair.</p></div></div>`);
}

/** One highlighted row, whether it got there by mouse, keys or pad; `seen` hears about each. */
export function bindRows(root: HTMLElement, seen: (row: HTMLElement) => void): void {
  const rows = [...root.querySelectorAll<HTMLElement>('.fe-row:not([disabled])')];
  const pick = (row: HTMLElement) => { if (row.classList.contains('on')) return; rows.forEach((r) => r.classList.toggle('on', r === row)); seen(row); };
  rows.forEach((row) => {
    row.addEventListener('mouseenter', () => pick(row)); row.addEventListener('focus', () => pick(row));
    new MutationObserver(() => { if (row.classList.contains('nav-focus')) pick(row); }).observe(row, { attributes: true, attributeFilter: ['class'] });
  });
  const first = rows.find((r) => r.dataset.primary !== undefined) ?? rows[0];
  if (first) pick(first);
}
