import { MINUTES_PER_DAY } from "@rw365/shared";
/** Simulation clock: integer ticks only. No wall-clock access. 1 tick = 1 sim minute. */
export class SimClock {
  tick = 0;
  advance(n = 1): void { this.tick += n; }
  get minuteOfDay(): number { return this.tick % MINUTES_PER_DAY; }
  get day(): number { return Math.floor(this.tick / MINUTES_PER_DAY); }
  get hour(): number { return Math.floor(this.minuteOfDay / 60); }
  get isNight(): boolean { return this.hour >= 19 || this.hour < 6; }
}
