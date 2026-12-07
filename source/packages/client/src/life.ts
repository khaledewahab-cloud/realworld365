/* eslint-disable @typescript-eslint/no-explicit-any */
// "Life layer": everything that makes the town feel alive but never touches simulation state.
// Ambient pedestrians (school/surau/clinic/park/market), night market, traffic lights + buses + bus stops, flash flood,
// festivals, kampung cluster with chickens, procedural sound (WebAudio, zero cost), economy graphs. Pure rendering.
import { bakeInto } from "./bake";
import { initLife2 } from "./life2";
declare const THREE: any;

export function initLife(X: any) {
  const { scene, M, G, P, GRID, ROAD_W, WORLD, C, BASE, mat, addM, rnd } = X;
  const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const put = (x: number, z: number) => { const [px, pz] = P(x, z); const g = new THREE.Group(); g.position.set(px, BASE, pz); scene.add(g); return g; };
  const W = () => X.world();
  const shared = { flood: 0 }, FROM = scene.children.length;

  // ------------------------------------------------------------------ flash flood (visual only; roads fill when heavy rain persists)
  const floodMat = new THREE.MeshStandardMaterial({ color: 0x7a6a4a, roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 });
  const floodMeshes: any[] = [];
  for (const gv of GRID) for (const horiz of [true, false]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(WORLD, ROAD_W + 1.5, 160, 1), floodMat); m.userData.bendVerts = true; m.rotation.x = -Math.PI / 2; if (!horiz) m.rotation.z = Math.PI / 2; m.position.set(horiz ? 0 : gv - C, 0.12, horiz ? gv - C : 0); m.renderOrder = 3; m.visible = false; m.userData.keep = true; scene.add(m); floodMeshes.push(m); }
  let lastTick = 0;

  // ------------------------------------------------------------------ traffic lights, bus stops, buses
  const lampH = new THREE.MeshBasicMaterial({ color: 0x22dd55 }), lampV = new THREE.MeshBasicMaterial({ color: 0xee2222 });
  for (const gx of GRID) for (const gz of GRID) {
    const px = gx - C + ROAD_W / 2 + 1.0, pz = gz - C + ROAD_W / 2 + 1.0;
    addM(G.cyl(0.1, 5.2, 8), M.steel, px, 0, pz, scene); addM(G.boxGeo(0.45, 1.3, 0.35, 0), mat(0x1c1e21), px, 5.0, pz, scene, false);
    addM(G.boxGeo(0.3, 0.3, 0.1, 0, false), lampH, px - 0.1, 5.2, pz - 0.2, scene, false); addM(G.boxGeo(0.1, 0.3, 0.3, 0, false), lampV, px - 0.2, 4.8, pz - 0.1, scene, false);
  }
  const PER = 16, phaseOf = (t: number) => { const u = t % PER; return u < 6.5 ? 0 : u < 8 ? 2 : u < 14.5 ? 1 : 3; };   // 0 H-green, 1 V-green, 2/3 all-red
  const crossAt = GRID.map((g: number) => g - C);
  /** true if a vehicle on this axis must hold (red light just ahead, or flooded road). */
  function blocked(horiz: boolean, s: number, dir: number, tsec: number) {
    if (shared.flood > 0.7) return true;
    const ph = phaseOf(tsec), green = horiz ? ph === 0 : ph === 1; if (green) return false;
    for (const gx of crossAt) { const d = dir > 0 ? gx - s : s - gx; if (d > ROAD_W / 2 + 0.5 && d < ROAD_W / 2 + 9) return true; }
    return false;
  }
  // bus stop shelters
  const stops: { horiz: boolean; line: number; at: number }[] = [{ horiz: true, line: GRID[1] - C, at: -110 }, { horiz: true, line: GRID[1] - C, at: 60 }, { horiz: false, line: GRID[2] - C, at: 90 }, { horiz: false, line: GRID[2] - C, at: -80 }];
  for (const st of stops) { const x = st.horiz ? st.at : st.line + ROAD_W / 2 + 2.6, z = st.horiz ? st.line + ROAD_W / 2 + 2.6 : st.at, g = new THREE.Group(); g.position.set(x, BASE - 0.05, z); g.rotation.y = st.horiz ? 0 : Math.PI / 2; scene.add(g);
    addM(G.boxGeo(4.2, 0.14, 1.9, 0), mat(0x2a6fdb), 0, 2.5, 0, g); for (const sx of [-1.9, 1.9]) addM(G.cyl(0.06, 2.5, 6), M.steel, sx, 0, -0.7, g); addM(G.boxGeo(3.6, 1.6, 0.06, 0, false), M.glass, 0, 1.5, -0.8, g, false); addM(G.boxGeo(2.2, 0.12, 0.5, 0), M.wood, 0, 0.5, -0.5, g); addM(G.boxGeo(0.6, 1.4, 0.06, 0, false), mat(0x1f4e9c), 2.4, 1.6, 0, g, false); }
  function busObj(color: number) {
    const g = new THREE.Group(), body = mat(color, { roughness: 0.35, metalness: 0.4 }), dark = new THREE.MeshStandardMaterial({ color: 0x1d2a33, roughness: 0.05, metalness: 0.8 });
    addM(G.boxGeo(2.6, 3.0, 10.5, 0), body, 0, 0.5, 0, g); addM(G.boxGeo(2.62, 0.5, 10.52, 0), mat(0xf4f4f0), 0, 1.0, 0, g, false); addM(G.boxGeo(2.64, 1.1, 9.0, 0, false), dark, 0, 2.5, -0.2, g, false); addM(G.boxGeo(2.4, 1.2, 0.1, 0, false), dark, 0, 2.5, 5.27, g, false);
    for (const sx of [-1, 1]) for (const z of [-3.2, 3.2]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 14), M.tyre); w.rotation.z = Math.PI / 2; w.position.set(sx * 1.2, 0.5, z); g.add(w); }
    for (const sx of [-0.8, 0.8]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.06), G.CAR_LIGHTS.head); h.position.set(sx, 1.0, 5.27); g.add(h); const t = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.06), G.CAR_LIGHTS.tail); t.position.set(sx, 1.1, -5.27); g.add(t); }
    return g;
  }
  const buses = [{ o: busObj(0x1f5fa8), st: stops[0], stops: [-110, 60], dir: -1, s: -190, dwell: 0, lastStop: -1, v: 6 }, { o: busObj(0xc0392b), st: stops[2], stops: [90, -80], dir: 1, s: 160, dwell: 0, lastStop: -1, v: 5.5 }];
  buses.forEach(b => { bakeInto(b.o, 0, 1e9); b.o.userData.keep = true; scene.add(b.o); });
  function updateBuses(dt: number, tsec: number, run: boolean) {
    for (const b of buses) { const horiz = b.st.horiz, line = b.st.line, lane = -b.dir * ROAD_W * 0.23;   // left-hand traffic
      if (run) { if (b.dwell > 0) b.dwell -= dt; else if (!blocked(horiz, b.s, b.dir, tsec)) { b.s += b.v * b.dir * Math.min(dt, 0.1); const half = WORLD / 2 - 6; if (b.s > half) b.s = -half; if (b.s < -half) b.s = half;
        b.stops.forEach((sp, k) => { if (Math.abs(b.s - sp) < 0.5 && b.lastStop !== k) { b.dwell = 5; b.lastStop = k; } if (Math.abs(b.s - sp) > 4 && b.lastStop === k) b.lastStop = -1; }); } }
      if (horiz) { b.o.position.set(b.s, BASE - 0.08, line + lane); b.o.rotation.y = b.dir > 0 ? Math.PI / 2 : -Math.PI / 2; } else { b.o.position.set(line - lane, BASE - 0.08, b.s); b.o.rotation.y = b.dir > 0 ? 0 : Math.PI; } }
  }

  // ------------------------------------------------------------------ night market (pasar malam): stalls, bulbs, crowd
  const mk = put(372, 125), bulb = new THREE.MeshStandardMaterial({ color: 0xfff1b0, emissive: 0xffd36b, emissiveIntensity: 0.2 });
  { const cols = [0xd8453a, 0x2f6db5, 0xe0b441, 0x3b9a5a, 0xc96aa0, 0xe58a3a]; const rr = rnd(606);
    addM(G.boxGeo(18, 0.05, 56, 0), mat(0x6d6a62, { roughness: 1 }), 0, 0, 0, mk, false).castShadow = false;
    for (let i = 0; i < 7; i++) for (const sd of [-1, 1]) { const z = -24 + i * 8, x = sd * 6.2, st = new THREE.Group(); st.position.set(x, 0, z); st.rotation.y = sd > 0 ? -Math.PI / 2 : Math.PI / 2; mk.add(st);
      addM(G.boxGeo(3.2, 0.95, 1.2, 0), M.wood, 0, 0, 0, st); const c = cols[Math.floor(rr() * cols.length)]; const can = addM(G.boxGeo(3.8, 0.1, 2.6, 0), mat(c, { roughness: 0.8, side: THREE.DoubleSide }), 0, 2.5, 0.3, st); can.rotation.x = 0.18;
      for (const px of [-1.7, 1.7]) addM(G.cyl(0.05, 2.6, 6), M.steel, px, 0, 1.2, st); for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), bulb); b.position.set(-1.5 + k * 0.75, 2.3, 1.4); st.add(b); }
      for (let k = 0; k < 5; k++) addM(G.boxGeo(0.4, 0.25, 0.4, 0), mat([0xe8c26a, 0xd8453a, 0x7a9a3a, 0xf0d8a8][Math.floor(rr() * 4)]), -1.2 + k * 0.6, 0.95, 0, st, false); } }
  // ------------------------------------------------------------------ kampung cluster + chickens + banana
  const kg: any[] = [], chickens: { o: any; x: number; z: number; a: number; t: number }[] = [];
  { const [dx, dz] = P(374, 280); addM(G.boxGeo(34, 0.05, 44, 0), mat(0x7a6040, { roughness: 1 }), dx, 0.0, dz, scene, false).castShadow = false;
    const hr = rnd(4040), pos: [number, number][] = [[364, 262], [382, 264], [363, 280], [383, 282], [365, 298], [382, 299]];
    pos.forEach(([sx, sy], i) => { const g = put(sx, sy); g.rotation.y = (i % 2 ? -1 : 1) * (0.1 + hr() * 0.25); X.buildHouseVariant(g, 1, 11, 9, 4.5, hr, 0xe8d8b5, 900 + i); kg.push(g); });
    const leafM = new THREE.MeshStandardMaterial({ color: 0x4f8a2e, side: THREE.DoubleSide, roughness: 0.8 }), trunkM = mat(0x6f9a46);
    for (let i = 0; i < 9; i++) { const g = put(358 + hr() * 34, 258 + hr() * 46); addM(G.cyl(0.11, 2.4, 8), trunkM, 0, 0, 0, g); for (let k = 0; k < 7; k++) { const lf = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 3.0), leafM); const a = k / 7 * 6.283; lf.position.set(Math.cos(a) * 0.8, 2.3, Math.sin(a) * 0.8); lf.rotation.set(0, -a + Math.PI / 2, 0); lf.rotateX(-1.0); g.add(lf); } }
    const bodyM = [mat(0xf2efe6), mat(0xb5733a), mat(0x3a2a20)], beakM = mat(0xe8a02a), combM = mat(0xc82a2a);
    for (let i = 0; i < 10; i++) { const o = new THREE.Group(), bm = bodyM[i % 3], body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), bm); body.scale.set(1, 0.85, 1.35); body.position.y = 0.3; o.add(body); const hd = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), bm); hd.position.set(0, 0.55, 0.28); o.add(hd); const bk = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 5), beakM); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.54, 0.4); o.add(bk); const cb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.1), combM); cb.position.set(0, 0.65, 0.28); o.add(cb); const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.2), bm); tl.position.set(0, 0.45, -0.32); tl.rotation.x = -0.5; o.add(tl); const [px, pz] = P(374, 280); o.castShadow = true; o.userData.keep = true; scene.add(o); chickens.push({ o, x: px + (hr() - 0.5) * 24, z: pz + (hr() - 0.5) * 34, a: hr() * 6, t: hr() * 5 }); } }

  // ------------------------------------------------------------------ festivals (calendar of the simulated town: 30-day cycle)
  const fest = { raya: new THREE.Group(), cny: new THREE.Group(), merdeka: new THREE.Group() }; Object.values(fest).forEach((g: any) => { g.visible = false; g.userData.keep = true; scene.add(g); });
  const lines: [number, number, boolean][] = []; for (const gv of GRID) { lines.push([gv - C + ROAD_W / 2 + 2.2, 0, true]); }
  { const dm = new THREE.Object3D(), col = new THREE.Color(); const cnt = (n: number) => n;
    const n1 = lines.length * 80, rayaM = new THREE.MeshBasicMaterial({ color: 0xffffff }), ray = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), rayaM, n1); const pal = [0xff3b3b, 0xffd23b, 0x3bff6a, 0x3bb8ff, 0xff6bf0, 0xffffff]; let k = 0;
    for (const [gz] of lines) for (let i = 0; i < 80; i++) { const x = -190 + i * 4.8; dm.position.set(x, 7.9 - Math.sin(i * Math.PI / 1) * 0.0 - 0.35 * Math.abs(Math.sin(i * 0.65)), gz); dm.scale.setScalar(1); dm.updateMatrix(); ray.setMatrixAt(k, dm.matrix); ray.setColorAt(k, col.set(pal[(i + k) % pal.length])); k++; }
    ray.frustumCulled = false; fest.raya.add(ray); (fest.raya as any).mat = rayaM;
    const n2 = lines.length * 20, cnyM = new THREE.MeshBasicMaterial({ color: 0xe0201c }), cny = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 10, 8), cnyM, n2); k = 0;
    for (const [gz] of lines) for (let i = 0; i < 20; i++) { dm.position.set(-190 + i * 20, 7.2, gz); dm.scale.set(1, 1.2, 1); dm.updateMatrix(); cny.setMatrixAt(k++, dm.matrix); } cny.frustumCulled = false; fest.cny.add(cny); (fest.cny as any).mat = cnyM;
    const flagCols = [0xcc1f2e, 0xffffff, 0x1b3f8f, 0xf2c200], n3 = lines.length * 30, flM = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.8 }), fl = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.2, 0.8), flM, n3); k = 0;
    for (const [gz] of lines) for (let i = 0; i < 30; i++) { dm.position.set(-190 + i * 12.8, 7.5, gz + 0.1); dm.scale.setScalar(1); dm.updateMatrix(); fl.setMatrixAt(k, dm.matrix); fl.setColorAt(k, col.set(flagCols[(i + k) % 4]).convertSRGBToLinear()); k++; } fl.frustumCulled = false; fest.merdeka.add(fl); void cnt; }
  const badge = document.createElement("div"); badge.className = "hud"; badge.id = "badge"; badge.style.cssText = "position:fixed;top:96px;left:50%;transform:translateX(-50%);padding:3px 12px;border-radius:14px;background:rgba(10,16,30,.72);color:#fff;font:12px system-ui;display:none;pointer-events:none;z-index:5;border:1px solid rgba(255,255,255,.18)"; document.body.appendChild(badge);

  // ------------------------------------------------------------------ ambient pedestrians (school/surau/clinic/park/market)
  const houses = X.getLots().filter((l: any) => l.kind === "house"), N_A = X.N_A, OFF_A = X.OFF_A;
  const DEST = { school: [28, 207], field: [28, 222], surau: [372, 36], clinic: [28, 379], park: [372, 200], market: [372, 125], kenduri: [326, 36] } as Record<string, number[]>;
  const homeOf = (i: number) => { const l = houses[(i * 37 + 11) % houses.length]; return [l.x + ((i * 7) % 5) - 2, l.y + 6]; };
  const wander = (cx: number, cy: number, rx: number, ry: number, i: number, t: number) => [cx + Math.sin(t * 0.15 * (1 + (i % 3) * 0.3) + i * 2.1) * rx, cy + Math.cos(t * 0.12 * (1 + (i % 2) * 0.4) + i * 1.3) * ry];
  const seg = (a: number[], b: number[], p: number) => [lerp(a[0], b[0], p), lerp(a[1], b[1], p), Math.atan2(b[1] - a[1], b[0] - a[0])];
  /** returns [simX, simY, heading, walking] or null when the person is indoors / not out. */
  function pedState(i: number, mf: number, dow: number, rain: number, tsec: number): number[] | null {
    const h = homeOf(i);
    const trip = (dest: number[], t0: number, dur: number, stay: number): number[] | null => {   // go (dur), stay (stay>0 => visible wander at dest), return (dur)
      if (mf < t0) return null; if (mf < t0 + dur) { const s = seg(h, dest, (mf - t0) / dur); return [s[0], s[1], s[2], 1]; }
      if (mf < t0 + dur + stay) return null; if (mf < t0 + 2 * dur + stay) { const s = seg(dest, h, (mf - t0 - dur - stay) / dur); return [s[0], s[1], s[2], 1]; } return null; };
    const wnd = (c: number[], r: number[], t: number) => { const a = wander(c[0], c[1], r[0], r[1], i, t), b = wander(c[0], c[1], r[0], r[1], i, t + 0.4); return [a[0], a[1], Math.atan2(b[1] - a[1], b[0] - a[0]), 1]; };
    if (i < 40) { // pupils (Mon–Fri)
      if (dow >= 5) return null; const off = (i % 10) * 2, a = 400 + off, rec = mf >= 600 && mf < 630;
      if (mf >= a && mf < a + 25) { const s = seg(h, DEST.school, (mf - a) / 25); return [s[0], s[1], s[2], 1]; }
      if (rec && rain < 0.2) return wnd(DEST.field, [12, 6], tsec);
      const b = 780 + off; if (mf >= b && mf < b + 25) { const s = seg(DEST.school, h, (mf - b) / 25); return [s[0], s[1], s[2], 1]; } return null; }
    if (i < 58) { if (dow !== 4) return null; const t0 = 770 + (i % 6) * 2, dur = 14; return trip(DEST.surau, t0, dur, 55); }          // Friday prayers
    if (i < 70) { if (dow === 6) return null; return trip(DEST.clinic, 510 + (i - 58) * 38, 12, 22); }
    if (i < 94) { if (rain > 0.25) return null; const t0 = 990 + (i % 8) * 3, dur = 12; if (mf >= t0 + dur && mf < t0 + dur + 80) return wnd(DEST.park, [10, 8], tsec); return trip(DEST.park, t0, dur, 80); }
    if (rain > 0.5) return null; if (dow === 5 && i % 3 === 0) { const a = 650 + (i % 12) * 3, du = 12, sy = 150; if (mf >= a + du && mf < a + du + sy) return wnd(DEST.kenduri, [6, 4], tsec); return trip(DEST.kenduri, a, du, sy); } if (dow >= 5 && i % 2 === 0) { const a = 400 + (i % 16) * 6, du = 10, sy = 70 + (i % 5) * 10; if (mf >= a + du && mf < a + du + sy) return wnd(DEST.market, [4, 22], tsec); return trip(DEST.market, a, du, sy); } const t0 = 1080 + (i % 16) * 8, dur = 10, stay = 90 + (i % 5) * 10; if (mf >= t0 + dur && mf < t0 + dur + stay) return wnd(DEST.market, [4, 22], tsec); return trip(DEST.market, t0, dur, stay);
  }

  // ------------------------------------------------------------------ sound (WebAudio, procedural, zero cost)
  let ac: any = null, master: any, rainG: any, windG: any, roadG: any, critG: any, muted = true;
  function ensureAudio() {
    if (ac) return; const AC = (window as any).AudioContext || (window as any).webkitAudioContext; if (!AC) return; ac = new AC(); master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type: string, f: number, q: number) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(master); s.start(); return g; };
    rainG = loop("bandpass", 2400, 0.4); windG = loop("lowpass", 420, 0.7); roadG = loop("lowpass", 150, 0.5);
    const car = ac.createOscillator(); car.frequency.value = 4300; const cg = ac.createGain(); cg.gain.value = 0.5; const lfo = ac.createOscillator(); lfo.frequency.value = 8.5; const lg = ac.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(cg.gain); critG = ac.createGain(); critG.gain.value = 0; car.connect(cg); cg.connect(critG); critG.connect(master); car.start(); lfo.start();
  }
  function chirp() { if (!ac) return; const t = ac.currentTime, n = 2 + Math.floor(Math.random() * 3), f0 = 2200 + Math.random() * 1800; for (let k = 0; k < n; k++) { const o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; const s = t + k * 0.16; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f0 * (1.25 + Math.random() * 0.35), s + 0.1); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.05, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, s + 0.13); o.connect(g); g.connect(master); o.start(s); o.stop(s + 0.15); } }
  function thunder() { if (!ac) return; const t = ac.currentTime + 0.4 + Math.random() * 2.2, buf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 1.5); const s = ac.createBufferSource(); s.buffer = buf; const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 220; const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.2, t + 0.08); g.gain.exponentialRampToValueAtTime(0.01, t + 3.6); s.connect(f); f.connect(g); g.connect(master); s.start(t); }
  function azan() { if (!ac) return; const t0 = ac.currentTime + 0.1, N: [number, number][] = [[392, 1.4], [440, 0.5], [392, 0.4], [349, 0.5], [392, 1.6], [440, 0.6], [494, 1.4], [440, 0.5], [392, 0.5], [349, 0.4], [330, 0.5], [349, 0.5], [392, 2.4]]; let t = t0;
    for (const [f, d] of N) { const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), v = ac.createOscillator(), vg = ac.createGain(); o.type = "triangle"; o2.type = "sine"; o.frequency.setValueAtTime(f, t); o2.frequency.setValueAtTime(f * 2, t); v.frequency.value = 5.2; vg.gain.value = f * 0.012; v.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.085, t + 0.12); g.gain.setValueAtTime(0.085, t + d - 0.15); g.gain.exponentialRampToValueAtTime(0.0005, t + d); const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1500; o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master); o.start(t); o2.start(t); v.start(t); o.stop(t + d + 0.05); o2.stop(t + d + 0.05); v.stop(t + d + 0.05); t += d * 0.92; } }
  function siren() { if (!ac) return; const t = ac.currentTime; for (let k = 0; k < 6; k++) { const o = ac.createOscillator(), g = ac.createGain(), s = t + k * 0.9; o.type = "sawtooth"; o.frequency.setValueAtTime(620, s); o.frequency.linearRampToValueAtTime(940, s + 0.45); o.frequency.linearRampToValueAtTime(620, s + 0.9); g.gain.setValueAtTime(0.03, s); g.gain.linearRampToValueAtTime(0.0005, s + 0.9); o.connect(g); g.connect(master); o.start(s); o.stop(s + 0.92); } }
  function bell() { if (!ac) return; const t = ac.currentTime; for (let k = 0; k < 4; k++) for (const fr of [1046, 1568]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = fr; const s = t + k * 0.45; g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(0.12, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, s + 0.4); o.connect(g); g.connect(master); o.start(s); o.stop(s + 0.45); } }
  const sb = document.createElement("button"); sb.id = "snd"; sb.textContent = "🔇 Bunyi"; sb.title = "Hidupkan/matikan bunyi suasana (dijana dalam pelayar)";
  sb.onclick = () => { ensureAudio(); if (!ac) return; if (ac.state === "suspended") ac.resume(); muted = !muted; master.gain.value = muted ? 0 : 0.9; sb.textContent = muted ? "🔇 Bunyi" : "🔊 Bunyi"; };
  document.getElementById("top")?.appendChild(sb);
  let lastM = -1;

  // ------------------------------------------------------------------ economy graphs
  const hist: { t: number; tre: number; wal: number; pop: number; shop: number }[] = []; let lastHr = -1;
  function sample() {
    const w = W(), a = w.agents; let wal = 0; for (let i = 0; i < a.active; i++) wal += a.wallet[i]; let sc = 0; for (const s of w.shopList) sc += s.cash;
    hist.push({ t: w.clock.tick, tre: w.treasury, wal: wal / Math.max(1, a.active), pop: w.population, shop: sc }); if (hist.length > 480) hist.shift();
  }
  const cvs = document.getElementById("gr") as HTMLCanvasElement | null;
  function drawGraph() {
    if (!cvs) return; const x = cvs.getContext("2d")!, w = cvs.width, h = cvs.height; x.clearRect(0, 0, w, h); if (hist.length < 2) { x.fillStyle = "#8a96a8"; x.font = "11px system-ui"; x.fillText("Mengumpul data…", 10, 20); return; }
    const series: [string, string, (r: any) => number, (v: number) => string][] = [["Perbendaharaan", "#4da3ff", r => r.tre, v => "RM " + Math.round(v).toLocaleString("ms-MY")], ["Purata dompet", "#34d3b5", r => r.wal, v => "RM " + v.toFixed(0)], ["Penduduk", "#ffd24d", r => r.pop, v => String(Math.round(v))], ["Tunai kedai", "#f472b6", r => r.shop, v => "RM " + Math.round(v).toLocaleString("ms-MY")]];
    const rh = h / series.length; series.forEach(([nm, c, f, fm], k) => {
      const vals = hist.map(f), mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn || 1, y0 = k * rh + 14, yh = rh - 20; x.fillStyle = "#8a96a8"; x.font = "10px system-ui"; x.fillText(nm, 4, y0 - 3); x.textAlign = "right"; x.fillStyle = c; x.fillText(fm(vals[vals.length - 1]), w - 4, y0 - 3); x.textAlign = "left";
      x.strokeStyle = c; x.lineWidth = 1.6; x.beginPath(); vals.forEach((v, i) => { const px = 4 + (i / (vals.length - 1)) * (w - 8), py = y0 + yh - ((v - mn) / rg) * yh; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); x.strokeStyle = "rgba(255,255,255,.08)"; x.beginPath(); x.moveTo(4, y0 + yh + 2); x.lineTo(w - 4, y0 + yh + 2); x.stroke(); });
  }

  // ------------------------------------------------------------------ per-frame
  let gT = 0, lastDay = -1, azanT = 0;
  function update(dt: number, tsec: number) {
    const w = W(), c = w.clock, tick = c.tick, wx = w.weather.intensity, heavy = w.weather.cond === 3, mf = c.minuteOfDay + clamp(X.frac()), dow = c.day % 7;
    if (tick < lastTick) { shared.flood = 0; hist.length = 0; lastHr = -1; }
    const dMin = Math.max(0, tick - lastTick); lastTick = tick;
    shared.flood = clamp(shared.flood + dMin * (wx > 0.6 ? 0.004 : wx > 0.15 ? 0.0006 : -0.0025)); const fl = shared.flood;
    floodMat.opacity = clamp(fl * 1.6) * 0.78; floodMat.color.setRGB(0.42, 0.36, 0.25).multiplyScalar(0.5 + 0.5 * clamp((c.minuteOfDay - 300) / 400)); for (const m of floodMeshes) { m.visible = fl > 0.05; m.position.y = 0.1 + fl * 0.3; }
    // lights
    const ph = phaseOf(tsec); lampH.color.setHex(ph === 0 ? 0x22dd55 : ph === 2 ? 0xffb020 : 0xee2222); lampV.color.setHex(ph === 1 ? 0x22dd55 : ph === 3 ? 0xffb020 : 0xee2222);
    updateBuses(dt, tsec, X.mult() > 0 && fl < 0.7);
    const kd = dow === 5 && mf >= 690 && mf < 960 && wx < 0.6 && fl < 0.4; L2.update(dt, tsec, { mf, dow, day: c.day, flood: fl, wx, kenduri: kd, sirenFn: () => { if (ac && !muted) siren(); } });
    X.shopLamp?.color.setHex(mf >= 540 && mf < 1320 ? 0x22dd55 : 0xee2222);
    // night market
    const night = c.isNight || mf > 1050, wkAm = dow >= 5 && mf >= 390 && mf < 690, bazar = c.day % 30 >= 24 && mf >= 930 && mf < 1140, open = (mf >= 990 && mf < 1350 || wkAm || bazar) && wx < 0.6 && fl < 0.4; mk.visible = open; bulb.emissiveIntensity = night ? 2.6 : 0.2;
    // festivals
    const dc = c.day % 30, f = (shared as any).festUntil > tick ? (shared as any).fest : dc < 3 ? "raya" : dc >= 10 && dc < 12 ? "merdeka" : dc >= 20 && dc < 23 ? "cny" : ""; fest.raya.visible = f === "raya"; fest.cny.visible = f === "cny"; fest.merdeka.visible = f === "merdeka";
    const nightK = clamp(1.2 - clamp((c.minuteOfDay - 330) / 200)) * 0 + (night ? 1 : 0.45); (fest.raya as any).mat.color.setScalar(nightK); (fest.cny as any).mat.color.setRGB(0.9 * nightK + 0.1, 0.12 * nightK, 0.1 * nightK);
    const txt = [f === "raya" ? "🌙 Hari Raya Aidilfitri" : f === "merdeka" ? "🇲🇾 Hari Kebangsaan" : f === "cny" ? "🏮 Tahun Baru Cina" : "", fl > 0.25 ? "🌊 Banjir kilat" : "", open ? (wkAm ? "🥬 Pasar pagi" : bazar ? "🌙 Bazar Ramadan" : "🛍️ Pasar malam") : ""].filter(Boolean).join("  ·  "); badge.textContent = [azanT > 0 ? "🕌 Azan" : "", kd ? "🎊 Kenduri kahwin" : "", txt].filter(Boolean).join("  ·  "); badge.style.display = badge.textContent ? "block" : "none";
    // pedestrians
    for (let i = 0; i < N_A; i++) { const k = OFF_A + i, st = fl > 0.45 ? null : pedState(i, mf, dow, wx, tsec); if (!st) { X.hidePerson(k); continue; } const [x, z] = P(st[0], st[1]); X.setPerson(k, x, z, st[2], st[3] === 1, tsec, 1, 0); }
    // chickens
    for (const h of chickens) { h.t -= dt; if (h.t < 0) { h.a += (Math.random() - 0.5) * 2.4; h.t = 1 + Math.random() * 3; } const sp = Math.sin(tsec * 0.7 + h.a) > 0 ? 0.5 : 0; h.x += Math.sin(h.a) * sp * dt; h.z += Math.cos(h.a) * sp * dt; const [cx, cz] = P(374, 280); h.x = clamp(h.x, cx - 15, cx + 15); h.z = clamp(h.z, cz - 20, cz + 20); h.o.position.set(h.x, BASE + 0.02 + (sp ? Math.abs(Math.sin(tsec * 9 + h.a)) * 0.03 : 0), h.z); h.o.rotation.y = h.a; if (fl > 0.4 || wx > 0.7) h.o.visible = false; else h.o.visible = true; }
    // sound
    if (ac && !muted) { const day = clamp((c.minuteOfDay - 330) / 120) * clamp((1170 - c.minuteOfDay) / 120); rainG.gain.value = lerp(rainG.gain.value, wx * (heavy ? 0.55 : 0.32), clamp(dt * 3)); windG.gain.value = lerp(windG.gain.value, 0.03 + wx * 0.12, clamp(dt * 2)); roadG.gain.value = lerp(roadG.gain.value, 0.05 * day * (1 - wx * 0.4), clamp(dt * 2)); critG.gain.value = lerp(critG.gain.value, (1 - day) * (1 - wx) * 0.035, clamp(dt * 2));
      if (day > 0.6 && wx < 0.3 && Math.random() < dt * 0.5) chirp();
      if (lastM >= 0 && dow < 5) for (const bm of [440, 780]) if (lastM < bm && mf >= bm && mf < bm + 5) bell();
      if (lastM >= 0) for (const pm of [350, 800, 975, 1160, 1215]) if (lastM < pm && mf >= pm && mf < pm + 5) { azan(); azanT = 12; } }
    if (azanT > 0) azanT -= dt;
    lastM = mf < lastM - 600 ? mf : mf;
    // graphs: sample every sim-hour
    const hr = Math.floor(tick / 60); if (hr !== lastHr) { lastHr = hr; sample(); } gT -= dt; if (gT <= 0) { gT = 1; drawGraph(); } void lastDay;
  }
  const L2 = initLife2(X);
  mk.userData.keep = true; bakeInto(mk, 0, 1e9); bakeInto(scene, FROM);
  return { update, blocked, thunder, shared };
}
