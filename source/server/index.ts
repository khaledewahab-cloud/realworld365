// REAL WORLD 365 — 24/7 server. Zero dependencies, zero AI tokens, RM0 to run on any always-on box.
// Authoritative world clock + headless simulation (same sim-core as the browser). State = seed + epoch (deterministic replay).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { World } from "@rw365/sim-core";

const root = path.resolve(import.meta.dirname, "..");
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

let world = new World(st.seed, 150, 400);
const catchUp = () => { const t0 = Date.now(); let t = serverTick(); while (world.clock.tick < t) world.step(Math.min(1440, t - world.clock.tick)); console.log(`[boot] replayed to tick ${world.clock.tick} in ${Date.now() - t0}ms`); };
catchUp();
setInterval(() => { const t = serverTick(); if (t > world.clock.tick) world.step(Math.min(t - world.clock.tick, 5000)); }, 1000);

const stats = () => ({ tick: world.clock.tick, day: world.clock.day + 1, hour: world.clock.hour, population: world.agents.active, houses: world.sites.filter((s: any) => s.status === "COMPLETE").length + 30, activeSites: world.sites.filter((s: any) => s.status !== "COMPLETE").length, treasury: world.treasury, hash: world.hash(), uptimeSec: Math.floor(process.uptime()), aiTokens: 0, cost: "RM0" });
const html = () => fs.readFileSync(path.join(root, "dist/index.html"));
http.createServer((req, res) => {
  const u = (req.url ?? "/").split("?")[0]; const cors = { "access-control-allow-origin": "*", "cache-control": "no-store" };
  if (u === "/api/state") { res.writeHead(200, { "content-type": "application/json", ...cors }); res.end(JSON.stringify({ seed: st.seed, tick: serverTick(), rate: st.rate, now: Date.now() })); }
  else if (u === "/api/stats") { res.writeHead(200, { "content-type": "application/json", ...cors }); res.end(JSON.stringify(stats())); }
  else if (u === "/healthz") { res.writeHead(200, cors); res.end("ok"); }
  else if (u === "/" || u === "/index.html") { try { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(html()); } catch { res.writeHead(500); res.end("dist/index.html missing: run npm run build:web"); } }
  else { res.writeHead(404); res.end("not found"); }
}).listen(PORT, () => console.log(`[rw365] http://localhost:${PORT}  seed=${st.seed} rate=${st.rate} tick/s`));
