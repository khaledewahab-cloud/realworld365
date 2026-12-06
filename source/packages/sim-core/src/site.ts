import type { Rng } from "@rw365/shared";
import type { SimClock } from "./clock";
import { Weather, Wx } from "./weather";
import { DEPOT, TOWN_HALL } from "./layout";
import { access, pathBetween, pathLength, moveAlong, type Pt } from "./roads";

export type Mat = "cement" | "steel" | "gravel" | "timber" | "brick" | "roofTile" | "pipeWire" | "paint" | "floorTile";
export const MATS: Mat[] = ["cement", "steel", "gravel", "timber", "brick", "roofTile", "pipeWire", "paint", "floorTile"];
export const PRICE: Record<Mat, number> = { cement: 450, steel: 3200, gravel: 90, timber: 1800, brick: 600, roofTile: 3500, pipeWire: 2500, paint: 1500, floorTile: 2800 };
export type PkgKind = "CLEAR" | "EXCAVATE" | "FOUNDATION" | "STRUCTURE" | "WALLS" | "ROOF" | "MEP" | "FINISH" | "REWORK";
export type PkgStatus = "WAITING" | "ACTIVE" | "BLOCKED" | "DONE";
export type ReasonCode = "NONE" | "OFF_HOURS" | "CURING" | "WEATHER_RAIN" | "MATERIAL_SHORTAGE" | "NO_FUNDS" | "NO_WORKERS" | "EQUIPMENT_MISSING";
export type SiteStatus = "BUILDING" | "INSPECTION" | "COMPLETE";

export interface Pkg {
  kind: PkgKind; labor: number; done: number; minWorkers: number; rain: boolean; equip: boolean;
  bom: Partial<Record<Mat, number>>; curingMin: number; pay: number;
  status: PkgStatus; reason: ReasonCode; started: boolean; lastBlock: ReasonCode; startTick: number; doneTick: number;
}
export interface SimEvent { tick: number; type: string; site?: number; reason?: string; a?: string; n?: number }
export enum WState { Home = 0, ToSite = 1, Working = 2, Break = 3, Wait = 4, ToHome = 5 }
export interface Worker { x: number; y: number; hx: number; hy: number; tx: number; ty: number; ox: number; oy: number; jit: number; s: WState; heading: number; path: Pt[]; pi: { i: number } }
export interface Truck { s: number; dist: number; timer: number; x: number; y: number; heading: number; load: Delivery | null }
export interface Delivery { mats: Partial<Record<Mat, number>>; equip?: string; readyAt: number }
export interface Inspector { x: number; y: number; s: number; timer: number; path: Pt[]; pi: { i: number } }

const WORKER_SPEED = 250, TRUCK_SPEED = 350, WAGE = 20, MAX_WORKERS = 8;
function pointAt(path: Pt[], segs: number[], len: number, dist: number): [number, number, number] {
  let d = Math.max(0, Math.min(len, dist));
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const a = path[i], b = path[i + 1], f = segs[i] ? d / segs[i] : 0;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0])];
    }
    d -= segs[i];
  }
  return [path[0][0], path[0][1], 0];
}

function mk(kind: PkgKind, labor: number, minWorkers: number, rain: boolean, equip: boolean, bom: Partial<Record<Mat, number>>, curingMin = 0, pay = 0): Pkg {
  return { kind, labor, done: 0, minWorkers, rain, equip, bom, curingMin, pay, status: "WAITING", reason: "NONE", started: false, lastBlock: "NONE", startTick: -1, doneTick: -1 };
}

export class Site {
  pkgs: Pkg[] = [
    mk("CLEAR", 40, 2, true, true, {}),
    mk("EXCAVATE", 80, 2, true, true, {}),
    mk("FOUNDATION", 160, 4, true, false, { cement: 40, steel: 3, gravel: 20 }, 1440),
    mk("STRUCTURE", 220, 4, true, false, { steel: 4, cement: 30, timber: 6 }),
    mk("WALLS", 240, 4, true, false, { brick: 30, cement: 25 }),
    mk("ROOF", 140, 3, true, false, { timber: 8, roofTile: 4 }),
    mk("MEP", 200, 2, false, false, { pipeWire: 6 }),
    mk("FINISH", 180, 2, false, false, { paint: 3, floorTile: 5 }),
  ];
  stock = Object.fromEntries(MATS.map(m => [m, 0])) as Record<Mat, number>;
  transit = Object.fromEntries(MATS.map(m => [m, 0])) as Record<Mat, number>;
  equipment = { excavator: false };
  // money: closed system per site (escrow from city treasury), total conserved (see tests)
  owner = 0; cash = 0; supplier = 0; wages = 0;
  readonly contractPrice = 250000; readonly deposit = 37500;
  status: SiteStatus = "BUILDING";
  curingUntil = 0; fundsBlocked = false; excavatorOrdered = false;
  deliveries: Delivery[] = [];
  trucks: Truck[] = [];
  crew: Worker[] = [];
  inspector: Inspector;
  delayMinutes: Record<string, number> = {};
  reworks = 0; justCompleted = false; completedTick = -1; workedHours = 0; movedIn = false;
  readonly gate: Pt; readonly truckPath: Pt[]; private segs: number[] = []; private plen = 0; private totalLabor: number;

  constructor(public readonly id: number, public readonly lot: { x: number; y: number }, homes: { x: number; y: number }[], escrow: number, private sink: SimEvent[], public readonly startTick = 0, public readonly lotIndex = -1) {
    this.owner = escrow;
    const acc = access(lot.x, lot.y).p, dx = acc[0] - lot.x, dy = acc[1] - lot.y, dd = Math.hypot(dx, dy) || 1;
    this.gate = [lot.x + dx / dd * 16, lot.y + dy / dd * 16];
    this.truckPath = pathBetween(DEPOT.x, DEPOT.y, this.gate[0], this.gate[1]);
    for (let i = 1; i < this.truckPath.length; i++) this.segs.push(Math.hypot(this.truckPath[i][0] - this.truckPath[i - 1][0], this.truckPath[i][1] - this.truckPath[i - 1][1]));
    this.plen = this.segs.reduce((a, b) => a + b, 0);
    for (let k = 0; k < 2; k++) this.trucks.push({ s: 0, dist: 0, timer: 0, x: DEPOT.x, y: DEPOT.y, heading: 0, load: null });
    this.inspector = { x: TOWN_HALL.x, y: TOWN_HALL.y, s: 0, timer: 0, path: [], pi: { i: 0 } };
    this.totalLabor = this.pkgs.reduce((a, p) => a + p.labor, 0);
    for (let i = 0; i < MAX_WORKERS; i++) {
      const h = homes[i % homes.length];
      this.crew.push({ x: h.x, y: h.y, hx: h.x, hy: h.y, tx: h.x, ty: h.y, ox: ((i % 4) - 1.5) * 6, oy: i < 4 ? -8 : 8, jit: (i * 7) % 12, s: WState.Home, heading: 0, path: [], pi: { i: 0 } });
    }
    this.cash = this.deposit; this.owner -= this.deposit;
    for (const p of this.pkgs) p.pay = Math.round((this.contractPrice - this.deposit) * p.labor / this.totalLabor);
  }
  get totalBalance(): number { return this.owner + this.cash + this.supplier + this.wages; }
  frac(p: Pkg): number { return p.status === "DONE" ? 1 : Math.min(1, p.done / p.labor); }
  fracOf(k: PkgKind): number { const p = this.pkgs.find(q => q.kind === k); return p ? this.frac(p) : 0; }
  private emit(tick: number, type: string, reason?: string, a?: string, n?: number): void {
    this.sink.push({ tick, type, site: this.id, reason, a, n }); if (this.sink.length > 800) this.sink.shift();
  }
  private workWindow(m: number, dow: number): boolean {
    if (dow === 6) return false;
    if (dow === 5) return m >= 480 && m < 780;
    return m >= 480 && m < 1020 && !(m >= 720 && m < 780);
  }

  step(c: SimClock, wx: Weather, rng: Rng): void {
    const t = c.tick, m = c.minuteOfDay, dow = c.day % 7;
    this.justCompleted = false;
    if (t % 30 === 0 && this.status === "BUILDING") this.plan(t, rng);
    this.stepTrucks(t, wx);
    const win = this.workWindow(m, dow);
    this.stepCrew(m, dow, win);
    if (this.status === "BUILDING") this.construct(t, win, wx);
    this.stepInspector(t, m, dow, rng);
  }

  // Contractor: order materials for current (and next) package; pay supplier from contractor cash.
  private plan(t: number, rng: Rng): void {
    if (!this.excavatorOrdered && this.cash >= 6000) {
      this.cash -= 6000; this.supplier += 6000; this.excavatorOrdered = true;
      this.deliveries.push({ mats: {}, equip: "excavator", readyAt: t + 45 + rng.int(60) }); this.emit(t, "ORDER", undefined, "excavator", 6000);
    }
    const idx = this.pkgs.findIndex(p => p.status !== "DONE"); if (idx < 0) return;
    const targets = [idx]; if (this.pkgs[idx].done / this.pkgs[idx].labor >= 0.4 && idx + 1 < this.pkgs.length) targets.push(idx + 1);
    this.fundsBlocked = false;
    for (const ti of targets) {
      const p = this.pkgs[ti], rem = 1 - p.done / p.labor;
      const order: Partial<Record<Mat, number>> = {}; let cost = 0;
      for (const m of MATS) {
        const b = p.bom[m]; if (!b) continue;
        const sf = b * rem - (this.stock[m] + this.transit[m]);
        if (sf > 0.01) { const q = Math.ceil(sf * 100) / 100; order[m] = q; cost += q * PRICE[m]; }
      }
      if (cost <= 0) continue;
      if (this.cash >= cost) {
        this.cash -= cost; this.supplier += cost;
        for (const m of MATS) if (order[m]) this.transit[m] += order[m]!;
        this.deliveries.push({ mats: order, readyAt: t + 45 + rng.int(120) });
        this.emit(t, "ORDER", undefined, p.kind, Math.round(cost));
      } else if (ti === idx) this.fundsBlocked = true;
    }
  }

  private stepTrucks(t: number, wx: Weather): void {
    const sp = TRUCK_SPEED * (wx.cond === Wx.Heavy ? 0.5 : wx.cond === Wx.Rain ? 0.8 : 1);
    for (const tr of this.trucks) {
      switch (tr.s) {
        case 0: { const i = this.deliveries.findIndex(d => d.readyAt <= t); if (i >= 0) { tr.load = this.deliveries.splice(i, 1)[0]; tr.s = 1; tr.timer = 15; } break; }
        case 1: if (--tr.timer <= 0) { tr.s = 2; tr.dist = 0; } break;
        case 2: tr.dist += sp; if (tr.dist >= this.plen) { tr.dist = this.plen; tr.s = 3; tr.timer = 20; } break;
        case 3: if (--tr.timer <= 0) {
          const d = tr.load!;
          for (const m of MATS) { const q = d.mats[m]; if (q) { this.stock[m] += q; this.transit[m] = Math.max(0, this.transit[m] - q); } }
          if (d.equip === "excavator") this.equipment.excavator = true;
          this.emit(t, "DELIVERED", undefined, d.equip ?? Object.keys(d.mats).join(","));
          tr.s = 4; tr.load = null;
        } break;
        case 4: tr.dist -= sp; if (tr.dist <= 0) { tr.dist = 0; tr.s = 0; } break;
      }
      const [x, y, h] = pointAt(this.truckPath, this.segs, this.plen, tr.dist); tr.x = x; tr.y = y; tr.heading = tr.s === 4 ? h + Math.PI : h;
    }
  }

  private stepCrew(m: number, dow: number, win: boolean): void {
    const end = dow === 5 ? 780 : 1020;
    const lunch = dow !== 5 && m >= 720 && m < 780;
    for (const w of this.crew) {
      const want = this.status !== "COMPLETE" && dow !== 6 && m >= 450 + w.jit && m < end;
      const onSite = w.s === WState.Working || w.s === WState.Break || w.s === WState.Wait;
      const go = (tx: number, ty: number) => { w.tx = tx; w.ty = ty; w.path = pathBetween(w.x, w.y, tx, ty); w.pi.i = 0; };
      if (want && (w.s === WState.Home || w.s === WState.ToHome)) { w.s = WState.ToSite; go(this.lot.x + w.ox, this.lot.y + w.oy); }
      else if (!want && (onSite || w.s === WState.ToSite)) { w.s = WState.ToHome; go(w.hx, w.hy); }
      if (w.s === WState.ToSite || w.s === WState.ToHome) {
        if (moveAlong(w, w.path, w.pi, WORKER_SPEED)) { w.x = w.tx; w.y = w.ty; w.s = w.s === WState.ToSite ? WState.Wait : WState.Home; }
      }
      if (w.s === WState.Wait || w.s === WState.Break) w.s = lunch ? WState.Break : WState.Wait;
    }
    void win;
  }

  private construct(t: number, win: boolean, wx: Weather): void {
    const idx = this.pkgs.findIndex(p => p.status !== "DONE");
    if (idx < 0) { this.status = "INSPECTION"; this.emit(t, "WORK_FINISHED"); return; }
    const p = this.pkgs[idx];
    const present = this.crew.filter(w => w.s === WState.Wait || w.s === WState.Working);
    let reason: ReasonCode = "NONE"; let dprog = 0;
    if (!win) reason = "OFF_HOURS";
    else if (t < this.curingUntil) reason = "CURING";
    else if (wx.cond === Wx.Heavy || (p.rain && wx.cond >= Wx.Rain)) reason = "WEATHER_RAIN";
    else if (p.equip && !this.equipment.excavator) reason = "EQUIPMENT_MISSING";
    else if (present.length < p.minWorkers) reason = "NO_WORKERS";
    else {
      dprog = Math.min(Math.min(present.length, MAX_WORKERS) / 60, p.labor - p.done);
      const frac = dprog / p.labor; let short = false;
      for (const m of MATS) { const b = p.bom[m]; if (b && this.stock[m] < b * frac - 1e-6) short = true; }
      const wage = dprog * WAGE;
      if (short) reason = this.fundsBlocked ? "NO_FUNDS" : "MATERIAL_SHORTAGE";
      else if (this.cash < wage) reason = "NO_FUNDS";
      else {
        for (const m of MATS) { const b = p.bom[m]; if (b) this.stock[m] = Math.max(0, this.stock[m] - b * frac); }
        const prog = p.pay * dprog / p.labor; this.owner -= prog; this.cash += prog; // progress payment
        this.cash -= wage; this.wages += wage; this.workedHours += dprog;
        if (!p.started) { p.started = true; p.startTick = t; this.emit(t, "PKG_START", undefined, p.kind); }
        p.done += dprog;
      }
    }
    p.reason = reason;
    if (reason !== "NONE" && reason !== "OFF_HOURS" && reason !== "CURING") this.delayMinutes[reason] = (this.delayMinutes[reason] ?? 0) + 1;
    p.status = reason === "NONE" || reason === "OFF_HOURS" || reason === "CURING" ? "ACTIVE" : "BLOCKED";
    if (reason !== "OFF_HOURS" && reason !== "CURING") {
      const b: ReasonCode = reason;
      if (b !== p.lastBlock) {
        if (b === "NONE") this.emit(t, "PKG_RESUMED", undefined, p.kind); else this.emit(t, "PKG_BLOCKED", b, p.kind);
        p.lastBlock = b;
      }
    }
    for (const w of present) w.s = reason === "NONE" ? WState.Working : WState.Wait;
    if (p.done >= p.labor - 1e-9) {
      p.done = p.labor; p.status = "DONE"; p.doneTick = t; p.reason = "NONE";
      this.emit(t, "PKG_DONE", undefined, p.kind);
      if (p.pay) this.emit(t, "PAYMENT", undefined, p.kind, p.pay);
      if (p.curingMin) { this.curingUntil = t + p.curingMin; this.emit(t, "CURING_START", "CURING", p.kind); }
      if (p.kind === "EXCAVATE") { this.equipment.excavator = false; this.emit(t, "EQUIPMENT_LEAVES", undefined, "excavator"); }
    }
  }

  private stepInspector(t: number, m: number, dow: number, rng: Rng): void {
    const i = this.inspector;
    const go = (tx: number, ty: number) => { i.path = pathBetween(i.x, i.y, tx, ty); i.pi.i = 0; };
    if (i.s === 0 && this.status === "INSPECTION" && dow !== 6 && m >= 500 && m < 900) { i.s = 1; go(this.gate[0], this.gate[1]); this.emit(t, "INSPECTOR_DISPATCHED"); }
    else if (i.s === 1) { if (moveAlong(i, i.path, i.pi, WORKER_SPEED)) { i.s = 2; i.timer = 120; } }
    else if (i.s === 2) {
      if (--i.timer <= 0) {
        i.s = 3; go(TOWN_HALL.x, TOWN_HALL.y);
        if (rng.next() < 0.85) { this.status = "COMPLETE"; this.completedTick = t; this.justCompleted = true; this.emit(t, "INSPECTION_PASS"); }
        else {
          this.reworks++; this.status = "BUILDING";
          this.pkgs.push(mk("REWORK", 30, 2, false, false, { paint: 0.5, floorTile: 0.5 }));
          this.emit(t, "INSPECTION_FAIL", "INSPECTION_FAILED");
        }
      }
    } else if (i.s === 3) { if (moveAlong(i, i.path, i.pi, WORKER_SPEED)) i.s = 0; }
  }
}
