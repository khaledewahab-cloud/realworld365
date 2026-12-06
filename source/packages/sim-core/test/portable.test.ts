import { describe, it, expect } from "vitest";
import { World, encodeWorld, decodeWorld } from "@rw365/sim-core";

const DAY = 1440;
describe("portable world snapshot (browser start-up)", () => {
  it("JSON round-trip + step gives exactly the same world as a full replay", () => {
    const a = new World(20261206, 150, 400); a.step(90 * DAY);
    const json = JSON.stringify(encodeWorld(a));
    const b = decodeWorld(JSON.parse(json));
    expect(b.hash()).toBe(a.hash());
    expect(b.sites.every((s: any) => s.sink === b.events)).toBe(true);
    b.step(10 * DAY); a.step(10 * DAY);
    const ref = new World(20261206, 150, 400); ref.step(100 * DAY);
    expect(b.hash()).toBe(ref.hash());
    expect(a.hash()).toBe(ref.hash());   // encoding does not disturb the source world
  });
  it("keeps policy and scheduled changes", () => {
    const a = new World(7, 150, 400); a.sched.push([5 * DAY, { policy: { wageMul: 1.5 } }]); a.step(2 * DAY);
    const b = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(a))));
    a.step(10 * DAY); b.step(10 * DAY);
    expect(b.hash()).toBe(a.hash()); expect(b.policy.wageMul).toBe(1.5);
  });
  it("rejects tampered or garbage snapshots", () => {
    const s = encodeWorld(new World(1, 150, 400));
    const bad = JSON.parse(JSON.stringify(s)); bad.hash = "deadbeef";
    expect(() => decodeWorld(bad)).toThrow();
    expect(() => decodeWorld({} as any)).toThrow();
  });
});
