/**
 * The Options screen: one tab per subject, the rider on the left, one Back button. Reached from the
 * main menu and from the pause menu. Every choice applies the moment it is pressed.
 */
import { bindGraphics, graphicsMarkup } from './GraphicsPanel';
import { ASSIST_ROWS, bindGameplay, bindKeys, CONTROL_ROWS, DEFAULT_GAMEPLAY, gameplayMarkup, keysMarkup } from './GameplaySettings';
import type { GameSettings, PlayerSkin } from './GameStateManager';

const SKINS: [PlayerSkin, string][] = [['tony_stonks', 'Tony Stonks'], ['stonks_guy', 'Stonks Guy']];
const TABS: [string, string][] = [['player', 'Player'], ['controls', 'Controls'], ['keys', 'Keys'], ['assists', 'Assists'], ['graphics', 'Graphics']];
/** Which tab was open last, so going back in lands where you were. */
let openTab = 'player';

const CSS = `
.opt { position: absolute; inset: 0; display: flex; justify-content: center; align-items: center; overflow: hidden; background: rgba(8,13,22,.93); pointer-events: auto; font-family: 'Kanit', sans-serif; color: #fff; }
.opt::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 74px; background: #0E8F57; border-right: 7px solid #FFC01E; transform: skewX(-6deg) translateX(-42%); }
.opt-fit { position: relative; width: 980px; }
.opt h2 { font-size: 58px; line-height: 1; font-weight: 900; font-style: italic; text-transform: uppercase; margin: 0 0 18px; }
.opt-tabs { display: flex; gap: 4px; margin: 0 0 18px -4px; }
.opt-tabs button { position: relative; flex: none !important; background: none !important; border: 0 !important; isolation: isolate; padding: 6px 22px !important; font: italic 800 23px/1.2 'Kanit', sans-serif !important; text-transform: uppercase; color: rgba(255,255,255,.62) !important; }
.opt-tabs button::before { content: ''; position: absolute; inset: 0; z-index: -1; transform: skewX(-12deg); border-bottom: 3px solid rgba(255,255,255,.22); }
.opt-tabs button:hover { color: #fff !important; } .opt-tabs button.on { color: #fff !important; } .opt-tabs button.on::before { background: #0E8F57; border-bottom-color: #FFC01E; }
.opt-cols { display: flex; gap: 28px; align-items: stretch; }
.opt-rider { flex: none; width: 236px; background: radial-gradient(ellipse at 50% 62%, rgba(59,227,139,.2), transparent 66%); display: flex; align-items: flex-end; justify-content: center; }
.opt-rider img { width: 236px; height: 372px; object-fit: contain; }
.opt-panel { flex: 1; min-height: 440px; box-sizing: border-box; background: rgba(255,255,255,.05); padding: 24px 30px; border-left: 5px solid #3BE38B; }
.opt-panel[hidden] { display: none; }
.opt h3 { font-size: 15px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: rgba(255,255,255,.66); margin: 0 0 10px; }
.opt p { font-size: 15px; line-height: 1.45; color: rgba(255,255,255,.78); margin: 0 0 18px; max-width: 60ch; }
.opt .row { display: flex; gap: 8px; margin-bottom: 22px; }
.opt .line { display: flex; justify-content: space-between; align-items: center; gap: 24px; margin-bottom: 16px; font-size: 19px; font-weight: 600; }
.opt .line small { display: block; font-size: 14px; font-weight: 400; line-height: 1.35; color: rgba(255,255,255,.66); max-width: 350px; }
.opt .line .row { margin: 0; flex: none; }
.opt button { flex: 1; min-width: 74px; padding: 9px 10px; font: 700 16px 'Kanit', sans-serif; color: #fff; background: rgba(255,255,255,.1); border: 2px solid rgba(255,255,255,.2); cursor: pointer; transition: border-color .12s, background .12s; }
.opt button:hover { border-color: rgba(255,255,255,.6); }
.opt button.on { background: #0E8F57; border-color: #3BE38B; }
.opt input[type=range] { width: 100%; height: 8px; margin: 0 0 24px; cursor: pointer; accent-color: #3BE38B; }
.opt-keys { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 14px; }
.opt-keys button { display: flex; justify-content: space-between; align-items: center; padding: 5px 6px 5px 14px; text-align: left; }
.opt-keys kbd { font: 700 15px 'Kanit', sans-serif; min-width: 40px; text-align: center; color: #10151d; background: #fff; border-radius: 4px; padding: 3px 10px; box-sizing: border-box; }
.opt-keys button.wait { border-color: #FFC01E; } .opt-keys button.wait kbd { background: #FFC01E; }
.opt #back-btn { all: unset; cursor: pointer; display: inline-block; margin-top: 22px; font: 600 17px 'Kanit', sans-serif; color: rgba(255,255,255,.86); }
.opt #back-btn kbd { font: 700 14px 'Kanit', sans-serif; color: #10151d; background: #fff; border-radius: 4px; padding: 3px 9px; margin-right: 9px; }
`;

export function optionsMarkup(s: GameSettings): string {
  const panel = (id: string, body: string) => `<div class="opt-panel" data-panel="${id}" ${id === openTab ? '' : 'hidden'}>${body}</div>`;
  return `<style>${CSS}</style><div class="opt"><div class="opt-fit">
    <h2>Options</h2>
    <div class="opt-tabs">${TABS.map(([id, name]) => `<button data-tab="${id}" class="${id === openTab ? 'on' : ''}" aria-pressed="${id === openTab}">${name}</button>`).join('')}</div>
    <div class="opt-cols">
      <div class="opt-rider"><img id="player-preview" src="./ui/riders/${s.playerSkin}.png" alt=""></div>
      ${panel('player', `<h3>Player</h3><div class="row">${SKINS.map(([id, name]) => `<button data-skin="${id}" class="${s.playerSkin === id ? 'on' : ''}" aria-pressed="${s.playerSkin === id}">${name}</button>`).join('')}</div>
        <h3>Music volume</h3><input type="range" id="music-volume" min="0" max="100" value="${Math.round(s.musicVolume * 100)}" aria-label="Music volume">
        <h3>Sound effects volume</h3><input type="range" id="sfx-volume" min="0" max="100" value="${Math.round(s.sfxVolume * 100)}" aria-label="Sound effects volume">`)}
      ${panel('controls', gameplayMarkup(CONTROL_ROWS, s.gameplay))}
      ${panel('keys', keysMarkup({ ...DEFAULT_GAMEPLAY, ...s.gameplay }))}
      ${panel('assists', `<p>Turn these on to learn a level or just to play around. A run with any of them on does not count as a high score.</p>${gameplayMarkup(ASSIST_ROWS, s.gameplay)}`)}
      ${panel('graphics', graphicsMarkup(s.graphics))}
    </div>
    <button id="back-btn"><kbd>Esc</kbd>Back</button>
  </div></div>`;
}

/** `change` gets a patch to merge into the saved settings. */
export function bindOptions(root: HTMLElement, s: GameSettings, change: (patch: Partial<GameSettings>) => void, onSkin: (skin: PlayerSkin) => void): void {
  // Laid out for 1060 x 700; anything smaller gets the whole screen scaled down to fit.
  const fit = () => {
    const el = root.querySelector<HTMLElement>('.opt-fit');
    if (!el) { window.removeEventListener('resize', fit); return; }
    (el.style as CSSStyleDeclaration & { zoom: string }).zoom = String(Math.min(1.6, window.innerWidth / 1060, window.innerHeight / 700));
  };
  fit(); window.addEventListener('resize', fit);

  const all = (q: string) => root.querySelectorAll<HTMLElement>(q);
  const pick = (q: string, on: HTMLElement) => all(q).forEach((b) => { b.classList.toggle('on', b === on); b.setAttribute('aria-pressed', String(b === on)); });
  all('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    openTab = b.dataset.tab!; pick('[data-tab]', b);
    all('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== openTab; });
  }));
  all('[data-skin]').forEach((b) => b.addEventListener('click', () => { pick('[data-skin]', b); root.querySelector<HTMLImageElement>('#player-preview')!.src = `./ui/riders/${b.dataset.skin}.png`; onSkin(b.dataset.skin as PlayerSkin); }));
  for (const [id, key] of [['#music-volume', 'musicVolume'], ['#sfx-volume', 'sfxVolume']] as const) {
    const el = root.querySelector<HTMLInputElement>(id);
    el?.addEventListener('input', () => change({ [key]: parseInt(el.value, 10) / 100 }));
  }
  bindGraphics(root, s.graphics, (graphics) => change({ graphics }));
  // Two panels write the same object, so both read the live copy rather than one taken when the screen opened.
  let play = { ...DEFAULT_GAMEPLAY, ...s.gameplay };
  const setPlay = (g: typeof play) => { play = g; change({ gameplay: g }); };
  bindGameplay(root, () => play, (g) => { const moved = g.keys !== play.keys; setPlay(g); if (moved) { root.querySelector('[data-panel="keys"]')!.innerHTML = keysMarkup(play); bindKeys(root, () => play, setPlay); } });
  bindKeys(root, () => play, setPlay);
}
