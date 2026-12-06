import { describe, it, expect } from "vitest";
import { World, SimClock, AState } from "@rw365/sim-core";

describe("behaviour", () => {
  it("clock rolls over days and night flag", () => {
    const c = new SimClock(); c.advance(1440 + 7 * 60);
    expect(c.day).toBe(1); expect(c.hour).toBe(7); expect(c.isNight).toBe(false);
    c.advance(13 * 60); expect(c.isNight).toBe(true);
  });
  it("agents work, eat and sleep over 3 days (no starvation, work happens)", () => {
    const w = new World(123, 300); w.step(1440 * 3);
    const a = w.agents; let worked = 0, maxHunger = 0, slept = 0;
    for (let i = 0; i < a.n; i++) { worked += a.workedMinutes[i]; maxHunger = Math.max(maxHunger, a.hunger[i]); if (a.energy[i] > 0.05) slept++; }
    expect(worked).toBeGreaterThan(300 * 60);
    expect(maxHunger).toBeLessThan(1);
    expect(slept).toBe(a.n);
  });
  it("agents sleep mostly at night", () => {
    const w = new World(5, 400); w.step(1440 + 3 * 60); // 03:00 day 2
    let sleeping = 0; for (let i = 0; i < w.agents.n; i++) if (w.agents.state[i] === AState.Sleeping) sleeping++;
    expect(sleeping / w.agents.n).toBeGreaterThan(0.5);
  });
});
