/**
 * Options > Graphics (and, in the Windows app, Display). Every switch applies immediately and is
 * remembered. 'Auto' is the default: it starts at High and steps down by itself on a slower machine.
 */
import { DEFAULT_GRAPHICS, type GraphicsSettings } from '../rendering/Graphics';

/** What the Windows app adds to the page (desktop/preload.cjs). Undefined in a browser. */
export interface DesktopApi {
  quit(): Promise<void>;
  isFullscreen(): Promise<boolean>;
  setFullscreen(on: boolean): Promise<void>;
  onFullscreen(cb: (on: boolean) => void): void;
}
export const desktop = (window as unknown as { tspDesktop?: DesktopApi }).tspDesktop;

const PRESETS: [GraphicsSettings['preset'], string][] = [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']];
const SWITCHES: [keyof Omit<GraphicsSettings, 'preset'>, string][] = [['motionBlur', 'Motion blur'], ['reflections', 'Floor reflections'], ['lightShafts', 'Light shafts']];

const CSS = `
.gfx { background: rgba(0,0,0,0.3); padding: 30px 40px; border-radius: 10px; border: 2px solid #333; font-family: 'Kanit', sans-serif; width: 450px; box-sizing: border-box; }
.gfx h3 { font-size: 16px; font-weight: 400; color: #a9b3bd; margin: 0 0 10px; letter-spacing: 0; }
.gfx .row { display: flex; gap: 8px; margin-bottom: 22px; }
.gfx .line { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; color: #fff; font-size: 17px; }
.gfx .line .row { margin: 0; }
.gfx button { flex: 1; min-width: 64px; padding: 9px 5px; font: 600 15px 'Kanit', sans-serif; color: #fff; background: #333; border: 3px solid #555; cursor: pointer; transition: border-color .15s, background .15s; }
.gfx button:hover { border-color: #00FF88; }
.gfx button.on { background: #00AA66; border-color: #00FF88; }
`;

export function graphicsMarkup(s: GraphicsSettings = DEFAULT_GRAPHICS): string {
  const pick = (attr: string, on: boolean, label: string) => `<button ${attr} class="${on ? 'on' : ''}" aria-pressed="${on}">${label}</button>`;
  return `<style>${CSS}</style><div class="gfx">
    <h3>GRAPHICS QUALITY</h3>
    <div class="row">${PRESETS.map(([id, name]) => pick(`data-preset="${id}"`, s.preset === id, name)).join('')}</div>
    ${SWITCHES.map(([id, name]) => `<div class="line"><span>${name}</span><div class="row">${pick(`data-gfx="${id}" data-v="1"`, s[id], 'On')}${pick(`data-gfx="${id}" data-v="0"`, !s[id], 'Off')}</div></div>`).join('')}
    ${desktop ? `<div class="line" style="margin-top:24px"><span>Display</span><div class="row">${pick('data-full="1"', true, 'Full screen')}${pick('data-full="0"', false, 'Window')}</div></div>` : ''}
  </div>`;
}

export function bindGraphics(root: HTMLElement, current: GraphicsSettings, onChange: (s: GraphicsSettings) => void): void {
  const s = { ...DEFAULT_GRAPHICS, ...current };
  const mark = (list: Iterable<HTMLElement>, on: (b: HTMLElement) => boolean) => { for (const b of list) { b.classList.toggle('on', on(b)); b.setAttribute('aria-pressed', String(on(b))); } };
  const all = (q: string) => root.querySelectorAll<HTMLElement>(q);
  all('[data-preset]').forEach((b) => b.addEventListener('click', () => {
    s.preset = b.dataset.preset as GraphicsSettings['preset']; mark(all('[data-preset]'), (x) => x.dataset.preset === s.preset); onChange({ ...s });
  }));
  all('[data-gfx]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.gfx as keyof Omit<GraphicsSettings, 'preset'>; s[k] = b.dataset.v === '1';
    mark(all(`[data-gfx="${k}"]`), (x) => (x.dataset.v === '1') === s[k]); onChange({ ...s });
  }));
  if (!desktop) return;
  const show = (on: boolean) => mark(all('[data-full]'), (x) => (x.dataset.full === '1') === on);
  void desktop.isFullscreen().then(show);
  desktop.onFullscreen(show);
  all('[data-full]').forEach((b) => b.addEventListener('click', () => void desktop!.setFullscreen(b.dataset.full === '1')));
}
