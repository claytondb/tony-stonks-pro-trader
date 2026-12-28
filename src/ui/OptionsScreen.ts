/**
 * The Options screen: one tab per subject, the rider on the left, one Back button. Reached from the
 * main menu and from the pause menu. Every choice applies the moment it is pressed.
 */
import { bindGraphics, graphicsMarkup } from './GraphicsPanel';
import { ASSIST_ROWS, bindGameplay, CONTROL_ROWS, gameplayMarkup } from './GameplaySettings';
import type { GameSettings, PlayerSkin } from './GameStateManager';

const SKINS: [PlayerSkin, string][] = [['tony_stonks', 'Tony Stonks'], ['stonks_guy', 'Stonks Guy']];
const TABS: [string, string][] = [['player', 'Player and sound'], ['controls', 'Controls'], ['assists', 'Assists'], ['graphics', 'Graphics']];
/** Which tab was open last, so going back in lands where you were. */
let openTab = 'player';

const CSS = `
.opt { position: absolute; inset: 0; display: flex; justify-content: center; align-items: center; background: rgba(0,0,0,.72); pointer-events: auto; font-family: 'Kanit', sans-serif; color: #fff; }
.opt-fit { width: 960px; }
.opt h2 { font-size: 44px; font-weight: 700; color: #00FF88; margin: 0 0 20px; text-align: center; }
.opt-tabs { display: flex; gap: 8px; margin-bottom: 16px; }
.opt-cols { display: flex; gap: 24px; align-items: stretch; }
.opt-rider { background: rgba(0,0,0,.4); padding: 15px; border: 2px solid #333; border-radius: 10px; }
.opt-rider > div { width: 220px; height: 330px; border-radius: 8px; overflow: hidden; }
.opt-panel { flex: 1; min-height: 340px; box-sizing: border-box; background: rgba(0,0,0,.45); padding: 26px 32px; border: 2px solid #333; border-radius: 10px; }
.opt-panel[hidden] { display: none; }
.opt h3 { font-size: 16px; font-weight: 400; color: #a9b3bd; margin: 0 0 10px; }
.opt p { font-size: 15px; line-height: 1.45; color: #c3ccd4; margin: 0 0 20px; }
.opt .row { display: flex; gap: 8px; margin-bottom: 22px; }
.opt .line { display: flex; justify-content: space-between; align-items: center; gap: 24px; margin-bottom: 18px; font-size: 18px; }
.opt .line small { display: block; font-size: 14px; line-height: 1.35; color: #a9b3bd; max-width: 330px; }
.opt .line .row { margin: 0; flex: none; }
.opt button { flex: 1; min-width: 74px; padding: 10px 8px; font: 600 16px 'Kanit', sans-serif; color: #fff; background: #333; border: 3px solid #555; cursor: pointer; transition: border-color .15s, background .15s; }
.opt button:hover { border-color: #00FF88; }
.opt button.on { background: #00805A; border-color: #00FF88; }
.opt input[type=range] { width: 100%; height: 8px; margin: 0 0 24px; cursor: pointer; accent-color: #00C27A; }
.opt #back-btn { display: block; width: 200px; margin: 20px auto 0; font-size: 18px; padding: 12px; }
`;

export function optionsMarkup(s: GameSettings): string {
  const panel = (id: string, body: string) => `<div class="opt-panel" data-panel="${id}" ${id === openTab ? '' : 'hidden'}>${body}</div>`;
  return `<style>${CSS}</style><div class="opt"><div class="opt-fit">
    <h2>OPTIONS</h2>
    <div class="opt-tabs">${TABS.map(([id, name]) => `<button data-tab="${id}" class="${id === openTab ? 'on' : ''}" aria-pressed="${id === openTab}">${name}</button>`).join('')}</div>
    <div class="opt-cols">
      <div class="opt-rider"><div id="player-preview"></div></div>
      ${panel('player', `<h3>Player</h3><div class="row">${SKINS.map(([id, name]) => `<button data-skin="${id}" class="${s.playerSkin === id ? 'on' : ''}" aria-pressed="${s.playerSkin === id}">${name}</button>`).join('')}</div>
        <h3>Music volume</h3><input type="range" id="music-volume" min="0" max="100" value="${Math.round(s.musicVolume * 100)}" aria-label="Music volume">
        <h3>Sound effects volume</h3><input type="range" id="sfx-volume" min="0" max="100" value="${Math.round(s.sfxVolume * 100)}" aria-label="Sound effects volume">`)}
      ${panel('controls', gameplayMarkup(CONTROL_ROWS, s.gameplay))}
      ${panel('assists', `<p>Turn these on to learn a level or just to play around. A run with any of them on does not count as a high score.</p>${gameplayMarkup(ASSIST_ROWS, s.gameplay)}`)}
      ${panel('graphics', graphicsMarkup(s.graphics))}
    </div>
    <button id="back-btn">Back</button>
  </div></div>`;
}

/** `change` gets a patch to merge into the saved settings. */
export function bindOptions(root: HTMLElement, s: GameSettings, change: (patch: Partial<GameSettings>) => void, onSkin: (skin: PlayerSkin) => void): void {
  // Laid out for 1040 x 640; anything smaller gets the whole screen scaled down to fit.
  const fit = () => {
    const el = root.querySelector<HTMLElement>('.opt-fit');
    if (!el) { window.removeEventListener('resize', fit); return; }
    (el.style as CSSStyleDeclaration & { zoom: string }).zoom = String(Math.min(1.6, window.innerWidth / 1040, window.innerHeight / 640));
  };
  fit(); window.addEventListener('resize', fit);

  const all = (q: string) => root.querySelectorAll<HTMLElement>(q);
  const pick = (q: string, on: HTMLElement) => all(q).forEach((b) => { b.classList.toggle('on', b === on); b.setAttribute('aria-pressed', String(b === on)); });
  all('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    openTab = b.dataset.tab!; pick('[data-tab]', b);
    all('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== openTab; });
  }));
  all('[data-skin]').forEach((b) => b.addEventListener('click', () => { pick('[data-skin]', b); onSkin(b.dataset.skin as PlayerSkin); }));
  for (const [id, key] of [['#music-volume', 'musicVolume'], ['#sfx-volume', 'sfxVolume']] as const) {
    const el = root.querySelector<HTMLInputElement>(id);
    el?.addEventListener('input', () => change({ [key]: parseInt(el.value, 10) / 100 }));
  }
  bindGraphics(root, s.graphics, (graphics) => change({ graphics }));
  bindGameplay(root, s.gameplay, (gameplay) => change({ gameplay }));
}
