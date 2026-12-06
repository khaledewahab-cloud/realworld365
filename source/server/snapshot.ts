// World snapshots: save the full simulation state so the server does not have
// to replay every tick since EPOCH on each boot. The sim is deterministic, so
// "restore snapshot + step" gives exactly the same world as "replay from 0"
// (checked by server/snapshot.test.ts and by the hash stored in the file).
import v8 from "node:v8";
import fs from "node:fs";
import { Rng } from "@rw365/shared";
import { World, SimClock, AgentStore, Weather, Site } from "@rw365/sim-core";

export const SNAPSHOT_VERSION = 1;
export type WorldConfig = { seed: number; epoch: number; rate: number };
type SnapshotFile = WorldConfig & { v: number; tick: number; hash: string; world: World };

export function serializeWorld(world: World, cfg: WorldConfig): Buffer {
  const snap: SnapshotFile = { v: SNAPSHOT_VERSION, seed: cfg.seed, epoch: cfg.epoch, rate: cfg.rate, tick: world.clock.tick, hash: world.hash(), world };
  return v8.serialize(snap);
}

export function deserializeWorld(buf: Buffer, cfg: WorldConfig): World {
  const s = v8.deserialize(buf) as SnapshotFile;
  if (!s || s.v !== SNAPSHOT_VERSION) throw new Error("snapshot version mismatch");
  if (s.seed !== cfg.seed || s.epoch !== cfg.epoch || s.rate !== cfg.rate) throw new Error("snapshot config mismatch");
  const w = s.world as any;
  // v8 keeps the data and shared references (e.g. sites' event sink === world.events)
  // but not class prototypes, so put the methods/getters back.
  Object.setPrototypeOf(w, World.prototype);
  Object.setPrototypeOf(w.clock, SimClock.prototype);
  Object.setPrototypeOf(w.rng, Rng.prototype);
  Object.setPrototypeOf(w.agents, AgentStore.prototype);
  Object.setPrototypeOf(w.weather, Weather.prototype);
  for (const site of w.sites) Object.setPrototypeOf(site, Site.prototype);
  if (w.sites.some((site: any) => site.sink !== w.events)) throw new Error("snapshot event log not shared");
  if (w.clock.tick !== s.tick || w.hash() !== s.hash) throw new Error("snapshot hash check failed");
  return w as World;
}

/** Atomic write (temp file + rename) so a crash never leaves a half-written snapshot. */
export function saveSnapshot(file: string, world: World, cfg: WorldConfig): boolean {
  try {
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, serializeWorld(world, cfg));
    fs.renameSync(tmp, file);
    return true;
  } catch (e) { console.warn(`[snapshot] save failed: ${(e as Error).message}`); return false; }
}

/** Returns null (and the caller replays from tick 0) if the file is missing, corrupt, from another world, or ahead of `maxTick`. */
export function loadSnapshot(file: string, cfg: WorldConfig, maxTick: number): World | null {
  try {
    if (!fs.existsSync(file)) return null;
    const w = deserializeWorld(fs.readFileSync(file), cfg);
    if (w.clock.tick > maxTick) throw new Error(`snapshot tick ${w.clock.tick} is ahead of target ${maxTick}`);
    return w;
  } catch (e) { console.warn(`[snapshot] ignored (${(e as Error).message}); replaying from tick 0`); return null; }
}

export function catchUp(world: World, target: number): void {
  while (world.clock.tick < target) world.step(Math.min(1440, target - world.clock.tick));
}
