import { describe, it, expect } from "vitest";
import { World, INITIAL_TREASURY, pathBetween, pathLength, getLots, GRID } from "@rw365/sim-core";

describe("road pathfinding (Phase 5)", () => {
  it("paths start and end at the requested points and follow axis-aligned roads in between", () => {
    const lots = getLots().filter(l => l.kind !== "empty");
    for (let i = 0; i < lots.length; i += 3) for (let j = 1; j < lots.length; j += 5) {
      const A = lots[i], B = lots[j]; const p = pathBetween(A.x, A.y, B.x, B.y);
      expect(p[0]).toEqual([A.x, A.y]); expect(p[p.length - 1]).toEqual([B.x, B.y]);
      for (let k = 2; k < p.length - 1; k++) { const dx = Math.abs(p[k][0] - p[k - 1][0]), dy = Math.abs(p[k][1] - p[k - 1][1]); expect(Math.min(dx, dy)).toBeLessThan(1e-6); }
      expect(pathLength(p)).toBeLessThan(1200);
    }
  });
  it("is shortest-ish: never longer than Manhattan distance + detour of one block", () => {
    const p = pathBetween(76, 76, 324, 324), man = Math.abs(324 - 76) * 2; expect(pathLength(p)).toBeLessThan(man + 200);
    expect(GRID.length).toBe(4);
  });
});

describe("autonomous city (Phase 9)", () => {
  it("government approves new houses from demand + treasury; city grows by itself", () => {
    const w = new World(20261206, 150, 400); w.step(1440 * 400);
    expect(w.sites.length).toBeGreaterThan(1);
    expect(w.completedHouses).toBeGreaterThan(3); expect(w.population).toBeGreaterThan(170);
  });
  it("never runs more than MAX_ACTIVE_SITES projects at once and never overspends the treasury", () => {
    const w = new World(7, 150, 400); let maxActive = 0, minTreasury = 1e18;
    for (let d = 0; d < 300; d++) { w.step(1440); maxActive = Math.max(maxActive, w.activeSites.length); minTreasury = Math.min(minTreasury, w.treasury); }
    expect(maxActive).toBeLessThanOrEqual(2); expect(minTreasury).toBeGreaterThanOrEqual(0);
  });
  it("money is conserved across all projects + treasury (only taxes mint money)", () => {
    const w = new World(11, 150, 400); w.step(1440 * 250);
    expect(Math.abs(w.totalMoney() - w.minted - INITIAL_TREASURY)).toBeLessThan(1e-4);
  });
  it("is deterministic with multiple sites", () => {
    const a = new World(5, 150, 400), b = new World(5, 150, 400); a.step(1440 * 200); b.step(1440 * 200); expect(a.hash()).toBe(b.hash());
  });
  it("new houses relieve crowding: occupied lots include a built site", () => {
    const w = new World(20261206); w.step(1440 * 120);
    const done = w.sites.filter(s => s.movedIn); expect(done.length).toBeGreaterThan(0);
    let living = 0; for (let i = 0; i < w.agents.n; i++) if (w.agents.homeX[i] === done[0].lot.x && w.agents.homeY[i] === done[0].lot.y) living++;
    expect(living).toBeGreaterThan(0);
  });
});

describe("shop economy (Phase 8)", () => {
  it("citizens buy meals at shops; shops restock and earn; prices stay in range", () => {
    const w = new World(3, 150, 400); w.step(1440 * 30);
    const sold = w.shopList.reduce((n, s) => n + s.sold, 0); expect(sold).toBeGreaterThan(500);
    for (const s of w.shopList) { expect(s.price).toBeGreaterThanOrEqual(8); expect(s.price).toBeLessThanOrEqual(18); expect(s.stock).toBeGreaterThanOrEqual(0); expect(s.cash).toBeGreaterThanOrEqual(0); }
    let meals = 0; for (let i = 0; i < w.agents.active; i++) meals += w.agents.mealsEaten[i]; expect(meals).toBe(sold);
  });
  it("closed economy: all money = initial + taxes(non-shop) + external inflow - external outflow", () => {
    const w = new World(11, 150, 400); w.step(1440 * 200);
    const expected = INITIAL_TREASURY + (w.minted - w.shopTax) + w.extIn - w.extOut;
    expect(Math.abs(w.economyMoney() - expected)).toBeLessThan(5);
  });
  it("no citizen goes negative and the economy stays deterministic", () => {
    const a = new World(5, 150, 400), b = new World(5, 150, 400); a.step(1440 * 60); b.step(1440 * 60); expect(a.hash()).toBe(b.hash());
    for (let i = 0; i < a.agents.active; i++) expect(a.agents.wallet[i]).toBeGreaterThanOrEqual(0);
  });
});
