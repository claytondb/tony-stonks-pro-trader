/**
 * GAME TIME — how fast the game runs against the clock on the wall.
 *
 * Two things bend it. Getting onto a rail slows everything for a moment and lets it run back up as he goes along; knocking an
 * officer flat stops it dead for an eighth of a second. Both are real seconds: slowing the game must not make the slowing longer.
 * The simulation always takes the same size of step; there are only fewer of them. So nothing here can change what happens.
 */
const GRIND_LOW = 0.42, GRIND_SECONDS = 1.15, STOPPED = 0.03;

export class GameTime {
  private grind = GRIND_SECONDS; private low = GRIND_LOW; private since = 99; private stop = 0;

  /** Rail to rail to rail, only the first is an event. */
  intoGrind(): void { this.low = this.since < 2.5 ? 0.78 : GRIND_LOW; this.since = 0; this.grind = 0; }
  stopFor(seconds: number): void { this.stop = Math.max(this.stop, seconds); }
  clear(): void { this.grind = GRIND_SECONDS; this.stop = 0; }

  /** Call once a frame with the real time since the last. */
  scale(dt: number): number {
    this.since += dt;
    if (this.grind < GRIND_SECONDS) this.grind += dt;
    if (this.stop > 0) { this.stop -= dt; return STOPPED; }
    const u = Math.min(1, this.grind / GRIND_SECONDS);
    return u >= 1 ? 1 : this.low + (1 - this.low) * u * u * (3 - 2 * u);
  }
}
