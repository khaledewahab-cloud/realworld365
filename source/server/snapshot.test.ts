import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { World } from "@rw365/sim-core";
import { serializeWorld, deserializeWorld, saveSnapshot, loadSnapshot, catchUp } from "./snapshot";

const cfg = { seed: 20261206, epoch: 1796546000000, rate: 1 };
const DAY = 1440;

describe("world snapshot", () => {
  it("restore + step gives exactly the same world as a full replay", () => {
    const a = new World(cfg.seed, 150, 400); catchUp(a, 60 * DAY);
    const restored = deserializeWorld(serializeWorld(a, cfg), cfg);
    expect(restored.hash()).toBe(a.hash());
    catchUp(restored, 67 * DAY);
    const ref = new World(cfg.seed, 150, 400); catchUp(ref, 67 * DAY);
    expect(restored.hash()).toBe(ref.hash());
    expect(restored.events.length).toBe(ref.events.length);
  });

  it("rejects a snapshot from another world or a corrupt file", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rw-snap-"));
    const file = path.join(dir, "snapshot.bin");
    const w = new World(cfg.seed, 150, 400); catchUp(w, DAY);
    expect(saveSnapshot(file, w, cfg)).toBe(true);
    expect(loadSnapshot(file, cfg, 2 * DAY)?.clock.tick).toBe(DAY);
    expect(loadSnapshot(file, { ...cfg, seed: 1 }, 2 * DAY)).toBeNull();   // other seed
    expect(loadSnapshot(file, cfg, DAY - 1)).toBeNull();                    // ahead of server clock
    fs.writeFileSync(file, "garbage");
    expect(loadSnapshot(file, cfg, 2 * DAY)).toBeNull();                    // corrupt
    expect(loadSnapshot(path.join(dir, "missing.bin"), cfg, DAY)).toBeNull();
  });
});
