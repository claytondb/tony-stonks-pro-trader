/** The chase is fair to an ordinary rider and still a chase; the shop takes the right money and no more. */
import { beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ChaseMechanic } from '../src/story/ChaseMechanic';
import { storyProgress, UPGRADE_COSTS, UPGRADE_EFFECTS, type PlayerUpgrades } from '../src/story/StoryProgress';
import { STORY_LEVELS } from '../src/story/StoryLevels';

const P = new THREE.Vector3(), DT = 1 / 60;
/** Seconds until caught, or `max`. */
const lasts = (agent: number, speed: (t: number) => number, max = 90) => {
  let caught = false; const c = new ChaseMechanic({ onCaught: () => { caught = true; } }); c.start(agent, 50);
  let t = 0; for (; t < max && !caught; t += DT) c.update(DT, speed(t), P); return caught ? t : max;
};

describe('chase', () => {
  const chases = STORY_LEVELS.filter((l) => l.hasChaseMechanic);
  it('is in at least two levels', () => expect(chases.length).toBeGreaterThan(1));
  it.each(chases.map((l) => [l.name, l.chaseSpeed ?? 8]))('%s: riding along gives time to get out, a fall does not end it, standing still does', (_n, agent) => {
    expect(lasts(agent, () => 9)).toBeGreaterThan(40);                                        // an ordinary nine metres a second, no tricks
    expect(lasts(agent, (t) => (t > 5 && t < 7.5 ? 0 : 9))).toBeGreaterThan(18);                 // one bail, early
    const still = lasts(agent, () => 0); expect(still).toBeGreaterThan(4); expect(still).toBeLessThan(10);
  });
  it('goes on after a capture that puts him back at a checkpoint', () => {
    let n = 0; const c: ChaseMechanic = new ChaseMechanic({ onCaught: () => { n++; c.start(10, 50); } }); c.start(10, 50);
    for (let i = 0; i < 60 * 30; i++) c.update(DT, 0, P);
    expect(n).toBeGreaterThan(2); expect(c.isChaseActive()).toBe(true);
  });
});

describe('shop', () => {
  beforeEach(() => storyProgress.reset());
  const keys = Object.keys(UPGRADE_COSTS) as (keyof PlayerUpgrades)[];
  it('sells nothing he cannot pay for', () => {
    storyProgress.addStonks(UPGRADE_COSTS.speed[0] - 1); expect(storyProgress.purchaseUpgrade('speed')).toBe(false); expect(storyProgress.getUpgradeLevel('speed')).toBe(0);
  });
  it.each(keys)('%s: five steps, each better, each paid for once, then no more', (k) => {
    const total = UPGRADE_COSTS[k].reduce((a, b) => a + b, 0); storyProgress.addStonks(total + 7); let last = storyProgress.getUpgradeEffect(k); const up = UPGRADE_EFFECTS[k][5] > UPGRADE_EFFECTS[k][0];
    for (let i = 0; i < 5; i++) { expect(storyProgress.purchaseUpgrade(k)).toBe(true); const v = storyProgress.getUpgradeEffect(k); expect(up ? v > last : v < last).toBe(true); last = v; }
    expect(storyProgress.purchaseUpgrade(k)).toBe(false); expect(storyProgress.getStonks()).toBe(7); expect(storyProgress.getState().lifetimeStonks).toBe(total + 7);
  });
  it('a chair with nothing bought is the chair the levels were built for', () => {
    expect(keys.map((k) => storyProgress.getUpgradeEffect(k))).toEqual([1, 1, 1, 0.5, 0.5]);
  });
});
