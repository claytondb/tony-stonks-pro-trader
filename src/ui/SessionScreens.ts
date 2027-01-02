/**
 * SessionScreens — the pause menu and the end-of-session results, in the HUD's own visual language
 * (dark panels, Kanit, gold and green) instead of default web buttons.
 *
 * Pure builders: each returns markup, GameStateManager owns the buttons (`data-action`).
 */
import { TIER_LABEL, type GoalProgress } from '../gameplay/GoalSystem';
import type { RunSummary } from '../gameplay/ScoreSystem';

/** Everything a finished (or paused) run can say about itself. */
export interface RunDetails {
  levelName: string;
  summary: RunSummary;
  goals: GoalProgress[];
  gaps: { id: string; name: string; bonus: number; done: boolean }[];
  /** Goals finished during THIS run, as opposed to ones carried over from earlier ones. */
  newGoals: string[];
  /** True when the clock ended it, false when the level was finished by reaching its exit. */
  timedOut: boolean;
  /** They got him. The run still pays, but nothing about finishing counts. */
  caught: boolean;
  /** An assist was on, so the score is not a record. */
  assisted: boolean;
}

const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

const CSS = `
<style>
  .ss { position:absolute; inset:0; display:flex; justify-content:center; align-items:safe center; overflow-y:auto;
        padding:28px 20px; box-sizing:border-box; pointer-events:auto; color:#fff; font-family:'Kanit',sans-serif;
        background:radial-gradient(ellipse at 50% 30%, rgba(10,14,22,0.72), rgba(6,8,13,0.92)); }
  .ss-wrap { width:min(980px,100%); display:flex; flex-direction:column; gap:18px; }
  .ss-kicker { font-size:13px; font-weight:700; letter-spacing:0.2em; color:#3BE38B; text-transform:uppercase; }
  /* The front end's hand: a green spine, slanted capitals, square panels with a coloured edge. */
  .ss::before { content:''; position:fixed; left:0; top:0; bottom:0; width:46px; background:#0E8F57; border-right:4px solid #FFC01E; transform:skewX(-6deg) translateX(-42%); }
  .ss h1 { margin:2px 0 0; font-size:46px; line-height:1; font-weight:900; font-style:italic; text-transform:uppercase; }
  .ss-cols { display:grid; grid-template-columns:minmax(0,1.05fr) minmax(0,1fr); gap:16px; }
  @media (max-width:760px) { .ss-cols { grid-template-columns:1fr; } }
  .ss-panel { background:linear-gradient(180deg, rgba(26,29,38,0.94), rgba(12,14,19,0.96)); border:0; border-left:4px solid #3BE38B;
              padding:16px 18px; }
  .ss-label { font-size:12px; font-weight:800; letter-spacing:0.14em; color:rgba(255,255,255,0.55); text-transform:uppercase; }
  .ss-score { font-size:58px; line-height:1.05; font-weight:900; font-variant-numeric:tabular-nums; }
  .ss-best { font-size:15px; color:rgba(255,255,255,0.7); }
  .ss-best.new { color:#FFC01E; font-weight:800; letter-spacing:0.06em; }
  .ss-tier { display:grid; grid-template-columns:20px 1fr auto; align-items:center; gap:4px 8px; margin-top:10px; font-size:15px; font-weight:700; }
  .ss-tier span:last-of-type { font-variant-numeric:tabular-nums; color:rgba(255,255,255,0.66); font-weight:500; }
  .ss-bar { grid-column:2 / 4; height:6px; border-radius:6px; background:rgba(0,0,0,0.6); overflow:hidden; }
  .ss-bar i { display:block; height:100%; background:linear-gradient(90deg,#FFC01E,#FF8A00); }
  .ss-tier.done { color:#3BE38B; } .ss-tier.done .ss-bar i { background:linear-gradient(90deg,#3BE38B,#17A96A); }
  .ss-stats { display:grid; grid-template-columns:1fr 1fr; gap:6px 18px; margin-top:14px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.12); font-size:15px; }
  .ss-stats div { display:flex; justify-content:space-between; gap:10px; } .ss-stats b { font-variant-numeric:tabular-nums; }
  .ss-stats span { color:rgba(255,255,255,0.66); }
  .ss-stats div:has(small) { flex-wrap:wrap; } .ss-stats small { flex-basis:100%; text-align:right; font-size:13px; color:rgba(255,255,255,0.66); margin-top:-6px; }
  .ss-goal { display:grid; grid-template-columns:20px minmax(0,1fr) auto; gap:8px; padding:3px 0; font-size:15px; align-items:baseline; }
  .ss-goal small { color:rgba(255,255,255,0.55); font-size:13px; font-variant-numeric:tabular-nums; text-align:right; }
  .ss-goal.done { color:#3BE38B; } .ss-goal.done small { color:#3BE38B; opacity:0.8; }
  .ss-goal .new { background:#FFC01E; color:#14161c; font-size:11px; font-weight:900; border-radius:4px; padding:0 5px; margin-left:6px; }
  .ss-gaps { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
  .ss-gap { font-size:13px; padding:2px 9px; border-radius:99px; border:1px solid rgba(255,255,255,0.22); color:rgba(255,255,255,0.72); }
  .ss-gap.done { border-color:#3BE38B; color:#3BE38B; }
  .ss-actions { display:flex; flex-wrap:wrap; gap:10px; }
  .ss-btn { font:italic 800 18px 'Kanit',sans-serif; text-transform:uppercase; color:#fff; background:rgba(34,38,49,0.96); border:0; border-right:4px solid rgba(255,255,255,0.35); transform:skewX(-10deg);
            padding:12px 26px; cursor:pointer; transition:background 0.12s ease-out, border-color 0.12s ease-out; }
  .ss-btn:hover { background:rgba(58,64,82,0.98); border-color:rgba(255,255,255,0.5); }
  .ss-btn[data-primary] { background:#0E8F57; border-color:#FFC01E; } .ss-btn[data-primary]:hover { background:#12A968; }
</style>`;

const tier = (g: GoalProgress) => `
  <div class="ss-tier ${g.complete ? 'done' : ''}"><span>${g.complete ? '✔' : '◆'}</span><span style="color:inherit;font-weight:700">${TIER_LABEL[g.tier ?? 'high']}</span>
  <span>${g.target.toLocaleString('en-US')}</span><div class="ss-bar"><i style="width:${Math.round(g.fraction * 100)}%"></i></div></div>`;

const goalRow = (g: GoalProgress, fresh: boolean) => `
  <div class="ss-goal ${g.complete ? 'done' : ''}"><span>${g.complete ? '✔' : '□'}</span>
  <span>${esc(g.secret && !g.complete ? '? ? ?' : g.description)}${fresh ? '<span class="new">NEW</span>' : ''}</span><small>${esc(g.secret && !g.complete ? '' : g.complete ? '' : g.detail)}</small></div>`;

function checklist(d: RunDetails): string {
  const goals = d.goals.filter((g) => g.kind !== 'scoreTier');
  const done = d.goals.filter((g) => g.complete).length;
  return `<div class="ss-panel"><div class="ss-label">Goals ${done} / ${d.goals.length}</div>
    ${goals.map((g) => goalRow(g, d.newGoals.includes(g.id))).join('')}
    ${d.gaps.length ? `<div class="ss-label" style="margin-top:12px">Gaps ${d.gaps.filter((g) => g.done).length} / ${d.gaps.length}</div>
      <div class="ss-gaps">${d.gaps.map((g) => `<span class="ss-gap ${g.done ? 'done' : ''}">${g.done ? '✔ ' : ''}${esc(g.name)}</span>`).join('')}</div>` : ''}</div>`;
}

const btn = (action: string, label: string, primary = false) =>
  `<button class="ss-btn" data-action="${action}" ${primary ? 'data-primary' : ''}>${label}</button>`;

export function pauseMarkup(d: RunDetails | null, /** Ridden straight off the floor planner. */ planner: boolean): string {
  return `${CSS}<div class="ss"><div class="ss-wrap" ${d ? '' : 'style="align-items:center"'}>
    <div><div class="ss-kicker">${esc(d?.levelName ?? '')}</div><h1>TRADING HALTED</h1></div>
    ${d ? `<div class="ss-cols"><div class="ss-panel"><div class="ss-label">This session</div><div class="ss-score">${money(d.summary.sessionScore)}</div>
      ${d.goals.filter((g) => g.kind === 'scoreTier').map(tier).join('')}</div>${checklist(d)}</div>` : ''}
    <div class="ss-actions">${planner ? btn('planner', 'Back to the planner', true) : ''}${btn('resume', 'Keep HODLing', !planner)}${btn('retry', 'Buy the dip (retry)')}${btn('controls', 'Controls')}${btn('options', 'Options')}${btn('quit', 'Paper hands (quit)')}</div>
  </div></div>`;
}

/** Why the pay is not the score, when it is not. */
const payslip = (s: RunSummary, score: number): string => {
  const extra = s.sessionEarned - score, lost = s.sessionEarned - s.balance, parts = [extra > 0 ? `${money(extra)} in tendies from goals and pickups` : '', lost > 0 ? `less ${money(lost)} for bails` : ''].filter(Boolean);
  return parts.length ? `<small>score${extra > 0 ? ' plus' : ''} ${parts.join(', ')}</small>` : '';
};

export function resultsMarkup(d: RunDetails | null, r: {
  score: number; isNewHighScore: boolean; previousHighScore: number | null; goalsCompleted: number; totalGoals: number;
}, go: { /** The story level after this one. */ next: string | null; /** There is something in the shop he can pay for. */ shop: boolean; planner?: boolean }): string {
  const best = d?.assisted ? '<div class="ss-best">Assists were on, so this does not count as an all-time high</div>' : r.isNewHighScore ? `<div class="ss-best new">NEW ALL-TIME HIGH${r.previousHighScore !== null ? ` (was ${money(r.previousHighScore)})` : ''}</div>`
    : r.previousHighScore !== null ? `<div class="ss-best">Best ${money(r.previousHighScore)}</div>` : '';
  const s = d?.summary;
  return `${CSS}<div class="ss"><div class="ss-wrap">
    <div><div class="ss-kicker">${esc(d?.levelName ?? '')}</div><h1>${d?.caught ? 'REKT' : d && !d.timedOut ? 'GAINS SECURED' : 'MARKET CLOSED'}</h1></div>
    <div class="ss-cols"><div class="ss-panel"><div class="ss-label">Closing price</div><div class="ss-score">${money(r.score)}</div>${best}
      ${d ? d.goals.filter((g) => g.kind === 'scoreTier').map(tier).join('') : ''}
      ${s ? `<div class="ss-stats"><div><span>Biggest gain</span><b>${money(s.bestCombo)}</b></div><div><span>Best multiplier</span><b>x${s.bestMultiplier.toFixed(1)}</b></div>
        <div><span>Lines landed</span><b>${s.landedCombos}</b></div><div><span>Longest HODL (grind)</span><b>${s.longestGrind.toFixed(1)} s</b></div>
        <div><span>Times rekt</span><b>${s.bails}</b></div><div><span>Paid out</span><b>${money(s.balance)}</b>${payslip(s, r.score)}</div></div>` : ''}</div>
      ${d ? checklist(d) : `<div class="ss-panel"><div class="ss-label">Goals</div><div class="ss-score">${r.goalsCompleted} / ${r.totalGoals}</div></div>`}</div>
    <div class="ss-actions">${go.planner ? btn('planner', 'Back to the planner', true) + btn('retry', 'Ride it again') + btn('freeSkate', 'Keep skating') : d?.caught ? btn('retry', 'Buy the dip (try again)', true) : d?.timedOut ? btn('retry', 'Skate again', true) + btn('freeSkate', 'Keep skating') : btn('next', go.next ? `Next: ${esc(go.next)}` : 'Story', true) + btn('retry', 'Skate again')}${go.shop ? btn('shop', 'Upgrades') : ''}${btn('menu', 'Menu')}</div>
  </div></div>`;
}
