// Portable world snapshot (plain JSON) that works in both Node and the browser.
// The server sends it from /api/snapshot so a browser can start from the current
// world instead of replaying every tick since the beginning.
// Encoding keeps shared references (e.g. sites' event sink === world.events),
// typed arrays, Set/Map, undefined, NaN/Infinity/-0 and class prototypes.
import { Rng } from "@rw365/shared";
import { World } from "./world";
import { SimClock } from "./clock";
import { AgentStore } from "./agents";
import { Weather } from "./weather";
import { Site } from "./site";

export const PORTABLE_VERSION = 1;
// Explicit names (not constructor.name, which minifiers rename).
const CLASSES: [string, { prototype: object }][] = [["World", World], ["SimClock", SimClock], ["Rng", Rng], ["AgentStore", AgentStore], ["Weather", Weather], ["Site", Site]];
const TYPED: Record<string, any> = { Float32Array, Float64Array, Uint8Array, Uint16Array, Uint32Array, Int32Array };

type Node = { t: string; c?: string; v: any };
export type PortableSnapshot = { v: number; seed: number; tick: number; hash: string; nodes: Node[] };

export function encodeWorld(world: World): PortableSnapshot {
  const ids = new Map<object, number>(), nodes: Node[] = [];
  const val = (x: any): any => {
    if (x === undefined) return { u: 1 };
    if (typeof x === "number") return Number.isFinite(x) && !Object.is(x, -0) ? x : { n: String(Object.is(x, -0) ? "-0" : x) };
    if (x === null || typeof x !== "object") { if (typeof x === "function" || typeof x === "symbol" || typeof x === "bigint") throw new Error(`cannot encode ${typeof x}`); return x; }
    const known = ids.get(x); if (known !== undefined) return { r: known };
    const id = nodes.length; ids.set(x, id); const node: Node = { t: "", v: null }; nodes.push(node);
    if (Array.isArray(x)) { node.t = "a"; node.v = x.map(val); }
    else if (ArrayBuffer.isView(x)) { const name = Object.keys(TYPED).find(k => x instanceof TYPED[k]); if (!name) throw new Error("unsupported typed array"); node.t = "ta"; node.c = name; node.v = Array.from(x as any, val); }
    else if (x instanceof Set) { node.t = "s"; node.v = [...x].map(val); }
    else if (x instanceof Map) { node.t = "m"; node.v = [...x].map(([k, v]) => [val(k), val(v)]); }
    else {
      const proto = Object.getPrototypeOf(x), cls = CLASSES.find(([, C]) => C.prototype === proto);
      if (!cls && proto !== Object.prototype && proto !== null) throw new Error("unknown class in world state");
      node.t = "o"; if (cls) node.c = cls[0];
      const o: Record<string, any> = {}; for (const k of Object.keys(x)) o[k] = val(x[k]); node.v = o;
    }
    return { r: id };
  };
  const rootRef = val(world);
  if (!rootRef || rootRef.r !== 0) throw new Error("world must be the root");
  return { v: PORTABLE_VERSION, seed: world.seed, tick: world.clock.tick, hash: world.hash(), nodes };
}

export function decodeWorld(snap: PortableSnapshot): World {
  if (!snap || snap.v !== PORTABLE_VERSION || !Array.isArray(snap.nodes) || !snap.nodes.length) throw new Error("bad snapshot");
  const objs: any[] = snap.nodes.map(n => {
    if (n.t === "a") return [];
    if (n.t === "ta") { const T = TYPED[n.c!]; if (!T) throw new Error("bad typed array"); return new T(n.v.length); }
    if (n.t === "s") return new Set();
    if (n.t === "m") return new Map();
    if (n.t === "o") { const cls = n.c ? CLASSES.find(([name]) => name === n.c) : null; if (n.c && !cls) throw new Error("bad class"); return Object.create(cls ? cls[1].prototype : Object.prototype); }
    throw new Error("bad node");
  });
  const val = (x: any): any => {
    if (x === null || typeof x !== "object") return x;
    if ("r" in x) { const o = objs[x.r]; if (o === undefined) throw new Error("bad ref"); return o; }
    if ("u" in x) return undefined;
    if ("n" in x) return x.n === "-0" ? -0 : Number(x.n);
    throw new Error("bad value");
  };
  snap.nodes.forEach((n, i) => {
    const o = objs[i];
    if (n.t === "a") for (const e of n.v) o.push(val(e));
    else if (n.t === "ta") n.v.forEach((e: any, j: number) => { o[j] = val(e); });
    else if (n.t === "s") for (const e of n.v) o.add(val(e));
    else if (n.t === "m") for (const [k, v] of n.v) o.set(val(k), val(v));
    else for (const k of Object.keys(n.v)) o[k] = val(n.v[k]);
  });
  const w = objs[0] as World;
  if (!(w instanceof World) || w.seed !== snap.seed || w.clock.tick !== snap.tick || w.hash() !== snap.hash) throw new Error("snapshot hash check failed");
  return w;
}
