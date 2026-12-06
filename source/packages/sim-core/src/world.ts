import { Rng } from "@rw365/shared";
import { SimClock } from "./clock";
import { AgentStore, stepAgents, START_WALLET, type Econ } from "./agents";
import { Weather } from "./weather";
import { Site, type SimEvent } from "./site";
import { getLots, SITE, WORLD, type Lot } from "./layout";

export const INITIAL_TREASURY = 1_500_000, ESCROW = 260_000, TAX_PER_WORKER_DAY = 45, PEOPLE_PER_HOUSE = 5, MAX_ACTIVE_SITES = 2;

export const MEAL_PRICE0 = 12, WHOLESALE = 5, SHOP_START_CASH = 3000, SHOP_TARGET_STOCK = 300, SHOP_TAX = 0.05, OWNER_KEEP = 20000;
export interface Shop { x: number; y: number; cash: number; stock: number; price: number; sold: number; revenueToday: number; soldToday: number }

export class World implements Econ {
  readonly clock = new SimClock();
  readonly rng: Rng;
  readonly agents: AgentStore;
  readonly weather = new Weather();
  /** Tunable city policy (defaults = original constants, so determinism/hash are unchanged unless a scheduled change fires). */
  policy = { shopTax: SHOP_TAX, workerTax: TAX_PER_WORKER_DAY, wageMul: 1 };
  /** Scheduled changes [tick, {policy?, weather?}] applied deterministically at the start of that tick. */
  sched: [number, { policy?: Partial<{ shopTax: number; workerTax: number; wageMul: number }>; weather?: number }][] = [];
  get wageMul(): number { return this.policy.wageMul; }
  readonly sites: Site[] = [];
  readonly events: SimEvent[] = [];
  // City (Government + Economy agents): treasury, taxes, demand-driven planning
  treasury = INITIAL_TREASURY; minted = 0; moveInCursor = 0; completedHouses = 0;
  private lastWorked: Uint32Array;
  private houseHomes: Lot[];
  private usedLots = new Set<number>();
  private emptyLots: { lot: Lot; idx: number }[];
  private nextSiteId = 1;
  private shops: Lot[] = [];
  readonly shopList: Shop[] = []; shopTax = 0; shopExtIn = 0; extOut = 0;
  private homePoints: { x: number; y: number }[] = [];

  constructor(public readonly seed: number, agentCount = 150, capacity = agentCount) {
    this.rng = new Rng(seed);
    this.agents = new AgentStore(Math.max(capacity, agentCount), this.rng, WORLD);
    this.agents.active = agentCount;
    const lots = getLots(), houses = lots.filter(l => l.kind === "house"), shops = lots.filter(l => l.kind === "shop");
    this.houseHomes = houses; this.shops = shops; this.homePoints = houses.map(h => ({ x: h.x, y: h.y }));
    this.emptyLots = lots.map((lot, idx) => ({ lot, idx })).filter(l => l.lot.kind === "empty");
    const a = this.agents;
    for (let i = 0; i < a.n; i++) {
      const h = houses[this.rng.int(houses.length)], s = shops[this.rng.int(shops.length)];
      a.homeX[i] = h.x; a.homeY[i] = h.y; a.workX[i] = s.x; a.workY[i] = s.y; a.x[i] = h.x; a.y[i] = h.y;
    }
    this.lastWorked = new Uint32Array(a.n); a.extIn = agentCount * START_WALLET;
    for (const s of shops) { this.shopList.push({ x: s.x, y: s.y, cash: SHOP_START_CASH, stock: SHOP_TARGET_STOCK / 2, price: MEAL_PRICE0, sold: 0, revenueToday: 0, soldToday: 0 }); this.shopExtIn += SHOP_START_CASH; }
    this.approve({ x: SITE.x, y: SITE.y }, -1); // Project #1 on the central lot
  }
  /** compat: first (original) project */
  get site(): Site { return this.sites[0]; }
  get houseCount(): number { return this.houseHomes.length + this.completedHouses; }
  get population(): number { return this.agents.active; }
  get activeSites(): Site[] { return this.sites.filter(s => s.status !== "COMPLETE"); }
  // --- private economy (Phase 8)
  nearestShop(x: number, y: number) { let best: Shop | null = null, bd = 1e9; for (const s of this.shopList) { if (s.stock < 1) continue; const d = Math.abs(s.x - x) + Math.abs(s.y - y); if (d < bd) { bd = d; best = s; } } return best; }
  price(): number { let p = 0; for (const s of this.shopList) p = Math.max(p, s.price); return p; }
  buy(i: number, x: number, y: number): boolean {
    const s = this.shopList.find(q => Math.abs(q.x - x) + Math.abs(q.y - y) < 6); if (!s || s.stock < 1 || this.agents.wallet[i] < s.price) return false;
    this.agents.wallet[i] -= s.price; s.cash += s.price; s.stock--; s.sold++; s.soldToday++; s.revenueToday += s.price; return true;
  }
  /** Daily 06:00: wholesale restock (money leaves the closed system), shop tax to treasury, owner dividend, price adjustment. */
  private shopsDaily(): void {
    for (const s of this.shopList) {
      const tax = s.revenueToday * this.policy.shopTax; s.cash -= tax; this.treasury += tax; this.shopTax += tax; this.minted += tax;
      if (s.cash > OWNER_KEEP) { this.extOut += s.cash - OWNER_KEEP; s.cash = OWNER_KEEP; }              // owner dividend leaves the system
      let need = Math.max(0, SHOP_TARGET_STOCK - s.stock); need = Math.min(need, Math.floor(s.cash / WHOLESALE));
      s.cash -= need * WHOLESALE; this.extOut += need * WHOLESALE; s.stock += need;
      if (s.stock < SHOP_TARGET_STOCK * 0.2) s.price = Math.min(18, s.price + 1); else if (s.stock > SHOP_TARGET_STOCK * 0.7) s.price = Math.max(8, s.price - 1);
      s.revenueToday = 0; s.soldToday = 0;
    }
  }
  /** Everything that is money: government + projects + citizens' wallets + shop tills. */
  economyMoney(): number { let t = this.totalMoney(); const a = this.agents; for (let i = 0; i < a.active; i++) t += a.wallet[i]; for (const s of this.shopList) t += s.cash; return t; }
  get extIn(): number { return this.agents.extIn + this.shopExtIn; }
  totalMoney(): number { let t = this.treasury; for (const s of this.sites) t += s.totalBalance; return t; }

  private approve(at: { x: number; y: number }, lotIndex: number): Site {
    const homes = [0, 1, 2, 3, 4, 5, 6, 7].map(() => this.houseHomes[this.rng.int(this.houseHomes.length)]);
    this.treasury -= ESCROW;
    const s = new Site(this.nextSiteId++, at, homes, ESCROW, this.events, this.clock.tick, lotIndex);
    this.sites.push(s);
    this.events.push({ tick: this.clock.tick, type: "PROJECT_APPROVED", site: s.id, n: ESCROW });
    return s;
  }

  /** Daily 06:00: Economy Agent collects tax; Government Agent decides whether to approve a new house. */
  private cityPlan(): void {
    const a = this.agents; let taxed = 0;
    for (let i = 0; i < a.active; i++) if (a.workedMinutes[i] > this.lastWorked[i]) { taxed++; this.lastWorked[i] = a.workedMinutes[i]; }
    const tax = taxed * this.policy.workerTax; this.treasury += tax; this.minted += tax;
    // Immigration: people arrive when there is room (or slight overcrowding, which triggers new construction)
    if (a.active < a.n && a.active < this.houseCount * PEOPLE_PER_HOUSE + 5) {
      const k = Math.min(3, a.n - a.active);
      for (let j = 0; j < k; j++) {
        const i = a.active++, h = this.homePoints[this.rng.int(this.homePoints.length)], sh = this.shops[this.rng.int(this.shops.length)];
        a.homeX[i] = h.x; a.homeY[i] = h.y; a.workX[i] = sh.x; a.workY[i] = sh.y; a.x[i] = h.x; a.y[i] = h.y; this.lastWorked[i] = 0; a.wallet[i] = START_WALLET; a.extIn += START_WALLET;
      }
      this.events.push({ tick: this.clock.tick, type: "IMMIGRANTS", n: k });
    }
    const ratio = this.population / (this.houseCount * PEOPLE_PER_HOUSE);
    if (ratio > 1 && this.activeSites.length < MAX_ACTIVE_SITES && this.treasury >= ESCROW + 100000) {
      const free = this.emptyLots.filter(l => !this.usedLots.has(l.idx));
      if (free.length) {
        free.sort((p, q) => Math.hypot(p.lot.x - 200, p.lot.y - 200) - Math.hypot(q.lot.x - 200, q.lot.y - 200) || p.idx - q.idx);
        this.usedLots.add(free[0].idx); this.approve({ x: free[0].lot.x, y: free[0].lot.y }, free[0].idx);
      }
    } else if (ratio > 1 && this.treasury < ESCROW + 100000 && this.activeSites.length < MAX_ACTIVE_SITES)
      this.events.push({ tick: this.clock.tick, type: "PROJECT_DEFERRED", reason: "NO_FUNDS" });
  }

  step(ticks = 1): void {
    for (let t = 0; t < ticks; t++) {
      while (this.sched.length && this.sched[0][0] <= this.clock.tick) { const [, c] = this.sched.shift()!; if (c.policy) Object.assign(this.policy, c.policy); if (c.weather !== undefined) { this.weather.cond = c.weather; this.weather.intensity = Math.max(this.weather.intensity, c.weather === 3 ? 0.9 : 0); } }
      if (this.clock.minuteOfDay === 360) { this.shopsDaily(); this.cityPlan(); }
      this.weather.step(this.clock, this.rng);
      for (const s of this.sites) {
        if (s.status === "COMPLETE" && s.movedIn) continue;
        s.step(this.clock, this.weather, this.rng);
        if (s.justCompleted && !s.movedIn) {              // cause -> effect (R07): finished house -> residents move in, leftover escrow returns
          s.movedIn = true; this.completedHouses++; this.homePoints.push({ x: s.lot.x, y: s.lot.y }); this.treasury += s.owner; s.owner = 0;
          for (let k = 0; k < PEOPLE_PER_HOUSE; k++) { const i = this.moveInCursor++ % this.agents.active; this.agents.homeX[i] = s.lot.x; this.agents.homeY[i] = s.lot.y; }
          this.events.push({ tick: this.clock.tick, type: "MOVE_IN", site: s.id, n: PEOPLE_PER_HOUSE });
        }
      }
      stepAgents(this.agents, this.clock, this.rng, this);
      this.clock.advance();
    }
  }
  /** FNV-1a hash of the full state: used by determinism tests. */
  hash(): string {
    let h = 0x811c9dc5;
    const mix = (v: number) => { h ^= v >>> 0; h = Math.imul(h, 0x01000193) >>> 0; };
    mix(this.clock.tick); mix(Math.round(this.treasury)); mix(this.sites.length); mix(this.events.length);
    const a = this.agents;
    mix(a.active);
    for (let i = 0; i < a.active; i++) {
      mix(Math.round(a.x[i] * 100)); mix(Math.round(a.y[i] * 100));
      mix(Math.round(a.hunger[i] * 1e5)); mix(Math.round(a.energy[i] * 1e5)); mix(a.state[i]); mix(a.workedMinutes[i]);
    }
    mix(this.weather.cond);
    for (const s of this.shopList) { mix(Math.round(s.cash)); mix(s.stock); mix(s.price); }
    for (let i = 0; i < a.active; i++) mix(Math.round(a.wallet[i] * 100));
    for (const s of this.sites) {
      mix(Math.round(s.cash)); mix(Math.round(s.supplier)); mix(Math.round(s.wages));
      for (const p of s.pkgs) { mix(Math.round(p.done * 1000)); mix(p.status.length); }
      for (const w of s.crew) { mix(Math.round(w.x * 100)); mix(Math.round(w.y * 100)); mix(w.s); }
      for (const tr of s.trucks) { mix(Math.round(tr.dist)); mix(tr.s); }
    }
    for (const v of this.rng.getState()) mix(v);
    return h.toString(16);
  }
}
