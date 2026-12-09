const { chromium, devices } = require('playwright');
const files = ["orig","v1_high","v2_s50","v3_s25","v5_s15","v4_draco"];
(async () => {
  const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader","--ignore-gpu-blocklist"] });
  const out = [];
  for (const prof of ["desktop","phone"]) {
    const ctx = await b.newContext(prof === "phone" ? { ...devices["Pixel 7"] } : { viewport: { width: 1280, height: 720 } });
    for (const f of files) {
      const row = { prof, f };
      // load time with throttled network (fresh page, no cache)
      const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
      await cdp.send("Network.enable"); await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      const net = prof === "phone" ? { latency: 150, downloadThroughput: 1.6e6/8, uploadThroughput: 750e3/8 } : { latency: 20, downloadThroughput: 20e6/8, uploadThroughput: 5e6/8 };
      await p.goto("http://localhost:8765/index.html?f=" + f + ".glb&v=front&dpr=1");
      await cdp.send("Network.emulateNetworkConditions", { offline: false, ...net });
      const loads = [];
      for (let k = 0; k < 3; k++) {
        await p.goto("http://localhost:8765/index.html?f=" + f + ".glb&v=front&dpr=1");
        await p.waitForFunction(() => window.__res, null, { timeout: 120000 });
        loads.push(await p.evaluate(() => window.__res));
      }
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      const med = k => loads.map(x => x[k]).sort((a,b)=>a-b)[1];
      Object.assign(row, { bytes: loads[0].bytes, tri: loads[0].tri, fetchMs: med("fetchMs"), parseMs: med("parseMs"), firstFrameMs: med("firstFrameMs") });
      if (prof === "desktop") for (const v of ["front","close"]) {
        await p.goto(`http://localhost:8765/index.html?f=${f}.glb&v=${v}&dpr=2`); await p.waitForFunction(() => window.__res, null, { timeout: 60000 });
        await p.waitForTimeout(300); await p.screenshot({ path: `/tmp/harness/shot_${v}_${f}.png` });
      }
      // FPS: 16 copies, unthrottled
      await p.goto(`http://localhost:8765/index.html?f=${f}.glb&v=grid&n=16&fps=1&dpr=${prof==="phone"?2:1}`);
      await p.waitForFunction(() => window.__res && window.__res.fps !== undefined, null, { timeout: 60000 });
      const r = await p.evaluate(() => window.__res); row.fps16 = +r.fps.toFixed(1); row.tri16 = r.tri;
      out.push(row); console.log(JSON.stringify(row));
      await p.close();
    }
    await ctx.close();
  }
  require('fs').writeFileSync('/tmp/harness/results.json', JSON.stringify(out, null, 1));
  await b.close();
})();
