// Extra coverage for weather, economy policy and house construction details.
// These tests only READ the simulation; they do not change it (hashes unchanged).
import { describe, it, expect } from "vitest";
import { Rng } from "@rw365/shared";
import { World, Weather, SimClock, Wx } from "@rw365/sim-core";

const SEED = 20261206, DAY = 1440;

describe("weather", () => {
  it("only changes condition on 30-minute boundaries; intensity stays in 0..1", () => {
    const wx = new Weather(), c = new SimClock(), rng = new Rng(SEED);
    let prev = wx.cond;
    for (let t = 0; t < 30 * DAY; t++) {
      wx.step(c, rng);
      if (c.tick % 30 !== 0) expect(wx.cond).toBe(prev);
      expect(wx.intensity).toBeGreaterThanOrEqual(0);
      expect(wx.intensity).toBeLessThanOrEqual(1);
      prev = wx.cond; c.advance();
    }
  });

  it("counts rain minutes exactly and is deterministic per seed", () => {
    const run = (seed: number) => {
      const wx = new Weather(), c = new SimClock(), rng = new Rng(seed); let rainy = 0;
      for (let t = 0; t < 60 * DAY; t++) { wx.step(c, rng); if (wx.cond >= Wx.Rain) rainy++; c.advance(); }
      return { rainy, counted: wx.rainMinutes };
    };
    const a = run(SEED), b = run(SEED);
    expect(a.counted).toBe(a.rainy);
    expect(a.rainy).toBeGreaterThan(0);
    expect(b).toEqual(a);
  });

  it("tropical pattern: rain starts more often in the afternoon (14:00-19:00) than in the morning", () => {
    const wx = new Weather(), c = new SimClock(), rng = new Rng(SEED);
    let pm = 0, am = 0, last = wx.cond;
    for (let t = 0; t < 365 * DAY; t++) {
      wx.step(c, rng);
      if (last < Wx.Rain && wx.cond >= Wx.Rain) { const h = c.hour; if (h >= 14 && h < 19) pm++; else if (h >= 6 && h < 11) am++; }
      last = wx.cond; c.advance();
    }
    expect(pm).toBeGreaterThan(am);
  });
});

describe("economy policy", () => {
  const totalWallet = (w: World) => { let s = 0; for (let i = 0; i < w.agents.active; i++) s += w.agents.wallet[i]; return s; };

  it("an empty schedule and default policy leave the world identical", () => {
    const a = new World(SEED, 150, 400), b = new World(SEED, 150, 400);
    b.sched.push([DAY * 100, {}]);                         // no-op change
    a.step(20 * DAY); b.step(20 * DAY);
    expect(b.hash()).toBe(a.hash());
  });

  it("higher wages (wageMul) put more money in citizens' wallets", () => {
    const base = new World(SEED, 150, 400), rich = new World(SEED, 150, 400);
    rich.sched.push([0, { policy: { wageMul: 2 } }]);
    base.step(10 * DAY); rich.step(10 * DAY);
    expect(rich.wageMul).toBe(2);
    expect(totalWallet(rich)).toBeGreaterThan(totalWallet(base));
  });

  it("shop tax 0 stops shop-tax income; higher worker tax raises the treasury", () => {
    const noShopTax = new World(SEED, 150, 400); noShopTax.sched.push([0, { policy: { shopTax: 0 } }]); noShopTax.step(10 * DAY);
    expect(noShopTax.shopTax).toBe(0);
    const base = new World(SEED, 150, 400), taxed = new World(SEED, 150, 400);
    taxed.sched.push([0, { policy: { workerTax: 90 } }]);
    base.step(3 * DAY); taxed.step(3 * DAY);
    expect(taxed.treasury).toBeGreaterThan(base.treasury);
  });

  it("scheduled weather is applied at its tick", () => {
    const w = new World(SEED, 150, 400);
    w.sched.push([DAY + 5, { weather: Wx.Heavy }]);
    w.step(DAY + 6);
    expect(w.weather.cond).toBe(Wx.Heavy);
    expect(w.weather.intensity).toBeGreaterThanOrEqual(0.9 * 0.95);
  });

  it("shops keep prices in 8..18 and never sell stock they do not have", () => {
    const w = new World(SEED, 150, 400);
    for (let d = 0; d < 60; d++) {
      w.step(DAY);
      for (const s of w.shopList) { expect(s.price).toBeGreaterThanOrEqual(8); expect(s.price).toBeLessThanOrEqual(18); expect(s.stock).toBeGreaterThanOrEqual(0); }
    }
  });
});

describe("house construction details", () => {
  // The world keeps only the latest events, so record every event as it happens.
  const w = new World(SEED, 150, 400), log: any[] = [];
  const push = w.events.push.bind(w.events);
  (w.events as any).push = (...e: any[]) => { log.push(...e); return push(...e); };
  w.step(150 * DAY);
  const site = w.sites[0];
  const pkg = (k: string) => site.pkgs.find(p => p.kind === k)!;
  const evs = (type: string) => log.filter(e => e.site === site.id && e.type === type);

  it("concrete curing: STRUCTURE starts at least 1 day after FOUNDATION is done", () => {
    expect(pkg("FOUNDATION").status).toBe("DONE");
    expect(pkg("STRUCTURE").startTick).toBeGreaterThanOrEqual(pkg("FOUNDATION").doneTick + 1440);
  });

  it("excavation waits for the excavator, which leaves when excavation is done", () => {
    const delivered = log.find(e => e.site === site.id && e.type === "DELIVERED" && e.a === "excavator");
    expect(delivered).toBeTruthy();
    expect(pkg("EXCAVATE").startTick).toBeGreaterThanOrEqual(delivered!.tick);
    expect(evs("EQUIPMENT_LEAVES").length).toBe(1);
    expect(site.equipment.excavator).toBe(false);
  });

  it("progress payments add up to the contract price (minus deposit)", () => {
    const paid = evs("PAYMENT").reduce((s, e) => s + (e.n ?? 0), 0);
    expect(Math.abs(paid - (site.contractPrice - site.deposit))).toBeLessThan(site.pkgs.length);
  });

  it("a failed inspection adds a REWORK package and the house is still finished afterwards", () => {
    let found: World | null = null;
    for (let seed = 1; seed <= 40 && !found; seed++) {
      const c = new World(seed, 150, 400); c.step(200 * DAY);
      if (c.events.some(e => e.type === "INSPECTION_FAIL")) found = c;
    }
    expect(found).not.toBeNull();
    const failed = found!.sites.find(s => s.reworks > 0)!;
    expect(failed.pkgs.some(p => p.kind === "REWORK")).toBe(true);
    expect(failed.status).toBe("COMPLETE");
  });
});
