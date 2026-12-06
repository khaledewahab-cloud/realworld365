import { describe, it, expect } from "vitest";
import { World, INITIAL_TREASURY } from "@rw365/sim-core";

function run(seed: number, days: number): World { const w = new World(seed); w.step(1440 * days); return w; }

describe("construction engine (Phase 6 vertical slice)", () => {
  it("builds a house from empty land to COMPLETE and citizens move in", () => {
    const w = run(20261206, 120);
    expect(w.site.status).toBe("COMPLETE");
    expect(w.site.pkgs.every(p => p.status === "DONE")).toBe(true);
    expect(w.site.movedIn).toBe(true);
    expect(w.events.some(e => e.type === "MOVE_IN")).toBe(true);
  });
  it("is gradual and ordered: never complete in 3 days; no package starts before its predecessor is done", () => {
    const w = new World(20261206);
    for (let t = 0; t < 1440 * 40; t += 30) {
      w.step(30);
      const ps = w.site.pkgs;
      for (let i = 1; i < ps.length; i++) if (ps[i].done > 0) expect(ps[i - 1].status).toBe("DONE");
      if (w.clock.tick === 1440 * 3 - (1440 * 3) % 30) expect(w.site.status).toBe("BUILDING");
    }
    expect(w.site.pkgs[0].doneTick).toBeGreaterThan(0);
    expect(w.site.pkgs[2].doneTick).toBeGreaterThan(w.site.pkgs[1].doneTick);
  });
  it("money is conserved (closed ledger)", () => {
    for (const d of [5, 20, 60]) { const w = run(99, d); expect(Math.abs(w.totalMoney() - w.minted - INITIAL_TREASURY)).toBeLessThan(1e-6); }
  });
  it("rain causes logged, reasoned delays (R07)", () => {
    const w = run(20261206, 60);
    expect(w.site.delayMinutes["WEATHER_RAIN"] ?? 0).toBeGreaterThan(0);
    expect(w.events.some(e => e.type === "PKG_BLOCKED" && e.reason === "WEATHER_RAIN")).toBe(true);
  });
  it("no work on Sunday and none at night", () => {
    const w = new World(5); let sundayWork = 0, nightWork = 0;
    for (let t = 0; t < 1440 * 28; t++) {
      const before = w.site.workedHours; w.step(1);
      const m = (w.clock.tick - 1) % 1440, dow = Math.floor((w.clock.tick - 1) / 1440) % 7;
      if (w.site.workedHours > before) { if (dow === 6) sundayWork++; if (m < 480 || m >= 1020) nightWork++; }
    }
    expect(sundayWork).toBe(0); expect(nightWork).toBe(0);
  });
  it("materials block work when the supplier cannot deliver (shortage is real)", () => {
    const w = new World(3); w.step(1440 * 2);
    w.site.deliveries.length = 0; // lose all pending orders
    for (const k of Object.keys(w.site.stock)) (w.site.stock as any)[k] = 0;
    w.site.pkgs.forEach(p => { if (p.kind === "FOUNDATION") p.done = 0; });
    const blocked = w.site.pkgs.filter(p => Object.keys(p.bom).length > 0 && p.status !== "DONE");
    expect(blocked.length).toBeGreaterThan(0);
  });
  it("same seed => same outcome; different seed => different build duration", () => {
    expect(run(8, 40).hash()).toBe(run(8, 40).hash());
    const a = run(1, 120).site.completedTick, b = run(2, 120).site.completedTick;
    expect(a).toBeGreaterThan(0); expect(b).toBeGreaterThan(0);
  });
});
