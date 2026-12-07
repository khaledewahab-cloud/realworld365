/* eslint-disable @typescript-eslint/no-explicit-any */
// Life layer part 2: emergency vehicles (fire truck on flood, ambulance on daily incident), elevated LRT line + station,
// wedding feast (kenduri kahwin) tent. Pure rendering, driven by sim clock; static parts are baked.
import { bakeInto } from "./bake";
declare const THREE: any;

export function initLife2(X: any) {
  const { scene, G, P, GRID, ROAD_W, WORLD, C, BASE, mat, addM, M } = X;
  const FROM = scene.children.length;
  const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  // ------------------------------------------------------------------ emergency vehicles
  const redL = new THREE.MeshBasicMaterial({ color: 0xff2020 }), blueL = new THREE.MeshBasicMaterial({ color: 0x2060ff });
  function rescueVan(body: number, stripe: number) {
    const g = new THREE.Group(), bm = mat(body, { roughness: 0.4, metalness: 0.3 });
    addM(G.boxGeo(2.5, 2.6, 6.4, 0), bm, 0, 0.7, 0, g); addM(G.boxGeo(2.52, 0.4, 6.42, 0), mat(stripe), 0, 1.5, 0, g, false); addM(G.boxGeo(2.3, 1.0, 0.1, 0, false), M.glass, 0, 2.3, 3.2, g, false);
    addM(G.boxGeo(0.7, 0.22, 0.4, 0), redL, -0.55, 3.4, 2.2, g, false); addM(G.boxGeo(0.7, 0.22, 0.4, 0), blueL, 0.55, 3.4, 2.2, g, false);
    for (const sx of [-1, 1]) for (const z of [-2.1, 2.1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12), M.tyre); w.rotation.z = Math.PI / 2; w.position.set(sx * 1.1, 0.55, z); g.add(w); }
    return g;
  }
  const veh = [{ o: rescueVan(0xc8201a, 0xf4f4f0), kind: "fire" }, { o: rescueVan(0xf2f2f0, 0xd02a22), kind: "amb" }];
  veh.forEach(v => { bakeInto(v.o, 0, 1e9); v.o.userData.keep = true; v.o.visible = false; scene.add(v.o); });
  const job = { v: null as any, line: 0, x: -190, tx: 0, st: 0, t: 0 }; let floodSeen = false, lastDayAmb = -1;
  function dispatch(kind: string, day: number, sirenFn: () => void) {
    if (job.v) return; job.v = veh.find(v => v.kind === kind); job.line = GRID[1 + (day % 3)] - C; job.x = -WORLD / 2 + 6; job.tx = -90 + ((day * 37) % 180); job.st = 0; job.t = 0; job.v.o.visible = true; sirenFn();
  }
  function updateVeh(dt: number, tsec: number, a: any) {
    if (a.flood > 0.5 && !floodSeen) { floodSeen = true; dispatch("fire", a.day, a.sirenFn); } if (a.flood < 0.1) floodSeen = false;
    if (a.mf > 600 && a.mf < 960 && a.day !== lastDayAmb && ((a.day * 2654435761) >>> 0) % 100 < 40) { lastDayAmb = a.day; dispatch("amb", a.day, a.sirenFn); }
    const f = job.v; if (!f) return; const blink = Math.floor(tsec * 6) % 2 === 0; redL.color.setHex(blink ? 0xff2020 : 0x300808); blueL.color.setHex(blink ? 0x0a1840 : 0x2060ff);
    if (job.st === 0) { job.x += 16 * dt; if (job.x >= job.tx) { job.st = 1; job.t = 9; } } else if (job.st === 1) { job.t -= dt; if (job.t <= 0) job.st = 2; } else { job.x -= 16 * dt; if (job.x <= -WORLD / 2 + 4) { f.o.visible = false; job.v = null; return; } }
    f.o.position.set(job.x, BASE - 0.08, job.line + (job.st === 2 ? 1 : -1) * ROAD_W * 0.23); f.o.rotation.y = job.st === 2 ? -Math.PI / 2 : Math.PI / 2;
  }

  // ------------------------------------------------------------------ elevated LRT: viaduct, station, 3-car train
  const LZ = -176, LH = 8.5, concrete = mat(0x9a9a94, { roughness: 1 });
  { const g = new THREE.Group(); g.position.set(0, BASE, LZ); scene.add(g); g.userData.keep = true; g.userData.bendVerts = true;
    addM(G.boxGeo(WORLD - 6, 0.9, 5.2, 0, true, 4), concrete, 0, LH - 0.9, 0, g); addM(G.boxGeo(WORLD - 6, 0.12, 0.14, 0, false, 4), M.steel, 0, LH + 0.02, -0.9, g, false); addM(G.boxGeo(WORLD - 6, 0.12, 0.14, 0, false, 4), M.steel, 0, LH + 0.02, 0.9, g, false);
    for (let x = -WORLD / 2 + 8; x < WORLD / 2 - 4; x += 20) addM(G.boxGeo(1.4, LH - 0.9, 1.6, 0), concrete, x, 0, 0, g);
    addM(G.boxGeo(34, 0.4, 7.5, 0), mat(0xd9d9d2), 0, LH + 0.1, 0, g); addM(G.boxGeo(36, 0.3, 9, 0), mat(0x2a6fdb), 0, LH + 3.6, 0, g, false); for (const sx of [-15, -5, 5, 15]) for (const sz of [-3.2, 3.2]) addM(G.cyl(0.12, 3.5, 6), M.steel, sx, LH + 0.3, sz, g, false);
    addM(G.boxGeo(7, 3.0, 0.2, 0, false), G.toTex ? new THREE.MeshStandardMaterial({ map: G.toTex(G.signCanvas("STESEN LRT", "#14416f")) }) : mat(0x14416f), 0, LH + 1.6, -3.4, g, false);
    bakeInto(g, 0, 1e9); }
  function trainCar() { const g = new THREE.Group(); addM(G.boxGeo(2.9, 3.0, 11, 0), mat(0xe8eaee, { roughness: 0.35, metalness: 0.3 }), 0, 0, 0, g); addM(G.boxGeo(2.92, 0.5, 11.02, 0), mat(0x2a6fdb), 0, 0.4, 0, g, false); addM(G.boxGeo(2.94, 1.0, 10, 0, false), M.glass, 0, 1.5, 0, g, false); return g; }
  const train = new THREE.Group(); for (let k = 0; k < 3; k++) { const c = trainCar(); c.position.z = (k - 1) * 11.2; train.add(c); } bakeInto(train, 0, 1e9); train.userData.keep = true; train.position.set(-190, BASE + LH + 1.5, LZ); train.rotation.y = Math.PI / 2; scene.add(train);
  const KF: [number, number][] = [[0, -200], [30, 0], [36, 0], [66, 200], [74, 200], [104, 0], [110, 0], [140, -200], [150, -200]];
  function updateTrain(tsec: number, run: boolean) { const u = tsec % 150; let x = -200; for (let i = 1; i < KF.length; i++) if (u <= KF[i][0]) { const [t0, x0] = KF[i - 1], [t1, x1] = KF[i], k = (u - t0) / (t1 - t0 || 1); x = lerp(x0, x1, x0 === x1 ? 0 : k * k * (3 - 2 * k)); break; } train.position.x = x; train.visible = run; train.rotation.y = (u > 36 && u < 74) ? Math.PI / 2 : (u > 110 ? -Math.PI / 2 : (u > 74 ? -Math.PI / 2 : Math.PI / 2)); }

  // ------------------------------------------------------------------ kenduri kahwin tent
  const kd = new THREE.Group(); { const [x, z] = P(326, 36); kd.position.set(x, BASE, z); scene.add(kd); kd.userData.keep = true;
    const top = mat(0xf6f1e4, { roughness: 0.9, side: THREE.DoubleSide }); addM(G.boxGeo(20, 0.15, 12, 0), top, 0, 3.4, 0, kd, false); addM(G.gableGeo(20, 12, 1.6, 0.2), top, 0, 3.45, 0, kd, false);
    for (const sx of [-9.6, 9.6]) for (const sz of [-5.6, 5.6]) addM(G.cyl(0.08, 3.4, 6), M.steel, sx, 0, sz, kd, false);
    for (let i = 0; i < 6; i++) { const tx = -7 + (i % 3) * 7, tz = i < 3 ? -2.4 : 2.4; addM(G.boxGeo(2.2, 0.08, 1.2, 0), mat(0xf8f4f0), tx, 0.75, tz, kd, false); for (const c of [-1.6, 1.6]) addM(G.boxGeo(0.5, 0.5, 0.5, 0), mat(0xc8a8d8), tx + c, 0, tz, kd, false); }
    addM(G.boxGeo(4, 0.6, 2.2, 0), mat(0xd4a24a), 0, 0, -5.4, kd, false); addM(G.boxGeo(3, 2.6, 0.2, 0), mat(0xe8b4c8), 0, 0.6, -6.1, kd, false);
    bakeInto(kd, 0, 1e9); kd.visible = false; }

  function update(dt: number, tsec: number, a: any) { updateVeh(dt, tsec, a); updateTrain(tsec, a.flood < 0.7); kd.visible = !!a.kenduri; }
  bakeInto(scene, FROM);
  return { update };
}
