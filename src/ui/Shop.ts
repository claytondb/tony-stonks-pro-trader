/**
 * Shop — where the stonks go. Five parts for the chair, five steps each, in the front end's own hand (see FrontEnd.ts).
 * Buying changes the numbers in StoryProgress; Game.loadUpgradeEffects() reads them when a level starts.
 */
import { storyProgress, UPGRADE_EFFECTS, type PlayerUpgrades } from '../story/StoryProgress';
import { bindRows, esc, frame } from './FrontEnd';

type Part = { key: keyof PlayerUpgrades; name: string; stat: string; about: string; /** What a step does, as the player would say it. */ gain: (now: number, base: number) => string };
const more = (word: string) => (now: number, base: number) => `${Math.round((now / base - 1) * 100)}% ${word}`;
const steadier = (now: number, base: number) => `${Math.round((1 - now / base) * 100)}% steadier`;

export const PARTS: Part[] = [
  { key: 'speed', name: 'Casters', stat: 'Speed', about: 'Softer wheels and clean bearings. He pushes harder and tops out faster.', gain: more('faster') },
  { key: 'jumpHeight', name: 'Gas lift', stat: 'Ollie', about: 'A fresh cylinder under the seat. Every ollie goes higher.', gain: (now, base) => `${Math.round(((now / base) ** 2 - 1) * 100)}% higher` },   // height goes with the square of the kick
  { key: 'spinSpeed', name: 'Swivel', stat: 'Spin', about: 'Grease where it turns. Faster spins, so more of them before the floor.', gain: more('faster') },
  { key: 'grindBalance', name: 'Steel base', stat: 'Grind balance', about: 'Five spokes that sit flat on a rail. Grinds take longer to tip.', gain: steadier },
  { key: 'manualBalance', name: 'Tilt lock', stat: 'Manual balance', about: 'The lever nobody at work ever found. Manuals take longer to tip.', gain: steadier },
];

const MAX = 5, money = (n: number) => '$' + n.toLocaleString('en-US');
const pips = (level: number) => `<span class="sh-pips" aria-hidden="true">${Array.from({ length: MAX }, (_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>`;
const price = (p: Part) => { const c = storyProgress.getUpgradeCost(p.key), have = storyProgress.getStonks(); return c === null ? 'All-time high' : c <= have ? money(c) : `${money(c)}, ${money(c - have)} short`; };
const label = (p: Part) => `${esc(p.name)}${pips(storyProgress.getUpgradeLevel(p.key))}<em>${price(p)}</em>`;
const card = (p: Part, note = '') => {
  const level = storyProgress.getUpgradeLevel(p.key), fx = UPGRADE_EFFECTS[p.key], cost = storyProgress.getUpgradeCost(p.key), say = (l: number) => (l === 0 ? 'Retail grade' : p.gain(fx[l], fx[0]));
  return `<div class="sh-card"><b>${esc(p.stat)}</b><p class="fe-about">${esc(p.about)}</p>
    <div class="fe-stats sh-two"><div class="fe-stat"><span>Now</span><b>${say(level)}</b></div><div class="fe-stat"><span>Next</span><b>${cost === null ? 'Nothing left to buy' : say(level + 1)}</b></div></div>
    <p class="fe-about" role="status">${esc(note || (cost === null ? 'Fully fitted.' : cost <= storyProgress.getStonks() ? `Yours for ${money(cost)}.` : 'HODL. Every line you land and goal you finish pays stonks.'))}</p></div>`;
};

const STYLE = `<style>
  .sh-pips { display:inline-flex; gap:calc(var(--u)*.35); margin-left:calc(var(--u)*1.2); vertical-align:middle; } .sh-pips i { width:calc(var(--u)*1.1); height:calc(var(--u)*1.1); background:rgba(255,255,255,.2); transform:skewX(-12deg); } .sh-pips i.on { background:#FFC01E; }
  .sh-card { display:flex; flex-direction:column; gap:calc(var(--u)*1.2); } .sh-card > b { font:italic 900 calc(var(--u)*4)/1 'Kanit',sans-serif; text-transform:uppercase; text-shadow:0 2px 10px rgba(0,0,0,.6); }
  .fe-stats.sh-two { grid-template-columns:1fr 1fr; } .sh-two .fe-stat b { font-size:calc(var(--u)*2.1); }
  .sh-row-bought::before { background:#FFC01E !important; }
</style>`;

const heading = () => `<small>${money(storyProgress.getStonks())} of tendies to spend</small>Upgrades`;

export function shopMarkup(): string {
  const affordable = PARTS.findIndex((p) => { const c = storyProgress.getUpgradeCost(p.key); return c !== null && c <= storyProgress.getStonks(); }), first = Math.max(0, affordable);
  return frame(`<div class="fe-main"><h1 id="sh-head">${heading()}</h1>
      <div class="fe-list">${PARTS.map((p, i) => `<button class="fe-row" data-part="${p.key}" ${i === first ? 'data-primary' : ''}>${label(p)}</button>`).join('')}</div></div>
    <div class="fe-card" id="fe-card">${card(PARTS[first])}</div>${STYLE}`);
}

/** The rows are changed in place, so the highlight stays on the part just bought. */
export function bindShop(root: HTMLElement): void {
  const panel = root.querySelector<HTMLElement>('#fe-card')!, of = (row: HTMLElement) => PARTS.find((p) => p.key === row.dataset.part)!;
  bindRows(root, (row) => { panel.innerHTML = card(of(row)); });
  const rows = [...root.querySelectorAll<HTMLElement>('.fe-row')];
  rows.forEach((row) => row.addEventListener('click', () => {
    const p = of(row), cost = storyProgress.getUpgradeCost(p.key), bought = storyProgress.purchaseUpgrade(p.key);
    if (bought) { row.classList.add('sh-row-bought'); setTimeout(() => row.classList.remove('sh-row-bought'), 260); }
    panel.innerHTML = card(p, bought ? 'Position opened. You will feel it on the next run.' : cost === null ? 'Fully fitted. There is nothing better to buy.' : `Not yet: ${money(cost - storyProgress.getStonks())} short. Go and skate for your tendies.`);
    root.querySelector('#sh-head')!.innerHTML = heading(); rows.forEach((r) => { r.innerHTML = label(of(r)); });
  }));
}

/** Anything he could walk in and buy? The results screen mentions the shop when there is. */
export const canBuy = (): boolean => PARTS.some((p) => { const c = storyProgress.getUpgradeCost(p.key); return c !== null && c <= storyProgress.getStonks(); });
