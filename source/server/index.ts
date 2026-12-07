// REAL WORLD 365 — 24/7 server. Zero dependencies, zero AI tokens, RM0 to run on any always-on box.
// Authoritative world clock + headless simulation (same sim-core as the browser). State = seed + epoch (deterministic replay).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { World, encodeWorld } from "@rw365/sim-core";
import zlib from "node:zlib";
import { loadSnapshot, saveSnapshot, catchUp as catchUpTo } from "./snapshot";

// Works both from source (source/server/index.ts -> HTML in source/dist/) and as the
// bundled server.mjs next to index.html at the repo root (see tools/build-server.ts).
const here = import.meta.dirname;
const root = fs.existsSync(path.join(here, "index.html")) ? here : path.resolve(here, "..");
const DATA = process.env.DATA_DIR ?? path.join(root, "data");
const PORT = Number(process.env.PORT ?? 8080);
const RATE = Number(process.env.TICKS_PER_SEC ?? 1);              // 1 tick = 1 sim minute -> 1 sim day = 24 real minutes
fs.mkdirSync(DATA, { recursive: true });
const FILE = path.join(DATA, "state.json");
type St = { seed: number; epoch: number; rate: number };
let st: St;
// World = pure function of (seed, epoch, rate): hosts with ephemeral disks (e.g. Render free) set SEED + EPOCH_MS env vars and the world survives restarts/sleep.
if (process.env.EPOCH_MS) st = { seed: Number(process.env.SEED ?? 20261206), epoch: Number(process.env.EPOCH_MS), rate: RATE };
else try { st = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { st = { seed: 20261206, epoch: Date.now(), rate: RATE }; fs.writeFileSync(FILE, JSON.stringify(st)); }
const serverTick = () => Math.floor(((Date.now() - st.epoch) / 1000) * st.rate);

// Snapshot: boot from the last saved state instead of replaying every tick since EPOCH.
const SNAP_FILE = process.env.SNAPSHOT_FILE ?? path.join(DATA, "snapshot.bin");
const SNAP_EVERY = Number(process.env.SNAPSHOT_EVERY_TICKS ?? 3600);   // ~1 real hour at rate 1
let world: World;
const HEALTH_MAX_LAG = Number(process.env.HEALTH_MAX_LAG_TICKS ?? 600);   // 10 sim-minutes behind at rate 1 = unhealthy
const catchUp = () => {
  const t0 = Date.now(), target = serverTick();
  const snap = loadSnapshot(SNAP_FILE, st, target);
  world = snap ?? new World(st.seed, 150, 400);
  const from = world.clock.tick;
  catchUpTo(world, target);
  console.log(`[boot] ${from ? `snapshot tick ${from} -> ` : "replayed to "}tick ${world.clock.tick} in ${Date.now() - t0}ms`);
};
catchUp();
// `--snapshot-only`: replay to now, write the snapshot and exit (used at Docker build time).
if (process.argv.includes("--snapshot-only")) {
  const ok = saveSnapshot(SNAP_FILE, world!, st);
  console.log(`[snapshot] ${ok ? "wrote" : "FAILED"} ${SNAP_FILE} at tick ${world!.clock.tick}`);
  process.exit(ok ? 0 : 1);
}
let lastSnap = world!.clock.tick;
setInterval(() => {
  const t = serverTick(); if (t > world.clock.tick) world.step(Math.min(t - world.clock.tick, 5000));
  if (world.clock.tick - lastSnap >= SNAP_EVERY && saveSnapshot(SNAP_FILE, world, st)) lastSnap = world.clock.tick;
}, 1000);
for (const sig of ["SIGTERM", "SIGINT"] as const) process.on(sig, () => { saveSnapshot(SNAP_FILE, world, st); process.exit(0); });

const stats = () => ({ tick: world.clock.tick, day: world.clock.day + 1, hour: world.clock.hour, population: world.agents.active, houses: world.sites.filter((s: any) => s.status === "COMPLETE").length + 30, activeSites: world.sites.filter((s: any) => s.status !== "COMPLETE").length, treasury: world.treasury, hash: world.hash(), uptimeSec: Math.floor(process.uptime()), aiTokens: 0, cost: "RM0" });
// Portable snapshot for browsers (JSON, gzip ~35 KB): lets a visitor start from the
// current world instead of replaying every tick. Rebuilt at most once a minute.
let snapCache: { at: number; json: Buffer; gz: Buffer } | null = null;
const portable = () => {
  if (!snapCache || Date.now() - snapCache.at > 60_000) { const json = Buffer.from(JSON.stringify(encodeWorld(world))); snapCache = { at: Date.now(), json, gz: zlib.gzipSync(json) }; }
  return snapCache;
};
const html = () => { const f = path.join(root, "index.html"); return fs.readFileSync(fs.existsSync(f) ? f : path.join(root, "dist/index.html")); };
http.createServer((req, res) => {
  const u = (req.url ?? "/").split("?")[0]; const cors = { "access-control-allow-origin": "*", "cache-control": "no-store" };
  if (u === "/api/state") { res.writeHead(200, { "content-type": "application/json", ...cors }); res.end(JSON.stringify({ seed: st.seed, tick: serverTick(), rate: st.rate, now: Date.now() })); }
  else if (u === "/api/snapshot") {
    try { const p = portable(), gz = /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));
      res.writeHead(200, { "content-type": "application/json", ...cors, ...(gz ? { "content-encoding": "gzip" } : {}), vary: "accept-encoding" }); res.end(gz ? p.gz : p.json); }
    catch (e) { console.warn(`[snapshot] /api/snapshot failed: ${(e as Error).message}`); res.writeHead(500, cors); res.end("snapshot unavailable"); }
  }
  else if (u === "/api/stats") { res.writeHead(200, { "content-type": "application/json", ...cors }); res.end(JSON.stringify(stats())); }
  // Health: 200 "ok" while the simulation keeps up with the clock; 503 if it is stuck
  // or far behind (HEALTH_MAX_LAG_TICKS), so Render restarts it and the monitor alerts.
  else if (u === "/healthz") { const lag = serverTick() - world.clock.tick; const ok = lag <= HEALTH_MAX_LAG; res.writeHead(ok ? 200 : 503, cors); res.end(ok ? "ok" : `lagging ${lag} ticks`); }
  // 3D models (.glb) and their manifest. Names are whitelisted, so no path traversal.
  else if (/^\/models\/[a-z0-9_-]+\.(glb|json)$/.test(u)) {
    const f = [path.join(root, u), path.join(root, "..", u)].find(x => fs.existsSync(x));
    if (!f) { res.writeHead(404, cors); res.end("not found"); }
    else { res.writeHead(200, { "content-type": u.endsWith(".glb") ? "model/gltf-binary" : "application/json", "access-control-allow-origin": "*", "cache-control": u.endsWith(".json") ? "no-cache" : "public, max-age=86400" }); fs.createReadStream(f).pipe(res); }
  }
  else if (u === "/" || u === "/index.html") { try { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(html()); } catch { res.writeHead(500); res.end("dist/index.html missing: run npm run build:web"); } }
  else { res.writeHead(404); res.end("not found"); }
}).listen(PORT, () => console.log(`[rw365] http://localhost:${PORT}  seed=${st.seed} rate=${st.rate} tick/s`));
