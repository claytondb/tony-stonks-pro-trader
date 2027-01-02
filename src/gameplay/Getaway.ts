/**
 * THE GETAWAY — what has to be done in a level before its way out will open.
 *
 * The goals on the checklist are for the record and stay ticked for ever; these are for this run, every run. Each is made of things
 * the level already has: the same papers, props and rails its goals use, so everything asked for is somewhere he can get to.
 */
import type { GoalTracker, PickupPlacement, TrickZone, Vec3 } from './GoalSystem';

type Kind = 'collect' | 'smash' | 'grind' | 'combo';
interface JobSpec { id: string; kind: Kind; text: string; need: number; /** Only here (a goal zone's id). */ zone?: string; /** Things to put out for it, where the level has none of its own. */ put?: Vec3[]; label?: string }
export interface Job { id: string; kind: Kind; text: string; need: number; have: number; done: boolean }

const JOBS: Record<string, JobSpec[]> = {
  story_1_office: [
    { id: 'shred', kind: 'collect', text: 'Grab the shredded evidence', need: 5 },
    { id: 'coolers', kind: 'smash', text: 'Smash both water coolers', need: 2 },
    { id: 'rails', kind: 'grind', text: 'Grind 4 rails or ledges', need: 4 },
  ],
  story_2_stairwell: [
    { id: 'buckets', kind: 'smash', text: 'Kick over 3 fire buckets', need: 3 },
    { id: 'rails', kind: 'grind', text: 'Grind 5 handrails', need: 5 },
    { id: 'line', kind: 'combo', text: 'Land a $1,500 stonks combo', need: 1500 },
  ],
  story_3_lobby: [
    { id: 'cash', kind: 'collect', text: 'Grab the petty cash tendies', need: 99 },
    { id: 'plants', kind: 'smash', text: 'Smash 5 of the plants', need: 5 },
    { id: 'desk', kind: 'grind', text: 'Grind 5 rails or ledges', need: 5 },
  ],
  story_4_highway: [
    { id: 'shares', kind: 'collect', text: 'Catch the falling stonks in the traffic', need: 5, label: 'Stonk Certificate', put: [[5.5, 0, -58], [3.6, 0, -18], [5.5, 0, 6], [7.4, 0, 28], [5.5, 0, 54]] },
    { id: 'cones', kind: 'smash', text: 'Flatten 5 cones', need: 5 },
    { id: 'rails', kind: 'grind', text: 'Grind 5 barriers', need: 5 },
  ],
  story_5_home: [
    { id: 'bins', kind: 'smash', text: 'Send 4 bins flying', need: 4 },
    { id: 'fences', kind: 'grind', text: 'Grind 4 fences or ledges', need: 4 },
    { id: 'line', kind: 'combo', text: 'Land a $2,500 stonks combo', need: 2500 },
  ],
  story_6_forest: [
    { id: 'plants', kind: 'smash', text: 'Flatten 3 of the ranger’s plants', need: 3 },
    { id: 'logs', kind: 'grind', text: 'Grind 5 logs', need: 5 },
    { id: 'line', kind: 'combo', text: 'Land a $3,000 stonks combo', need: 3000 },
  ],
  story_7_trainyard: [
    { id: 'cash', kind: 'collect', text: 'Grab the shipping tendies', need: 99 },
    { id: 'crates', kind: 'smash', text: 'Smash 5 crates of evidence', need: 5 },
    { id: 'tracks', kind: 'grind', text: 'Grind 5 tracks', need: 5 },
  ],
  story_8_rooftops: [
    { id: 'plants', kind: 'smash', text: 'Smash 3 roof garden plants', need: 3 },
    { id: 'ledges', kind: 'grind', text: 'Grind 6 ledges', need: 6 },
    { id: 'line', kind: 'combo', text: 'Land a $3,500 stonks combo', need: 3500 },
  ],
  story_9_finale: [
    { id: 'cones', kind: 'smash', text: 'Flatten 5 SEC cones', need: 5 },
    { id: 'pier', kind: 'grind', text: 'Grind 6 stretches of the pier', need: 6 },
    { id: 'line', kind: 'combo', text: 'Land a $4,000 stonks combo', need: 4000 },
  ],
  ch1_garage: [
    { id: 'cones', kind: 'smash', text: 'Flatten the 3 cones', need: 3 },
    { id: 'barriers', kind: 'grind', text: 'Grind 4 barriers', need: 4 },
    { id: 'line', kind: 'combo', text: 'Land a $2,000 stonks combo', need: 2000 },
  ],
};
/** Straight down and no way back up: at a locked door here he is sent to the top again, with what he has done. */
const ONE_WAY = new Set(['story_2_stairwell']);

export class Getaway {
  readonly jobs: Job[]; readonly puts: PickupPlacement[] = []; readonly oneWay: boolean;
  onJob: (job: Job, left: number) => void = () => {};
  private readonly seen = new Set<string>(); private readonly wants: { spec: JobSpec; ids: Map<string, Vec3> }[];

  /** Null where there is no way out: free skate, the clocked levels, the planner's floors. */
  static for(levelId: string, goals: GoalTracker): Getaway | null { const exit = goals.exitZone, specs = JOBS[levelId]; return exit && specs ? new Getaway(levelId, goals, exit, specs) : null; }

  private constructor(levelId: string, goals: GoalTracker, readonly exit: TrickZone, specs: JobSpec[]) {
    this.oneWay = ONE_WAY.has(levelId);
    this.wants = specs.map((spec) => {
      const ids = new Map<string, Vec3>();
      if (spec.kind === 'smash') for (const t of goals.smashTargets) ids.set(t.id, t.position);
      if (spec.kind === 'collect' && spec.put) spec.put.forEach((position, i) => { const id = `job_${spec.id}_${i}`; ids.set(id, position); this.puts.push({ id, label: spec.label ?? 'Evidence', position, value: 250 }); });
      else if (spec.kind === 'collect') for (const p of goals.cashPlacements) ids.set(p.id, p.position);
      return { spec, ids };
    });
    this.jobs = this.wants.map(({ spec, ids }) => ({ id: spec.id, kind: spec.kind, text: spec.text, need: ids.size ? Math.min(spec.need, ids.size) : spec.need, have: 0, done: false }));
  }

  get left(): number { return this.jobs.filter((j) => !j.done).length; }
  get open(): boolean { return this.left === 0; }
  /** Where what is still wanted stands, for the map. */
  get places(): Vec3[] { return this.wants.flatMap(({ ids }, i) => (this.jobs[i].done ? [] : [...ids].filter(([id]) => !this.seen.has(id)).map(([, p]) => p))); }

  collected(id: string): void { this.thing('collect', id); }
  smashed(id: string): void { this.thing('smash', id); }
  ground(): void { this.wants.forEach(({ spec }, i) => { if (spec.kind === 'grind') this.set(i, this.jobs[i].have + 1); }); }
  landed(points: number): void { this.wants.forEach(({ spec }, i) => { if (spec.kind === 'combo') this.set(i, Math.max(this.jobs[i].have, Math.floor(points))); }); }
  /** For the checks, and for nothing else. */
  finishAll(): void { this.jobs.forEach((j, i) => this.set(i, j.need)); }

  private thing(kind: Kind, id: string): void {
    this.wants.forEach(({ spec, ids }, i) => { if (spec.kind !== kind || !ids.has(id) || this.seen.has(id)) return; this.seen.add(id); this.set(i, this.jobs[i].have + 1); });
  }
  private set(i: number, have: number): void { const j = this.jobs[i]; if (j.done) return; j.have = Math.min(have, j.need); if (j.have >= j.need) { j.done = true; this.onJob(j, this.left); } }
}
