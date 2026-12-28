/**
 * Put the on-screen display through its states once, behind the loading screen. The browser paints it on the graphics card with
 * shaders of its own, built the first time a mix of glow, stroke and panel is needed. On the owner's 4K screen the first points
 * banked in a session held the picture up for 0.2 s, in the air, with no line of the game's code running: a trace of the
 * browser named the gradient fill of the HIGH SCORE bar (a rounded gradient inside a rounded clip).
 *
 * It drives the real display, not a copy, so everything is painted on the layers and in the company it has in play.
 */
type State = [find: string, classes: string];
/** As few as will do: a piece can only be in one state at a time, and three of them have three. */
const STEPS: State[][] = [
  [['.trick-line', 'on new'], ['.hud-seg', 'on'], ['.hud-goals', 'compact'], ['.arc', 'on'], ['.hud-star', 'on'], ['.hud-wanted', 'active'], ['.hud-goal-popup', 'show']],
  [['.trick-line', 'on banked hit'], ['.hud-delta', 'show up'], ['.hud-stonks', 'gain'], ['.hud-stonks-value', 'gain'], ['.hud-spin-counter', 'active'], ['.hud-seg', 'boost on'], ['.hud-tier', 'done'], ['.hud-goal', 'done']],
  [['.trick-line', 'on lost hit'], ['.hud-delta', 'show down'], ['.hud-stonks', 'loss'], ['.hud-stonks-value', 'loss'], ['.hud-wanted', 'active hot'], ['.arc', 'on danger'], ['.hud-bar', 'full'], ['.hud-clock', 'active low']],
];
const PASSING = new Set(['on', 'off', 'new', 'banked', 'lost', 'hit', 'show', 'up', 'down', 'gain', 'loss', 'active', 'full', 'hot', 'low', 'danger', 'compact', 'done']);
let done = false;

/**
 * Long enough for the state to be painted, then until the picture runs smoothly. The painting happens on a thread of its own that
 * does not hold frames up, so smooth frames alone say nothing: moving on after four of them left a shader unbuilt one time in two.
 */
const settle = () => new Promise<void>((ready) => {
  const end = setTimeout(ready, 900); let last = 0, n = 0, calm = 0;
  const look = (t: number) => { calm = last && t - last < 25 ? calm + 1 : 0; last = t; if (++n > 15 && calm >= 3) { clearTimeout(end); ready(); } else requestAnimationFrame(look); };
  requestAnimationFrame(look);
});

export async function warmDisplay(): Promise<void> {
  const root = document.querySelector<HTMLElement>('.hud-container'); if (done || !root) return; done = true;
  for (const step of STEPS) {
    const back: (() => void)[] = [];
    // The score goals' bars are empty until the first points are banked, and a gradient inside a rounded clip is the dearest thing here to build.
    for (const bar of root.querySelectorAll<HTMLElement>('.hud-tier-bar > i')) { const was = bar.style.width; bar.style.width = '35%'; back.push(() => { bar.style.width = was; }); }
    for (const [find, classes] of step) for (const el of root.querySelectorAll<HTMLElement>(find)) {
      const was = el.getAttribute('class') ?? '', opacity = el.style.opacity; back.push(() => { el.setAttribute('class', was); el.style.opacity = opacity; });
      el.setAttribute('class', `${was.split(' ').filter((c) => !PASSING.has(c)).join(' ')} ${classes}`); el.style.opacity = '';
      // Something to paint where the words go.
      if (!/seg|star|arc|goals|tier|hud-goal$/.test(find)) for (const leaf of [el, ...el.querySelectorAll<HTMLElement>('b, span')]) if (!leaf.childNodes.length) { leaf.textContent = leaf === el || leaf.tagName === 'B' ? '180°' : '+$2,500'; back.push(() => { leaf.textContent = ''; }); }
    }
    await settle(); for (const b of back) b();
  }
}
