import { Rng } from "@rw365/shared";
import type { SimClock } from "./clock";
import { pathBetween, moveAlong, type Pt } from "./roads";

export const enum AState { Idle = 0, Moving = 1, Working = 2, Eating = 3, Sleeping = 4 }
/** Private-economy hooks (Phase 8): the world owns shops/prices; agents only ask. */
export interface Econ { wageMul?: number; nearestShop(x: number, y: number): { x: number; y: number } | null; price(): number; buy(i: number, x: number, y: number): boolean }
export const WAGE_PER_MIN = 0.15, START_WALLET = 100;
export const enum Reason { None = 0, Hungry = 1, Tired = 2, WorkTime = 3, GoHome = 4, Night = 5 }

/** Struct-of-arrays store: cheap for thousands of embodied agents (R11). */
export class AgentStore {
  readonly n: number;     // capacity
  active: number;         // agents currently alive in the city (immigration raises it)
  x: Float32Array; y: Float32Array; tx: Float32Array; ty: Float32Array;
  hunger: Float32Array; energy: Float32Array; // 0..1 (hunger: 1 = starving; energy: 0 = exhausted)
  state: Uint8Array; reason: Uint8Array; timer: Uint16Array;
  homeX: Float32Array; homeY: Float32Array; workX: Float32Array; workY: Float32Array;
  workedMinutes: Uint32Array; path: (Pt[] | null)[]; pi: Uint8Array;
  wallet: Float64Array; errand: Uint8Array; extIn = 0; mealsEaten: Uint32Array;
  constructor(n: number, rng: Rng, size = 1000) {
    this.n = n; this.active = n;
    const f = () => new Float32Array(n);
    this.x = f(); this.y = f(); this.tx = f(); this.ty = f();
    this.hunger = f(); this.energy = f();
    this.homeX = f(); this.homeY = f(); this.workX = f(); this.workY = f();
    this.state = new Uint8Array(n); this.reason = new Uint8Array(n); this.timer = new Uint16Array(n);
    this.wallet = new Float64Array(n); this.errand = new Uint8Array(n); this.mealsEaten = new Uint32Array(n); this.workedMinutes = new Uint32Array(n); this.path = new Array(n).fill(null); this.pi = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      this.homeX[i] = rng.range(0, size); this.homeY[i] = rng.range(0, size);
      this.workX[i] = rng.range(0, size); this.workY[i] = rng.range(0, size);
      this.x[i] = this.homeX[i]; this.y[i] = this.homeY[i];
      this.hunger[i] = rng.range(0, 0.4); this.energy[i] = rng.range(0.6, 1);
      this.wallet[i] = START_WALLET;
    }
  }
}

const SPEED = 60;
function startMove(a: AgentStore, i: number, tx: number, ty: number): void {
  a.tx[i] = tx; a.ty[i] = ty; a.path[i] = pathBetween(a.x[i], a.y[i], tx, ty); a.pi[i] = 0; a.state[i] = AState.Moving;
} // metres per sim-minute (~3.6 km/h)

function chooseTask(a: AgentStore, i: number, c: SimClock, rng: Rng, econ?: Econ): void {
  // Utility scoring: each option gets a score from needs + schedule (+ small seeded noise).
  const noise = rng.next() * 0.05;
  const hungerScore = a.hunger[i] * 1.2;
  const sleepScore = (1 - a.energy[i]) * 1.1 + (c.isNight ? 0.5 : 0);
  const sh = i % 3; // staggered shifts: 07-16, 08-17, 09-18
  const workScore = (!c.isNight && c.hour >= 7 + sh && c.hour < 16 + sh ? 0.7 : 0.05) * (a.energy[i] > 0.25 ? 1 : 0.2);
  const best = Math.max(hungerScore, sleepScore, workScore);
  if (best === hungerScore && hungerScore > 0.5) {
    a.reason[i] = Reason.Hungry;
    if (econ && a.wallet[i] >= econ.price()) {                       // buy a meal at the nearest shop (walk there first)
      const sh = econ.nearestShop(a.x[i], a.y[i]);
      if (sh) {
        if (Math.abs(a.x[i] - sh.x) + Math.abs(a.y[i] - sh.y) > 5) { a.errand[i] = 1; startMove(a, i, sh.x, sh.y); return; }
        if (econ.buy(i, sh.x, sh.y)) { a.mealsEaten[i]++; }
      }
    }
    a.state[i] = AState.Eating; a.timer[i] = 20; return;
  }
  if (best === sleepScore && sleepScore > (c.isNight ? 0.4 : 0.6) + noise) {
    a.reason[i] = c.isNight ? Reason.Night : Reason.Tired;
    if (Math.abs(a.x[i] - a.homeX[i]) + Math.abs(a.y[i] - a.homeY[i]) > 5) {
      startMove(a, i, a.homeX[i], a.homeY[i]);
    } else { a.state[i] = AState.Sleeping; a.timer[i] = c.isNight ? 300 : 60; }
    return;
  }
  if (workScore > 0.5) {
    a.reason[i] = Reason.WorkTime;
    if (Math.abs(a.x[i] - a.workX[i]) + Math.abs(a.y[i] - a.workY[i]) > 5) {
      startMove(a, i, a.workX[i], a.workY[i]);
    } else { a.state[i] = AState.Working; a.timer[i] = 30; }
    return;
  }
  a.reason[i] = Reason.None; a.state[i] = AState.Idle; a.timer[i] = 5;
}

/** One sim-minute for all agents. Logic-LOD: stride lets distant agents think less often (not move less). */
export function stepAgents(a: AgentStore, c: SimClock, rng: Rng, econ?: Econ): void {
  for (let i = 0; i < a.active; i++) {
    // needs decay
    const s = a.state[i];
    a.hunger[i] = Math.min(1, a.hunger[i] + 0.0012);
    a.energy[i] = s === AState.Sleeping ? Math.min(1, a.energy[i] + 0.0035) : Math.max(0, a.energy[i] - 0.0007);

    if (s === AState.Moving) {
      const e = { x: a.x[i], y: a.y[i] }, st = { i: a.pi[i] };
      const done = moveAlong(e, a.path[i]!, st, SPEED);
      a.x[i] = e.x; a.y[i] = e.y; a.pi[i] = st.i;
      if (done) {
        a.x[i] = a.tx[i]; a.y[i] = a.ty[i]; a.path[i] = null; a.state[i] = AState.Idle; a.timer[i] = 0;
        if (a.errand[i] && econ) { a.errand[i] = 0; if (a.wallet[i] >= econ.price() && econ.buy(i, a.x[i], a.y[i])) { a.mealsEaten[i]++; a.state[i] = AState.Eating; a.timer[i] = 20; a.reason[i] = Reason.Hungry; } }
      }
      continue;
    }
    if (s === AState.Working) { a.workedMinutes[i]++; if (econ) { const wg = WAGE_PER_MIN * (econ.wageMul ?? 1); a.wallet[i] += wg; a.extIn += wg; } }
    if (s === AState.Eating) a.hunger[i] = Math.max(0, a.hunger[i] - 0.05);
    if (a.timer[i] > 0) { a.timer[i]--; if (a.timer[i] > 0) continue; }
    chooseTask(a, i, c, rng, econ);
  }
}
