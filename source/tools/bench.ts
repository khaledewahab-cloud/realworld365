import { World } from "@rw365/sim-core";
for (const n of [500, 2000, 5000]) {
  const w = new World(1, n); w.step(120); // warm-up
  const ticks = 1440; const t0 = performance.now();
  w.step(ticks);
  const ms = performance.now() - t0;
  const per = ms / ticks;
  console.log(`${String(n).padStart(5)} agents: ${per.toFixed(3)} ms/tick  (${(60000 / per / 60).toFixed(0)}x sim speed headroom)  ${per < 20 ? "PASS <20ms" : "FAIL"}`);
}
const w = new World(1, 2000); const t0 = performance.now(); w.step(1440 * 30);
console.log(`catch-up: 2000 agents, 30 sim-days in ${(performance.now() - t0).toFixed(0)} ms`);
console.log(`mem: ${(process.memoryUsage().rss / 1048576).toFixed(0)} MB RSS`);
