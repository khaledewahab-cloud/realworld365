/* eslint-disable @typescript-eslint/no-explicit-any */
import { World, decodeWorld, Wx, WState, AState, getLots, SITE, GRID, ROAD_W, WORLD, MATS, type Pkg, type Mat } from "@rw365/sim-core";
import * as G from "./gfx";
import { BACKDROP } from "./backdrop";
import { initStudio } from "./studio";
import { initLife } from "./life";
import { bakeInto } from "./bake";
import { initLandmarks } from "./landmarks";
import { W as bendW, unW, RIVER_W, riverZ, POND, onLand, shoreX, SEA_Y, height as terrainH, warpMeshVertices, warpInstances } from "./terrain";
import { initReport } from "./report";
import { loadManifest, loadModel, modelsOf, creditsText } from "./models";
import { placeProps, type PropSpot } from "./props";
import { initRealism, grassMacro, lumpyCanopy, organicCanopy, CANOPY_GREENS, isLowEnd } from "./realism";
import { GRASS_C, GRASS_N, GRASS_R, FOLIAGE } from "./photo";
declare const THREE: any;

const KEY = "rw365.v1", C = WORLD / 2;               // world centre -> scene origin
const SPEEDS: [string, number][] = [["Jeda", 0], ["1×", 1], ["60×", 60], ["600×", 600], ["3600×", 3600], ["14400×", 14400], ["43200×", 43200]];
const DAYS = ["Isn", "Sel", "Rab", "Kha", "Jum", "Sab", "Aha"];
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ------------------------------------------------------------------ state + persistence (seed + tick = whole world)
let seed = 20261206, mult = 3600, world = new World(seed, 150, 400), acc = 0;
const SCHED_KEY = "rw.sched";
const getSched = (): any[] => { try { return JSON.parse(localStorage.getItem(SCHED_KEY) || "[]"); } catch { return []; } };
const sandbox = () => getSched().length > 0;
function armSched() { (world as any).sched = getSched().map((e: any) => [e[0], e[1]]); }
armSched();
try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && s.seed) { seed = s.seed; mult = s.mult ?? mult; (world as any) = new World(seed, 150, 400); armSched(); (world as any).__target = s.tick + clamp(((Date.now() - s.ts) / 1000) * mult / 60, 0, 30 * 1440); } } catch { /* storage unavailable */ }
// ---- 24/7 server mode: if the page is served by server/index.ts, follow the authoritative server clock
let serverMode = false, srvTick = 0, srvAt = 0, srvRate = 1;
async function syncServer(first: boolean) { if (sandbox()) return; try { const r = await fetch("/api/state", { cache: "no-store" }); if (!r.ok) return; const j = await r.json(); if (!j || typeof j.seed !== "number") return; if (first && (j.seed !== seed || world.clock.tick > j.tick)) { seed = j.seed; (world as any) = new World(seed, 150, 400); } if (first && j.tick - world.clock.tick > SNAP_MIN_GAP) await loadServerSnapshot(j.seed); serverMode = true; srvTick = j.tick; srvAt = performance.now(); srvRate = j.rate; ffTarget = Math.max(ffTarget, j.tick); } catch { /* offline demo mode */ } }
// Start from the server's current world (portable snapshot) instead of replaying from tick 0.
// Any problem (old server, network, bad data) -> keep the normal replay, so nothing breaks.
const SNAP_MIN_GAP = 1440;   // only worth it when more than 1 sim day behind
async function loadServerSnapshot(srvSeed: number) {
  try {
    const r = await fetch("/api/snapshot", { cache: "no-store" }); if (!r.ok) return;
    const w = decodeWorld(await r.json());
    if (w.seed !== srvSeed || w.clock.tick <= world.clock.tick) return;
    (world as any) = w; seed = w.seed; lastEvIdx = 0;
  } catch { /* fall back to replay */ }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify({ seed, tick: world.clock.tick, ts: Date.now(), mult })); } catch { /* ignore */ } }

let ffTarget = (world as any).__target ?? 540;   // fast-forward (offline catch-up) target tick
function setFF(on: boolean) { $("ff").style.display = on ? "flex" : "none"; }
function newWorld(s: number) { seed = s; world = new World(seed, 150, 400); armSched(); acc = 0; ffTarget = 540; setFF(false); lastEvIdx = 0; selId = 1; }

// ------------------------------------------------------------------ renderer (physically-based look: ACES tone mapping, sRGB, soft shadows)
const canvas = $("c") as HTMLCanvasElement;
G.setCarReal(!isLowEnd);
const HQ = (() => { try { return localStorage.getItem("rw.hq") === "1"; } catch { return false; } })();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, HQ ? 2 : isLowEnd ? 1 : 1.25)); renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.localClippingEnabled = true;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xaec9d8, 400, 2600);
const camera = new THREE.PerspectiveCamera(48, 1, 0.2, 4000);
const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x4a5a3a, 0.6); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d8, 2.2); sun.castShadow = true; sun.shadow.mapSize.set(isLowEnd ? 1024 : 2048, isLowEnd ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
const sc = sun.shadow.camera; sc.left = -80; sc.right = 80; sc.top = 80; sc.bottom = -80; sc.near = 1; sc.far = 600; scene.add(sun, sun.target);
const moon = new THREE.DirectionalLight(0x6f86c8, 0.0); scene.add(moon);
const P = (x: number, y: number) => [x - C, y - C] as const;
const mat = G.mat, lin = G.lin;
const addM = (geo: any, m: any, x = 0, y = 0, z = 0, parent: any = scene, shadow = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o; };

// ---- procedural materials
const tex = {
  grass: G.toTex(G.grassCanvas()), asphalt: G.toTex(G.asphaltCanvas()), concrete: G.toTex(G.concreteCanvas()), sidewalk: G.toTex(G.sidewalkCanvas()), brick: G.toTex(G.brickCanvas()),
  plaster: G.toTex(G.plasterCanvas()), roof: G.toTex(G.roofCanvas()), wood: G.toTex(G.woodCanvas()), metal: G.toTex(G.metalCanvas()), dirt: G.toTex(G.dirtCanvas()), dash: G.toTex(G.dashCanvas(), 1, 1),
};
const M: any = {
  ground: mat(0xffffff, { map: tex.grass, bumpMap: tex.grass, bumpScale: 1.2, roughness: 0.95 }), lawn: mat(0xffffff, { map: tex.grass, bumpMap: tex.grass, bumpScale: 1.0, roughness: 0.95 }),
  road: mat(0xffffff, { map: tex.asphalt, bumpMap: tex.asphalt, bumpScale: 0.8, roughness: 0.92 }), pad: mat(0xffffff, { map: tex.sidewalk, bumpMap: tex.sidewalk, bumpScale: 0.4 }),
  concrete: mat(0xffffff, { map: tex.concrete, bumpMap: tex.concrete, bumpScale: 0.6 }), brick: mat(0xffffff, { map: tex.brick, bumpMap: tex.brick, bumpScale: 1.2 }), roofT: mat(0xf0b9a0, { map: tex.roof, bumpMap: tex.roof, bumpScale: 1.5, side: THREE.DoubleSide }),
  wood: mat(0xffffff, { map: tex.wood }), metal: mat(0xffffff, { map: tex.metal, metalness: 0.55, roughness: 0.5 }), dirt: mat(0xffffff, { map: tex.dirt, bumpMap: tex.dirt, bumpScale: 1.5 }),
  white: mat(0xf4f4f0, { roughness: 0.6 }), frame: mat(0xf0f0ec, { roughness: 0.5 }), doorM: mat(0x4d3320), tyre: mat(0x151515, { roughness: 0.8 }), steel: mat(0x7d858c, { metalness: 0.8, roughness: 0.4 }), rust: mat(0x7a4a32, { metalness: 0.5, roughness: 0.7 }),
  glass: new THREE.MeshStandardMaterial({ color: lin(0x5f7d93), roughness: 0.06, metalness: 0.7, emissive: lin(0xffc870), emissiveIntensity: 0 }),
  lamp: new THREE.MeshStandardMaterial({ color: lin(0xfff2cf), emissive: lin(0xffe2a0), emissiveIntensity: 0 }),
  bark: mat(0x4a3523), leafCard: new THREE.MeshStandardMaterial({ map: G.toTex(G.clusterCanvas()), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }), frond: new THREE.MeshStandardMaterial({ color: 0x9fb888, map: G.toTex(G.frondCanvas()), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 }), leafA: mat(0x3d6b2a, { roughness: 1 }), leafB: mat(0x2f5a22, { roughness: 1 }), leafC: mat(0x557f31, { roughness: 1 }), paper: mat(0xd8d0bc), hat: mat(0xffffff),
};
grassMacro(M.ground); grassMacro(M.lawn);
// roof variety: terracotta, dark clay, brown, charcoal, slate-blue tiles + plain, bluish and weathered zinc (same textures, different paint)
const ROOFT = [M.roofT, ...[0xc98a74, 0x9c7a6a, 0x8f8f92, 0x8ea2b4, 0xd9a07c].map(c => { const m = M.roofT.clone(); m.color.set(c); return m; })];
const ROOFZ = [M.metal, ...[0xb8c7d2, 0xc9a58a, 0x9fb0a0].map(c => { const m = M.metal.clone(); m.color.set(c); return m; })];
const roofFor = (li: number, tile: boolean) => { const q = rnd(li * 53 + 11)(); return tile ? ROOFT[Math.floor(q * ROOFT.length)] : ROOFZ[Math.floor(q * ROOFZ.length)]; }; M.winMat = M.glass; const winMat = M.glass;
const clipPlane = (c = 0) => new THREE.Plane(new THREE.Vector3(0, -1, 0), c);
const clipMat = (m: any, pl: any) => { const c = m.clone(); c.clippingPlanes = [pl]; c.clipShadows = true; return c; };


// ---- REAL photographic materials (CC0 photoscanned grass, foliage taken from the reference photo) + camera-style grade
const loadImg = (src: string, cb: (im: any) => void, cors = false) => { const im = new Image(); if (cors || src.startsWith("http")) im.crossOrigin = "anonymous"; im.onload = () => cb(im); im.src = src; };
const mkT = (im: any, rx: number, ry: number, srgb: boolean) => { const t = new THREE.Texture(im); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.encoding = THREE.sRGBEncoding; t.needsUpdate = true; return t; };
loadImg(GRASS_C, im => { const t = mkT(im, 3, 3, true); for (const mm of [M.ground, M.lawn]) { mm.map = t; mm.bumpMap = null; mm.needsUpdate = true; } });
loadImg(GRASS_N, im => { const t = mkT(im, 3, 3, false); for (const mm of [M.ground, M.lawn]) { mm.normalMap = t; mm.normalScale.set(1.1, 1.1); mm.needsUpdate = true; } });
loadImg(GRASS_R, im => { const t = mkT(im, 3, 3, false); for (const mm of [M.ground, M.lawn]) { mm.roughnessMap = t; mm.needsUpdate = true; } });
const FOL: any[] = [], WATER: any[] = [];
loadImg(FOLIAGE, im => { const t = mkT(im, 2, 1, true); for (const mm of [M.leafA, M.leafB, M.leafC, ...FOL]) { mm.map = t; mm.bumpMap = t; mm.bumpScale = 1.0; mm.needsUpdate = true; } M.leafA.color.set(0xffffff); M.leafB.color.set(0xd8e4c0); M.leafC.color.set(0xf0f4d8); for (const mm of FOL) mm.color.set(0xb0c0a0); });
if (HQ) canvas.style.filter = "contrast(1.08) saturate(0.9) brightness(1.02)";
{ const v = document.createElement("div"); v.style.cssText = "position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(10,15,10,.38) 100%);z-index:1"; document.body.appendChild(v); }

// ---- Poly Haven CC0 photoscanned PBR sets, streamed from their CDN into the viewer's browser at runtime (graceful fallback to procedural)
const PHU = (id: string, k: string) => `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${id}/${id}_${k}_1k.jpg`;
function phPBR(id: string, base: any, getMats: () => any[], rep: number) {
  const im: any = {}; let ok = 0, bad = false;
  const go = () => { base.image = im.diff; base.repeat.set(rep, rep); base.anisotropy = 8; base.needsUpdate = true;
    const mk = (img: any) => { const t = new THREE.Texture(img); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; t.needsUpdate = true; return t; };
    const n = mk(im.nor_gl), r = mk(im.rough);
    for (const mm of getMats()) { mm.normalMap = n; mm.normalScale.set(1, 1); mm.roughnessMap = r; mm.bumpMap = null; mm.needsUpdate = true; } };
  for (const k of ["diff", "nor_gl", "rough"]) { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => { im[k] = i; if (++ok === 3 && !bad) go(); }; i.onerror = () => { bad = true; }; i.src = PHU(id, k); }
}
let skyLoaded = false; let hqDone = false;
const loadHQ = () => { if (hqDone) return; hqDone = true;
phPBR("clay_roof_tiles_03", tex.roof, () => { M.roofT.color.set(0xffe6d8); return ROOFT; }, 1);
phPBR("plastered_wall_04", tex.plaster, () => Object.values(plasterCache), 1);
phPBR("asphalt_02", tex.asphalt, () => [M.road], 2);
phPBR("concrete_floor_worn_001", tex.sidewalk, () => [M.pad], 2);
phPBR("corrugated_iron", tex.metal, () => ROOFZ, 2);
loadImg("https://cdn.polyhaven.com/asset_img/primary/kloofendal_48d_partly_cloudy_puresky.png?width=2048", im => { const t = new THREE.Texture(im); t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; skyMat.uniforms.skyT.value = t; skyLoaded = true; }, true);
}; if (HQ) loadHQ();
// ---- sky dome, stars, clouds
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { skyT: { value: new THREE.Texture() }, skyM: { value: 0 }, top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, night: { value: 0 }, haze: { value: 0 } },
  vertexShader: "varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
  fragmentShader: "varying vec3 vP; uniform vec3 top,hor,sunCol,sunDir; uniform float night,haze,skyM; uniform sampler2D skyT; float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);} void main(){ float y=clamp(vP.y,0.0,1.0); vec3 c=mix(hor,top,pow(y,0.5)); vec2 suv=vec2(atan(vP.z,vP.x)/6.2831853+0.5,asin(clamp(vP.y,-1.0,1.0))/3.14159265+0.5); c=mix(c,texture2D(skyT,suv).rgb*1.04,skyM*smoothstep(0.03,0.3,vP.y)); float s=max(dot(vP,sunDir),0.0); c+=sunCol*(pow(s,900.0)*4.0+pow(s,10.0)*0.28*(1.0-haze)); vec3 q=floor(vP*260.0); float st=step(0.9978,h(q))*night*smoothstep(0.08,0.5,y); c+=vec3(st); gl_FragColor=vec4(c,1.0);} ",
});
let REAL: ReturnType<typeof initRealism> | null = null;
const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 16), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
const cloudTex = G.toTex(G.cloudCanvas()), clouds: any[] = [];
for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(420, 260), new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, depthWrite: false, opacity: 0.5, fog: false })); m.rotation.x = Math.PI / 2; m.position.set(Math.sin(i * 2.4) * 900, 380 + (i % 4) * 25, Math.cos(i * 1.7) * 900); m.rotation.z = i; scene.add(m); clouds.push(m); }

// ---- distant hills + treeline (real photo strip, alpha-masked) on a ring, plus a dense forest belt
const bdTex = new THREE.Texture(); { const im = new Image(); im.onload = () => { bdTex.image = im; bdTex.needsUpdate = true; }; im.src = BACKDROP; }
bdTex.encoding = THREE.sRGBEncoding; bdTex.wrapS = THREE.MirroredRepeatWrapping; bdTex.repeat.set(3, 1); bdTex.anisotropy = 8;
const bdMat = new THREE.MeshBasicMaterial({ map: bdTex, transparent: true, side: THREE.BackSide, depthWrite: false, fog: false });
const bd = new THREE.Mesh(new THREE.CylinderGeometry(1450, 1450, 150, 96, 1, true), bdMat); bd.position.y = 38; bd.renderOrder = -5; bd.frustumCulled = false; scene.add(bd);
// forest belt: one instanced organic canopy, every crown its own green, size and squash (was 3 × faceted blobs)
// ---- landscape layout: a river meanders past the north edge of town, a kampung pond to the west, and laterite tracks carry every road on into the forest
const nearTrack = (x: number, z: number, m: number) => GRID.some(g => (Math.abs(x - (g - C)) < m && Math.abs(z) > WORLD / 2 + 50) || (Math.abs(z - (g - C)) < m && Math.abs(x) > WORLD / 2 + 50));
const landClear = (x: number, z: number, m = 0) => onLand(x, z, m) && Math.abs(z - riverZ(x)) > RIVER_W / 2 + 7 + m && Math.hypot(x - POND[0], z - POND[1]) > POND[2] + 6 + m && !nearTrack(x, z, 5 + m);
const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95 }); FOL.push(canopyMat);
const canopyGeo = organicCanopy(isLowEnd ? 0 : 1), canopyLite = organicCanopy(0); void lumpyCanopy;   // lite: distant forest + shrubs (too small on screen to show the extra triangles)
{ const fr = rnd(777), dummy = new THREE.Object3D(), N = isLowEnd ? 1600 : 3000, im = new THREE.InstancedMesh(canopyLite, canopyMat, N), c = new THREE.Color();
  for (let i = 0; i < N; i++) { const a = fr() * 6.283, rr = 285 + Math.pow(fr(), 1.3) * 1000, s = 3 + fr() * 5.5 + rr / 260;
    dummy.position.set(Math.cos(a) * rr, s * 0.75 + (fr() < 0.15 ? 3 : 0), Math.sin(a) * rr); dummy.scale.set(s * (0.85 + fr() * 0.5), s * (0.7 + fr() * 0.5), s * (0.85 + fr() * 0.5)); if (!landClear(dummy.position.x, dummy.position.z, s * 0.6)) dummy.scale.setScalar(0); dummy.rotation.set(0, fr() * 6.283, 0); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    c.setHex(CANOPY_GREENS[Math.floor(fr() * CANOPY_GREENS.length)]).convertSRGBToLinear().multiplyScalar(3.4 + fr() * 1.2); im.setColorAt(i, c); }
  im.frustumCulled = false; scene.add(im); }
{ // river (dark tea-green tropical water, muddy banks), pond with reeds, laterite tracks + timber bridges where tracks cross the river
  const ribbon = (pts: number[][], width: number, y: number, m: any, vScale: number) => { const pos: number[] = [], uv: number[] = [], idx: number[] = []; let acc = 0;
    pts.forEach((p, i) => { const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)], dx = q[0] - o[0], dz = q[1] - o[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, w = width * (p[2] ?? 1) / 2;
      if (i) acc += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); pos.push(p[0] + nx * w, y, p[1] + nz * w, p[0] - nx * w, y, p[1] - nz * w); uv.push(0, acc / vScale, width / vScale, acc / vScale);
      if (i) { const b = (i - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; scene.add(o); return o; };
  const rp: number[][] = []; for (let x = -1300; x <= 1300; x += 8) rp.push([x, riverZ(x), 1 + 0.18 * Math.sin(x / 53)]);
  const water = new THREE.MeshStandardMaterial({ color: lin(0x2b4436), roughness: 0.1, metalness: 0.18, envMapIntensity: 0.9 }); WATER.push(water);
  const mud = mat(0x9a8a6c, { map: tex.dirt, roughness: 1 }), bankP = rp.map(([x, z]) => [x, z, 1.25 + 0.35 * Math.sin(x / 41 + 2) + 0.2 * Math.sin(x / 13)]);
  ribbon(bankP, RIVER_W, 0.0, mud, 6); ribbon(rp, RIVER_W, 0.05, water, 12);
  { const [px, pz, pr] = POND, rad = (a: number, k: number) => pr * (1 + 0.2 * Math.sin(3 * a + 1) + 0.1 * Math.sin(5 * a + 2.2) + 0.05 * Math.sin(11 * a)) + k * (1 + 0.6 * Math.sin(4 * a + 0.5));
    const blob = (k: number) => { const pos = [0, 0, 0], idx: number[] = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * 6.283; pos.push(Math.cos(a) * rad(a, k), 0, Math.sin(a) * rad(a, k)); if (i) idx.push(0, i + 1, i); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const uv = pos.filter((_, i) => i % 3 !== 1).map(v => v / 6); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); return g; };
    const b = new THREE.Mesh(blob(3), mud); b.position.set(px, 0.0, pz); b.receiveShadow = true; const w = new THREE.Mesh(blob(0), water); w.position.set(px, 0.05, pz); scene.add(b, w);
    const rr = rnd(3131), reedG = new THREE.ConeGeometry(0.05, 1.6, 4); reedG.translate(0, 0.8, 0); const reeds = new THREE.InstancedMesh(reedG, mat(0x6f7f3a, { roughness: 1 }), 260), d = new THREE.Object3D();
    for (let i = 0; i < 260; i++) { const a = rr() * 6.283, r0 = pr - 1 + rr() * 4; d.position.set(px + Math.cos(a) * r0, 0, pz + Math.sin(a) * r0); d.rotation.set((rr() - 0.5) * 0.3, 0, (rr() - 0.5) * 0.3); d.scale.setScalar(0.7 + rr() * 0.8); d.updateMatrix(); reeds.setMatrixAt(i, d.matrix); }
    scene.add(reeds); }
  const laterite = mat(0xa8826a, { map: tex.dirt, roughness: 1 }), plank = mat(0x7a5a3c, { map: tex.wood, roughness: 0.9 }), tr = rnd(8282);
  for (const g of GRID) for (const sgn of [-1, 1]) for (const along of ["x", "z"]) { const pts: number[][] = []; let wob = 0;
    for (let t = WORLD / 2 + 58; t < 1250; t += 10) { wob += (tr() - 0.5) * 0.9; wob *= 0.92; const a = sgn * t, b = g - C + wob, q = along === "x" ? [a, b] : [b, a]; if (!onLand(q[0], q[1], 12)) break; pts.push(q); }
    if (pts.length < 2) continue;
    ribbon(pts, 3.6, 0.03, laterite, 4);
    if (along === "z" && sgn > 0) { const x = g - C, z = riverZ(x); const br = new THREE.Group(); br.position.set(x, 0, z); scene.add(br);   // kampung timber bridge
      addM(G.boxGeo(4.4, 0.25, RIVER_W + 10, 0), plank, 0, 0.55, 0, br); for (const sx of [-2.1, 2.1]) { addM(G.boxGeo(0.12, 0.9, RIVER_W + 10, 0), plank, sx, 0.8, 0, br, false); for (let k = -3; k <= 3; k++) addM(G.cyl(0.18, 1.2, 6), plank, sx, -0.4, k * (RIVER_W + 8) / 6, br); } } }
}
// ---- ground, roads, blocks (sidewalk ring + lawn), lane markings, street lamps
const GSEG = isLowEnd ? 180 : 300, gg = new THREE.PlaneGeometry(3000, 3000, GSEG, GSEG); { const uv = gg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 500, uv.getY(i) * 500); }
try { REAL = initRealism({ renderer, scene, skyMat, hemi }); } catch { REAL = null; }
const ground = new THREE.Mesh(gg, M.ground); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; scene.add(ground);
{ // terrain: bend + height every vertex, then tint: sand on the beach, deeper green on hills, warm laterite on steep slopes
  const p = gg.attributes.position, col = new Float32Array(p.count * 3), wv = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { wv.fromBufferAttribute(p, i); const lx = wv.x, lz = -wv.y, h = terrainH(lx, lz), sh = shoreX(lz) - lx;
    const sand = clamp(1 - (h - SEA_Y) / 2.2) * (sh < 90 ? 1 : 0), hill = clamp((h - 6) / 30), steep = clamp((Math.abs(terrainH(lx + 3, lz) - terrainH(lx - 3, lz)) + Math.abs(terrainH(lx, lz + 3) - terrainH(lx, lz - 3))) / 9 - 0.3);
    let r = 1, g = 1, b = 1; r = lerp(r, 0.82, hill); g = lerp(g, 0.92, hill); b = lerp(b, 0.8, hill); r = lerp(r, 1.25, steep); g = lerp(g, 0.95, steep); b = lerp(b, 0.75, steep);
    r = lerp(r, 2.4, sand); g = lerp(g, 2.1, sand); b = lerp(b, 1.5, sand); col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b; }
  gg.setAttribute("color", new THREE.BufferAttribute(col, 3)); M.ground.vertexColors = true; M.ground.needsUpdate = true; warpMeshVertices(ground); }
{ // the sea: calm turquoise near the beach (flat, not bent; sits under the land)
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 3000), new THREE.MeshStandardMaterial({ color: lin(0x2f7f8f), roughness: 0.06, metalness: 0.3, envMapIntensity: 1.1 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(shoreX(0) - 140 + 1200, SEA_Y, 0); sea.receiveShadow = true; sea.userData.noWarp = true; scene.add(sea);
  // sandy beach: a strip from the grass line down under the water, bent onto the coast slope with the ground
  const NZ = 300, NX = 8, sp: number[] = [], si: number[] = [], suv: number[] = [];
  for (let k = 0; k <= NZ; k++) { const z = -1500 + k * 10, x0 = shoreX(z) - 64, x1 = shoreX(z) - 2; for (let j = 0; j <= NX; j++) { sp.push(x0 + (x1 - x0) * j / NX, 0.3, z); suv.push(j / NX * 6, k * 0.6); } }
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NX; j++) { const a = k * (NX + 1) + j, b = a + NX + 1; si.push(a, b, a + 1, a + 1, b, b + 1); }
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); sgeo.setAttribute("uv", new THREE.Float32BufferAttribute(suv, 2)); sgeo.setIndex(si);
  const sandM = new THREE.MeshStandardMaterial({ color: lin(0xa88f62), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const beach = new THREE.Mesh(sgeo, sandM); beach.receiveShadow = true; scene.add(beach); warpMeshVertices(beach); }
const BAKE_FROM = scene.children.length;   // roads, markings, lamps, blocks and all lots below are static: merged into chunks after the realism pass
const ROADL = WORLD + 120, whiteLine = mat(0xe8e8e0, { roughness: 0.7 });
GRID.forEach((g, k) => {
  addM(G.boxGeo(ROADL, 0.06, ROAD_W, 6, true, 4), M.road, 0, 0, g - C, scene, false); addM(G.boxGeo(ROAD_W, 0.06, ROADL, 6, true, 4), M.road, g - C, 0.004, 0, scene, false);
  for (let s = 0; s < GRID.length - 1; s++) {
    const a = GRID[s] + 10, b = GRID[s + 1] - 10, len = b - a, mid = (a + b) / 2 - C;
    const dm = new THREE.MeshBasicMaterial({ map: tex.dash.clone(), transparent: true, depthWrite: false, fog: true }); dm.map.needsUpdate = true; dm.map.repeat.set(1, len / 8); dm.map.encoding = THREE.sRGBEncoding;
    const d1 = new THREE.Mesh(new THREE.PlaneGeometry(1, len, 1, Math.ceil(len / 4)), dm); d1.rotation.x = -Math.PI / 2; d1.rotation.z = Math.PI / 2; d1.position.set(mid, 0.075, g - C); scene.add(d1);   // runs along X
    const d2 = new THREE.Mesh(new THREE.PlaneGeometry(1, len, 1, Math.ceil(len / 4)), dm); d2.rotation.x = -Math.PI / 2; d2.position.set(g - C, 0.08, mid); scene.add(d2);                             // runs along Z
    for (const o of [-ROAD_W / 2 + 0.5, ROAD_W / 2 - 0.5]) { addM(G.boxGeo(len, 0.012, 0.12, 0, false, 4), whiteLine, mid, 0.07, g - C + o, scene, false); addM(G.boxGeo(0.12, 0.012, len, 0, false, 4), whiteLine, g - C + o, 0.075, mid, scene, false); }
  }
  void k;
});
// ---- junction markings + roadside details: zebra crossings, stop lines, painted kerbs at corners, manholes, drain grates.
// Everything is instanced (one draw call per kind). Malaysia drives on the LEFT: a stop line covers the incoming (left) half.
{ const dummy = new THREE.Object3D(), flat = (geo: any) => { geo.rotateX(-Math.PI / 2); return geo; };
  const decal = (cvs: any) => new THREE.MeshStandardMaterial({ map: G.toTex(cvs), alphaTest: 0.5, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2 });
  const inst = (geo: any, m: any, list: number[][], y: number, shadow = false) => { const im = new THREE.InstancedMesh(geo, m, list.length); list.forEach(([x, z, ry], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); }); im.receiveShadow = true; im.castShadow = shadow; scene.add(im); return im; };
  const zebra: number[][] = [], stop: number[][] = [], kerb: number[][] = [], hole: number[][] = [], grate: number[][] = [], rr = rnd(9191);
  for (const gx of GRID) for (const gz of GRID) { const cx = gx - C, cz = gz - C;
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ry = ax ? Math.PI / 2 : 0;   // geometry width runs along x; turn it for roads that run along x
      zebra.push([cx + ax * 6.2, cz + az * 6.2, ry]); stop.push([cx + ax * 8.4 - az * ROAD_W / 4, cz + az * 8.4 + ax * ROAD_W / 4, ry]); } }
  for (let i = 0; i < GRID.length - 1; i++) for (let j = 0; j < GRID.length - 1; j++) { const x0 = GRID[i] + ROAD_W / 2 - C, x1 = GRID[i + 1] - ROAD_W / 2 - C, z0 = GRID[j] + ROAD_W / 2 - C, z1 = GRID[j + 1] - ROAD_W / 2 - C;
    for (const [x, sx] of [[x0, 1], [x1, -1]]) for (const [z, sz] of [[z0, 1], [z1, -1]]) { kerb.push([x + sx * 6, z, 0]); kerb.push([x, z + sz * 6, Math.PI / 2]); } }
  GRID.forEach(gv => { for (let t = -WORLD / 2 + 12; t < WORLD / 2 - 8; t += 18) { if (GRID.some(q => Math.abs(q - C - t) < 12)) continue;
    for (const sd of [-1, 1]) { grate.push([t, gv - C + sd * (ROAD_W / 2 - 0.35), Math.PI / 2]); grate.push([gv - C + sd * (ROAD_W / 2 - 0.35), t, 0]); }
    if (rr() < 0.35) hole.push([t + 6, gv - C + (rr() - 0.5) * 3, 0]); if (rr() < 0.35) hole.push([gv - C + (rr() - 0.5) * 3, t + 6, 0]); } });
  inst(flat(new THREE.PlaneGeometry(ROAD_W - 0.8, 3.2)), decal(G.zebraCanvas()), zebra, 0.082);
  inst(G.boxGeo(ROAD_W / 2 - 0.4, 0.012, 0.4, 0, false), whiteLine, stop, 0.075);
  inst(G.boxGeo(12, 0.19, 0.24, 2), mat(0xffffff, { map: G.toTex(G.kerbCanvas()), roughness: 0.8 }), kerb, 0.0, true);
  inst(flat(new THREE.PlaneGeometry(0.9, 0.9)), decal(G.manholeCanvas()), hole, 0.084);
  inst(flat(new THREE.PlaneGeometry(0.45, 1.0)), decal(G.grateCanvas()), grate, 0.084);
}
const glowMat = new THREE.SpriteMaterial({ map: (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!, g2 = x.createRadialGradient(32, 32, 0, 32, 32, 32); g2.addColorStop(0, "rgba(255,225,160,1)"); g2.addColorStop(0.25, "rgba(255,200,110,.45)"); g2.addColorStop(1, "rgba(255,190,90,0)"); x.fillStyle = g2; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false });
const lampPole = mat(0x3a3f45, { metalness: 0.6, roughness: 0.5 });
for (let i = 0; i < GRID.length - 1; i++) for (let j = 0; j < GRID.length; j++) for (const f of [0.3, 0.7]) {
  const a = GRID[i], b = GRID[i + 1], t = a + (b - a) * f - C, g = GRID[j] - C;
  for (const [x, z, ry] of [[t, g + ROAD_W / 2 + 1, 0], [g + ROAD_W / 2 + 1, t, Math.PI / 2]] as number[][]) {
    const grp = new THREE.Group(); grp.position.set(x, 0.16, z); grp.rotation.y = ry; scene.add(grp);
    addM(G.cyl(0.07, 7.2, 8), lampPole, 0, 0, 0, grp); addM(G.boxGeo(0.12, 0.12, 1.4, 0), lampPole, 0, 7.2, -0.6, grp, false); addM(G.boxGeo(0.35, 0.1, 0.7, 0), M.lamp, 0, 7.12, -1.2, grp, false); { const gs = new THREE.Sprite(glowMat); gs.position.set(0, 7.0, -1.2); gs.scale.setScalar(11); grp.add(gs); }
  }
}
const lawns: Record<string, any> = {};
for (let i = 0; i < GRID.length - 1; i++) for (let j = 0; j < GRID.length - 1; j++) {
  const cx = (GRID[i] + GRID[i + 1]) / 2 - C, cz = (GRID[j] + GRID[j + 1]) / 2 - C, s = GRID[i + 1] - GRID[i] - ROAD_W;
  addM(G.boxGeo(s, 0.16, s, 3, true, 4), M.pad, cx, 0, cz, scene, false); lawns[i + "," + j] = addM(G.boxGeo(s - 4.4, 0.02, s - 4.4, 6, true, 4), M.lawn, cx, 0.16, cz, scene, false);
}
const BASE = 0.18;                                     // ground height of lots
// ---- building detail materials: grilles/railings are single alpha-tested quads (cheap), signs glow at night
const alphaMat = (cvs: any, c: number) => new THREE.MeshStandardMaterial({ map: G.toTex(cvs), color: lin(c), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.4 });
M.grille = alphaMat(G.grilleCanvas(), 0x2b2d30); M.rail = alphaMat(G.railCanvas(), 0x26282b); M.gate = alphaMat(G.railCanvas(), 0x3a3226);
M.shutter = mat(0xffffff, { map: G.toTex(G.shutterCanvas(), 1, 3), metalness: 0.5, roughness: 0.45 }); M.fascia = mat(0xf2f0ea, { roughness: 0.6 }); M.gutter = mat(0x5a5f63, { roughness: 0.5, metalness: 0.3 });
const SIGNS: any[] = [];
/** Railing/grille quad, base at y, tiled every `tile` metres along its length (no shadow: alpha quads would cast solid ones). */
function railQuad(g: any, m: any, len: number, h: number, x: number, y: number, z: number, ry = 0, tile = 2) {
  const geo = new THREE.PlaneGeometry(len, h); geo.translate(0, h / 2, 0); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / tile);
  const o = addM(geo, m, x, y, z, g, false); o.rotation.y = ry; return o;
}
/** Fascia boards + gutters (+ ridge cap for gables) under a roof whose eaves sit at height y. */
function eaves(g: any, W: number, D: number, over: number, y: number, x = 0, z = 0, gable = false, fm: any = M.fascia, rh = 0) {
  const w = W + over * 2, d = D + over * 2;
  for (const sz of [-1, 1]) { addM(G.boxGeo(w + 0.08, 0.24, 0.06, 0, false), fm, x, y - 0.1, z + sz * d / 2, g, false); addM(G.boxGeo(w + 0.08, 0.12, 0.14, 0, false), M.gutter, x, y - 0.2, z + sz * (d / 2 + 0.1), g, false); }
  if (!gable) for (const sx of [-1, 1]) addM(G.boxGeo(0.06, 0.24, d, 0, false), fm, x + sx * w / 2, y - 0.1, z, g, false);
  else if (rh > 0) addM(G.boxGeo(w + 0.05, 0.14, 0.34, 0, false), M.gutter, x, y + rh - 0.02, z, g, false);
  addM(G.cyl(0.05, y - 0.25, 6), M.gutter, x + W / 2 - 0.2, 0.25, z + D / 2 + 0.08, g, false);   // downpipe at the front corner
}

// ---- town: houses, shops, empty lots (all static scenery; people/cars/sites are driven by simulation)
const plasterCache: Record<number, any> = {}; const plasterMat = (c: number) => plasterCache[c] ??= mat(c, { map: tex.plaster, bumpMap: tex.plaster, bumpScale: 0.4, roughness: 0.95 });
function rnd(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function addWindow(g: any, x: number, y: number, z: number, ry: number, w = 1.4, h = 1.2) {
  const wg = new THREE.Group(); wg.position.set(x, y, z); wg.rotation.y = ry; g.add(wg);
  addM(G.boxGeo(w + 0.2, h + 0.2, 0.1, 0, false), M.frame, 0, 0, 0.04, wg, false); addM(G.boxGeo(w, h, 0.06, 0, false), M.glass, 0, 0, 0.09, wg, false); addM(G.boxGeo(0.05, h, 0.04, 0, false), M.frame, 0, 0, 0.13, wg, false); for (const gx of [-w / 3, w / 3]) addM(G.boxGeo(0.03, h, 0.03, 0, false), M.frame, gx, 0, 0.2, wg, false); addM(G.boxGeo(w, 0.03, 0.03, 0, false), M.frame, 0, 0, 0.2, wg, false); addM(G.boxGeo(w + 0.4, 0.07, 0.22, 0, false), M.concrete, 0, -h / 2 - 0.12, 0.12, wg, false);
  railQuad(wg, M.grille, w, h, 0, -h / 2, 0.27, 0, w);   // grill tingkap: almost every Malaysian house has them
}

// ---- house variants (research: Malaysian suburbs mix kampung stilt houses, terraces, semi-Ds, bungalows, modern boxes)
const PASTV = [0xf1e6c8, 0xdfe9d9, 0xa9d6c2, 0xbfdaea, 0xf5d9c4, 0xeae4d6, 0xf3efe0, 0xc9e2c4, 0xf0c9b8, 0xd7d0e6];
const woodTint = (c: number) => mat(c, { map: tex.wood, roughness: 0.9 });
function buildHouseVariant(g: any, sty: number, w: number, d: number, h: number, r: () => number, wc: number, li: number) {
  const roofM = roofFor(li, r() < 0.55), pickC = () => PASTV[Math.floor(r() * PASTV.length)];
  if (sty === 1) { // rumah kampung: stilts, timber walls, steep gable, serambi + steps
    const W = w - 2.5, D = d - 2.4, fy = 2.9, wm = woodTint([0xc9a66b, 0xa98a5a, 0xd8c08f][Math.floor(r() * 3)]);
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) addM(G.cyl(0.17, fy - 0.5, 8), M.wood, sx * W / 2.3, 0.5, sz * D / 2.3, g);
    addM(G.boxGeo(W + 0.5, 0.24, D + 0.5, 0), M.wood, 0, fy - 0.24, 0, g);
    addM(G.boxGeo(W, 2.6, D, 0), wm, 0, fy, 0, g); addM(G.boxGeo(W + 0.1, 0.18, D + 0.1, 0), mat(0x5b4028), 0, fy + 2.4, 0, g, false);
    addM(G.gableGeo(W, D, 3.1, 1.0), roofM, 0, fy + 2.6, 0, g); eaves(g, W, D, 1.0, fy + 2.6, 0, 0, true, M.wood, 3.1);
    addM(G.boxGeo(W * 0.62, 0.2, 2.4, 0), M.wood, -W * 0.15, fy - 0.2, D / 2 + 1.3, g); addM(G.boxGeo(W * 0.62, 0.16, 2.6, 0), M.metal, -W * 0.15, fy + 2.1, D / 2 + 1.4, g, false).rotation.x = 0.12;
    for (const px of [-W * 0.15 - W * 0.29, -W * 0.15 + W * 0.29]) for (const pz of [D / 2 + 2.3]) addM(G.cyl(0.07, 2.0, 6), M.wood, px, fy, pz, g);
    for (let k = 0; k < 5; k++) addM(G.boxGeo(1.4, 0.16, 0.4, 0), M.wood, -W * 0.15, 0.5 + (4 - k) * 0.47, D / 2 + 2.65 + k * 0.42, g);
    addM(G.boxGeo(1.1, 2.1, 0.1, 0, false), M.doorM, -W * 0.15, fy + 1.1, D / 2 + 0.03, g, false);
    addWindow(g, W * 0.26, fy + 1.4, D / 2 + 0.01, 0, 0.9, 1.2); addWindow(g, -W / 2 - 0.01, fy + 1.4, 0, -Math.PI / 2, 0.9, 1.2); addWindow(g, W / 2 + 0.01, fy + 1.4, 0, Math.PI / 2, 0.9, 1.2);
    addM(G.cyl(0.6, 1.0, 10), mat(0x7a5a3a), W / 2 + 0.8, 0.5, -D / 2 - 0.6, g);   // water jar
  } else if (sty === 2) { // rumah teres 2 tingkat: three attached units
    const n = 3, uw = w / n, H = h + 2.4, fz = d / 2 - 0.5;
    for (let i = 0; i < n; i++) { const x = -w / 2 + uw * (i + 0.5), c = i === 0 ? wc : pickC();
      addM(G.boxGeo(uw - 0.05, H, d - 1, 2.5), plasterMat(c), x, 0.5, 0, g); addM(G.boxGeo(uw - 0.05, 0.5, d - 0.9, 0), mat(0x8a8272, { roughness: 1 }), x, 0.5, 0, g, false);
      addM(G.boxGeo(1.05, 2.2, 0.1, 0, false), M.doorM, x - 0.8, 1.6, fz + 0.03, g, false); addWindow(g, x + 0.9, 2.1, fz + 0.01, 0, 0.9, 1.1); addWindow(g, x, 0.5 + h + 0.9, fz + 0.01, 0, 1.5, 1.1);
      addM(G.boxGeo(uw - 0.3, 0.22, 1.6, 2), M.concrete, x, 0, fz + 0.9, g); addM(G.boxGeo(uw - 0.5, 0.7, 0.06, 0, false), M.steel, x, 0.95, fz + 1.6, g, false);
      addM(G.boxGeo(0.7, 0.5, 0.4, 0), M.white, x + 0.7, 0.5 + h + 1.2, fz + 0.25, g, false); addM(G.boxGeo(0.06, H, d - 0.8, 0), mat(0xb8b2a2), x + uw / 2, 0.5, 0, g, false);
      addM(G.gableGeo(uw - 0.6, 1.8, 0.9, 0.3), roofM, x, 3.1, fz + 1.2, g, false); for (const sx of [-1, 1]) addM(G.cyl(0.06, 2.6, 6), M.white, x + sx * (uw / 2 - 0.5), 0.5, fz + 1.9, g, false);
      addM(G.boxGeo(uw - 0.4, 0.3, 0.2, 0), M.concrete, x, 0.18, fz + 3.2, g, false); railQuad(g, i === 1 ? M.gate : M.rail, uw - 0.4, 1.3, x, 0.48, fz + 3.2); addM(G.boxGeo(0.9, 0.5, 0.9, 0), mat(0x3f7a3c), x + uw / 2 - 0.9, 0.5, fz + 2.6, g, false); }
    addM(G.gableGeo(w, d - 1, 2.3, 0.55), roofM, 0, 0.5 + H, 0, g); eaves(g, w, d - 1, 0.55, 0.5 + H, 0, 0, true, M.fascia, 2.3);
    if (r() < 0.6) { const car = G.carObj([0xcfd2d6, 0x1c3f7a, 0x222428, 0x8a1c1c][Math.floor(r() * 4)], M); car.position.set(-w / 2 + uw / 2, 0, d / 2 + 3.2); car.rotation.y = 1.5708 * (r() < 0.5 ? 1 : 0) + 0; g.add(car); }
  } else if (sty === 3) { // semi-D: mirrored pair, each half its own colour and hip roof
    const H = h + 1.6, hw = w / 2 - 0.03, fz = d / 2;
    for (const sd of [-1, 1]) { const x = sd * (w / 4 + 0.015), c = sd < 0 ? wc : pickC();
      addM(G.boxGeo(hw, H, d, 2.5), plasterMat(c), x, 0.5, 0, g); addM(G.boxGeo(hw + 0.05, 0.7, d + 0.05, 2), mat(0x8a8272, { roughness: 1 }), x, 0.5, 0, g, false);
      addM(G.hipRoofGeo(w / 2, d, 2.5, 0.55), roofM, x, 0.5 + H, 0, g); eaves(g, w / 2, d, 0.55, 0.5 + H, x);
      addM(G.boxGeo(1.2, 2.2, 0.1, 0, false), M.doorM, x - sd * 0.7, 1.6, fz + 0.03, g, false); addWindow(g, x + sd * 0.9, 2.1, fz + 0.01, 0, 1.0, 1.1); addWindow(g, x, 0.5 + h + 0.8, fz + 0.01, 0, 1.6, 1.1);
      addM(G.boxGeo(hw - 0.5, 0.2, 2.0, 0), M.concrete, x, 0.5 + h - 0.3, fz + 1.1, g, false); for (const sx of [-1, 1]) addM(G.cyl(0.09, h - 0.8, 8), M.white, x + sx * (hw / 2 - 0.4), 0.5, fz + 2.0, g);
      addM(G.boxGeo(hw, 0.9, 0.16, 2), plasterMat(0xe8e2d2), x, 0, fz + 3.6, g); railQuad(g, M.rail, hw - 0.2, 0.8, x, 0.9, fz + 3.6); addM(G.boxGeo(hw - 0.4, 0.14, 1.8, 0), M.steel, x, 0.5 + h + 0.1, fz + 1.0, g, false); addM(G.boxGeo(0.9, 0.9, 0.9, 0), mat(0x3f7a3c), x - sd * (hw / 2 - 0.8), 0.5, fz + 2.8, g, false); addM(G.boxGeo(0.9, 0.9, 0.9, 0), mat(0x4a8a44), x + sd * (hw / 2 - 0.8), 0.5, fz + 2.8, g, false); addM(G.boxGeo(0.7, 0.5, 0.4, 0), M.white, x + sd * 1.8, 0.5 + h + 0.5, fz + 0.25, g, false);
      if (r() < 0.6) { const car = G.carObj([0xcfd2d6, 0x1c3f7a, 0x222428, 0x8a1c1c][Math.floor(r() * 4)], M); car.scale.setScalar(0.92); car.position.set(x, 0, fz + 6.5); car.rotation.y = Math.PI; g.add(car); } }
  } else { // modern box: flat slab roof, glass strip, timber cladding, cantilever upper floor
    const H = h + 2.2, c = wc;
    addM(G.boxGeo(w, H - 2.6, d, 2.5), plasterMat(c), 0, 0.5, 0, g); addM(G.boxGeo(w * 0.72, 2.8, d * 0.8, 2.5), plasterMat(0xf4f2ec), w * 0.1, 0.5 + H - 2.6, 0.5, g);
    addM(G.boxGeo(w * 0.28, 2.8, d * 0.8, 0), woodTint(0x9c7a4c), -w * 0.4, 0.5 + H - 2.6, 0.5, g, false);
    addM(G.boxGeo(w + 0.9, 0.3, d + 0.9, 0), mat(0x3a3d42), 0, 0.5 + H + 0.2, 0, g); addM(G.boxGeo(w * 0.8, 0.3, d * 0.8 + 0.6, 0), mat(0x3a3d42), w * 0.1, 0.5 + H - 2.6 - 0.02, 0.5, g, false);
    addM(G.boxGeo(w * 0.62, 1.5, 0.12, 0, false), M.glass, w * 0.1, 0.5 + H - 1.2, d / 2 + 0.55, g, false); addM(G.boxGeo(w * 0.6, 1.9, 0.12, 0, false), M.glass, w * 0.12, 2.0, d / 2 + 0.03, g, false);
    addM(G.boxGeo(1.2, 2.3, 0.1, 0, false), mat(0x2b2b2e), -w / 2 + 1.5, 1.65, d / 2 + 0.05, g, false);
    addM(G.boxGeo(w * 0.8, 0.12, 2.6, 0), mat(0x3a3d42), -w * 0.1, 3.2, d / 2 + 1.5, g, false); for (const sx of [-w * 0.45, w * 0.25]) addM(G.cyl(0.06, 2.7, 6), M.steel, sx, 0.5, d / 2 + 2.7, g);
    addM(G.boxGeo(w + 4, 1.2, 0.2, 0), mat(0x9c9588), 0, 0, d / 2 + 3.6, g); railQuad(g, M.rail, w + 3.8, 0.6, 0, 1.2, d / 2 + 3.6, 0, 1.5);
    if (r() < 0.7) { const car = G.carObj([0x222428, 0xe8e8e8, 0x5a5e66][Math.floor(r() * 3)], M); car.position.set(w * 0.1, 0, d / 2 + 6.2); car.rotation.y = Math.PI; g.add(car); }
  }
  const t = r() < 0.6 ? G.palmObj(1.25 + r() * 0.4, li, M) : G.treeObj(1.2 + r() * 0.6, li, M); t.position.set(w / 2 + 3.4, 0, -d / 2 + 1.2); t.rotation.y = r() * 6; g.add(t);
}
const lotTreeMeshes: Record<number, any[]> = {};
const SHOPLAMP = new THREE.MeshBasicMaterial({ color: 0x22dd55 });
const SHOPS: { g: any; body: any; w: number; d: number }[] = [];
const shopNames = ["KEDAI RUNCIT", "MINI MART", "WARUNG MAKAN", "KEDAI BARANG"];
const shopLook: [string, string, string][] = [["Barangan harian · Buka setiap hari", "#14416f", "#e0a526"], ["Runcit · Minuman sejuk · Topup", "#0f5a3a", "#e33d3d"], ["Nasi campur · Roti canai · Teh tarik", "#7a1f1f", "#f2b632"], ["Perkakasan · Elektrik · Paip", "#2b2f6b", "#35b3e8"]];
getLots().forEach((l, li) => {
  const [x, z] = P(l.x, l.y), r = rnd(li * 131 + 7), g = new THREE.Group(); g.position.set(x, BASE, z); scene.add(g);
  if (l.kind === "empty") { g.userData.keep = true; lotTreeMeshes[li] = []; const n = 2 + (r() < 0.5 ? 1 : 0); for (let i = 0; i < n; i++) { const t = r() < 0.45 ? G.palmObj(1.25 + r() * 0.45, li * 10 + i, M) : G.treeObj(1.3 + r() * 0.6, li * 10 + i, M); t.position.set((r() - 0.5) * 18, 0, (r() - 0.5) * 14); t.rotation.y = r() * 6; g.add(t); lotTreeMeshes[li].push(t); } bakeInto(g, 0, 1e9); lotTreeMeshes[li] = [g]; return; }
  const w = l.w, d = l.d, h = l.h;
  if (l.kind === "shop") {
    // the shop building itself sits in its own group, so a realistic model (models/manifest.json, kind "shop") can replace it
    const body = new THREE.Group(); body.userData.keep = true; g.add(body);
    addM(G.boxGeo(w + 0.3, 0.5, d + 0.3, 3), M.concrete, 0, 0, 0, body);
    addM(G.boxGeo(w, h, d, 2.5), plasterMat(0xf2f1ec), 0, 0.5, 0, body); addM(G.boxGeo(w + 0.12, 0.9, d + 0.12, 0), mat(0x1f4e9c), 0, 0.5 + h - 1.6, 0, body, false);
    addM(G.gableGeo(w, d, 2.4, 0.7), M.metal, 0, 0.5 + h, 0, body); addM(G.boxGeo(w * 0.9, 0.5, 2.2, 0), M.concrete, 0, 0.5 + h, d / 2 + 0.1, body, false);
    addM(G.boxGeo(w - 2, 3, 0.15, 0, false), M.glass, 0, 2.0, d / 2 + 0.05, body, false); addM(G.boxGeo(w - 1.6, 3.3, 0.1, 0, false), mat(0x222a33), 0, 2.0, d / 2 + 0.0, body, false);
    for (let k = 0; k < 3; k++) { const pc = G.carObj([0xcfd2d6, 0x8a1c1c, 0x222428][k], M); pc.scale.setScalar(0.85); pc.position.set(-w / 2 + 2 + k * 3, 0, d / 2 + 4); pc.rotation.y = 1.57 + 0.1 * k; g.add(pc); }
    const awn = addM(G.boxGeo(w - 1, 0.1, 2.0, 0), mat(0xb8362e), 0, 4.1, d / 2 + 1.0, body); awn.rotation.x = 0.28;
    { const [sub, bg, ac] = shopLook[li % shopLook.length], st = G.toTex(G.shopSignCanvas(shopNames[li % shopNames.length], sub, bg, ac, (w - 3) / 1.3));   // lightbox sign, lit after dark
      const sm = new THREE.MeshStandardMaterial({ map: st, emissive: lin(0xffffff), emissiveMap: st, emissiveIntensity: 0, roughness: 0.35 }); SIGNS.push(sm);
      addM(G.boxGeo(w - 2.8, 1.5, 0.3, 0, false), M.steel, 0, 5.4, d / 2 + 0.12, body, false); addM(G.boxGeo(w - 3, 1.3, 0.05, 0, false), sm, 0, 5.4, d / 2 + 0.3, body, false); }
    // shopfront: aluminium mullions + transom, roller-shutter box, five-foot-way columns, parapet hiding the roof
    for (let k = 0; k <= 5; k++) addM(G.boxGeo(0.09, 3, 0.09, 0, false), M.steel, -(w - 2) / 2 + k * (w - 2) / 5, 2.0, d / 2 + 0.16, body, false);
    addM(G.boxGeo(w - 2, 0.09, 0.09, 0, false), M.steel, 0, 2.85, d / 2 + 0.16, body, false); addM(G.boxGeo(w - 1.4, 0.45, 0.45, 0, false), M.shutter, 0, 3.78, d / 2 + 0.22, body, false); addM(G.boxGeo(w - 1.8, 0.3, 0.04, 0, false), M.shutter, 0, 3.42, d / 2 + 0.22, body, false);
    for (const sx of [-1, 1]) addM(G.boxGeo(0.35, 3.4, 0.35, 0), M.white, sx * (w / 2 - 0.5), 0.5, d / 2 + 1.9, body);
    addM(G.boxGeo(w + 0.3, 1.4, 0.22, 2), plasterMat(0xf2f1ec), 0, 0.5 + h, d / 2 + 1.1, body); addM(G.boxGeo(w + 0.5, 0.12, 0.36, 0), M.concrete, 0, 1.9 + h, d / 2 + 1.1, body, false); eaves(body, w, d, 0.7, 0.5 + h, 0, 0, true, M.fascia, 2.4);
    addM(G.boxGeo(2, 1.2, 1.2, 0), M.metal, w / 2 + 1.5, 0.0, d / 2 - 1, body);   // AC / gas box
    addM(G.boxGeo(1.6, 0.28, 0.1, 0, false), SHOPLAMP, w / 2 - 2.2, 4.6, d / 2 + 0.25, body, false);   // BUKA/TUTUP lamp (green/red by clock)
    bakeInto(body, 0, 1e9); SHOPS.push({ g, body, w, d });
    return;
  }
  addM(G.boxGeo(w + 0.25, 0.5, d + 0.25, 3), M.concrete, 0, 0, 0, g);
  const PAST = [0xf1e6c8, 0xdfe9d9, 0xa9d6c2, 0xbfdaea, 0xf5d9c4, 0xeae4d6, 0xf3efe0, 0xc9e2c4]; const wc = PAST[Math.floor(r() * PAST.length)];
  { const q = rnd(li * 977 + 3)(), sty = q < 0.28 ? 0 : q < 0.48 ? 1 : q < 0.68 ? 2 : q < 0.84 ? 3 : 4; if (sty > 0) { buildHouseVariant(g, sty, w, d, h, r, wc, li); return; } }
  addM(G.boxGeo(w, h, d, 2.5), plasterMat(wc), 0, 0.5, 0, g); addM(G.boxGeo(w + 0.08, 0.7, d + 0.08, 2), mat(0x8a8272, { roughness: 1 }), 0, 0.5, 0, g, false);
  addM(G.boxGeo(w + 1.2, 0.22, 0.5, 0), mat(0xb35a3c), 0, 0.5 + h + 0.15, d / 2 + 0.5, g, false);
  { const px = -w / 2 + 2.2 + w * 0.2; addM(G.boxGeo(3.4, 0.2, 2.2, 0), M.concrete, px, 0.5 + h - 0.5, d / 2 + 1.3, g, false); for (const s of [-1.5, 1.5]) addM(G.cyl(0.1, h - 0.9, 8), M.white, px + s, 0.5, d / 2 + 2.2, g); }
  const roof = addM(G.hipRoofGeo(w, d, 2.6 + r() * 0.6, 0.6), roofFor(li, true), 0, 0.5 + h, 0, g); eaves(g, w, d, 0.6, 0.5 + h); roof.receiveShadow = false; addM(G.boxGeo(w * 0.55, 0.16, 0.3, 0), mat(0x7a3a28), 0, 0.5 + h + 2.5, 0, g, false);
  addM(G.boxGeo(0.7, 1.6, 0.7, 1), M.brick, (r() - 0.5) * w * 0.4, 0.5 + h + 1.0, (r() - 0.5) * 2, g);
  addWindow(g, -w / 4, 2.2, d / 2 + 0.01, 0); addWindow(g, w / 4 + 0.6, 2.2, d / 2 + 0.01, 0); addWindow(g, -w / 4, 2.2, -d / 2 - 0.01, Math.PI); addWindow(g, w / 4, 2.2, -d / 2 - 0.01, Math.PI); addWindow(g, w / 2 + 0.01, 2.2, 0, Math.PI / 2); addWindow(g, -w / 2 - 0.01, 2.2, 0, -Math.PI / 2);
  addM(G.boxGeo(1.5, 2.3, 0.1, 0, false), M.frame, -w / 2 + 2.2 + w * 0.2, 1.65, d / 2 + 0.02, g, false); addM(G.boxGeo(1.2, 2.15, 0.1, 0, false), M.doorM, -w / 2 + 2.2 + w * 0.2, 1.62, d / 2 + 0.06, g, false);
  addM(G.boxGeo(2.2, 0.25, 1.2, 2), M.concrete, -w / 2 + 2.2 + w * 0.2, 0, d / 2 + 0.7, g);
  addM(G.boxGeo(w * 0.8, 0.8, 0.55, 1), M.leafB, 0, 0, d / 2 + 2.2, g);
  { // low front wall + gate posts, water tank on stilts, AC unit, carport roof
    const fz = d / 2 + 3.4, fw = w + 6, gw = 4.4; addM(G.boxGeo(fw - gw, 0.9, 0.18, 2), plasterMat(0xe8e2d2), gw / 2, 0, fz, g); for (const sx of [-fw / 2, -fw / 2 + gw, gw / 2, fw / 2]) addM(G.boxGeo(0.35, 1.95, 0.35, 0), M.concrete, sx, 0, fz, g);
    railQuad(g, M.rail, fw - gw - 0.4, 0.95, gw / 2, 0.9, fz); railQuad(g, M.gate, gw - 0.4, 1.75, -fw / 2 + gw / 2, 0.1, fz + 0.12);   // pagar besi on the wall + sliding gate at the driveway
    addM(G.cyl(0.9, 1.5, 12), mat(0x2d5a8a, { roughness: 0.5 }), -w / 4, 0.5 + h + 1.6, -d / 4, g); for (const [ax, az] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) addM(G.cyl(0.06, 1.6, 6), M.steel, -w / 4 + ax, 0.5 + h, -d / 4 + az, g);
    addM(G.boxGeo(0.9, 0.6, 0.45, 0), M.white, w / 2 + 0.3, 1.2, d / 4, g);
    if (r() < 0.55) { addM(G.boxGeo(3.6, 0.15, 5.6, 0), M.metal, -w / 2 - 2.6, 2.6, d / 2 - 1.5, g, false); for (const [cx, cz] of [[-1.6, -2.6], [1.6, -2.6], [-1.6, 2.6], [1.6, 2.6]]) addM(G.cyl(0.07, 2.6, 6), M.white, -w / 2 - 2.6 + cx, 0, d / 2 - 1.5 + cz, g); } }
  const t = r() < 0.6 ? G.palmObj(1.25 + r() * 0.4, li, M) : G.treeObj(1.2 + r() * 0.6, li, M); t.position.set(w / 2 + 3.2, 0, -d / 2 + 1); t.rotation.y = r() * 6; g.add(t);
  if (r() < 0.55) { const car = G.carObj([0x8a1c1c, 0x1c3f7a, 0xcfd2d6, 0x222428, 0x2f5a3a][Math.floor(r() * 5)], M); car.position.set(-w / 2 - 2.6, 0, d / 2 - 1.5); car.rotation.y = 0.05; g.add(car); }
});
{ const [dx, dz] = P(28, 28); const wh = new THREE.Group(); wh.position.set(dx, BASE, dz); scene.add(wh); addM(G.boxGeo(22, 7.5, 14, 3), M.metal, 0, 0, 0, wh); addM(G.boxGeo(22.4, 0.5, 14.4, 3), M.concrete, 0, 7.5, 0, wh);
  addM(G.boxGeo(8, 5, 0.2, 0), mat(0x2b3a4a), 0, 0, 7.1, wh); addM(G.boxGeo(9, 1.2, 0.2, 0, false), new THREE.MeshStandardMaterial({ map: G.toTex(G.signCanvas("DEPOT BAHAN", "#8a2b0b")) }), 0, 8.2, 7.2, wh, false);
  const [tx, tz] = P(372, 372); const th = new THREE.Group(); th.position.set(tx, BASE, tz); scene.add(th); addM(G.boxGeo(18, 9, 12, 3), plasterMat(0xe2dccd), 0, 0, 0, th); addM(G.hipRoofGeo(18, 12, 3, 0.8), M.roofT, 0, 9, 0, th);
  for (let i = -2; i <= 2; i++) addM(G.cyl(0.35, 8, 10), M.white, i * 3.4, 0, 6.8, th); addM(G.boxGeo(19, 0.5, 3, 2), M.concrete, 0, 8.2, 6.8, th); addM(G.cyl(0.05, 8, 6), M.steel, 10.5, 0, 6, th); }
// ---- community facilities (a real suburb has them): surau, klinik, sekolah, taman permainan
{ const sg = (t: string, bg: string) => new THREE.MeshStandardMaterial({ map: G.toTex(G.signCanvas(t, bg)) }), put = (x: number, z: number) => { const [px, pz] = P(x, z); const gr = new THREE.Group(); gr.position.set(px, BASE, pz); scene.add(gr); return gr; };
  { const s = put(372, 28), cream = plasterMat(0xf0ead8); addM(G.boxGeo(18, 6, 13, 3), cream, 0, 0, 0, s); addM(G.boxGeo(18.6, 0.5, 13.6, 0), M.concrete, 0, 6, 0, s);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x2f7a4f, { metalness: 0.4, roughness: 0.35 })); dome.position.set(0, 6.5, 0); dome.castShadow = true; s.add(dome); addM(G.cyl(0.08, 2.2, 6), mat(0xd9b84a, { metalness: 0.8, roughness: 0.3 }), 0, 10.7, 0, s);
    addM(G.cyl(0.9, 15, 12), cream, -11.5, 0, 4, s); addM(G.cyl(1.25, 0.6, 12), M.concrete, -11.5, 10.5, 4, s); const md = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x2f7a4f, { metalness: 0.4, roughness: 0.35 })); md.position.set(-11.5, 15.1, 4); s.add(md); addM(G.cyl(0.05, 1.4, 6), mat(0xd9b84a, { metalness: 0.8 }), -11.5, 16.2, 4, s);
    for (let i = -2; i <= 2; i++) { addM(G.boxGeo(1.6, 3.4, 0.1, 0, false), M.glass, i * 3.2, 2.7, 6.55, s, false); addM(G.boxGeo(0.4, 5, 0.4, 0), M.concrete, i * 3.2 + 1.6, 0, 7.0, s); }
    addM(G.boxGeo(14, 0.4, 2.4, 0), M.concrete, 0, 5.2, 7.2, s, false); addM(G.boxGeo(6, 1.1, 0.2, 0, false), sg("SURAU AL-AMIN", "#1f5a3a"), 0, 7.6, 6.7, s, false); }
  { const k = put(28, 372); addM(G.boxGeo(20, 7.5, 11, 3), plasterMat(0xf4f4f2), 0, 0, 0, k); addM(G.boxGeo(20.6, 0.5, 11.6, 0), M.concrete, 0, 7.5, 0, k);
    addM(G.boxGeo(20.2, 1.0, 11.2, 0), mat(0x1f8a9a), 0, 5.6, 0, k, false); for (let i = -3; i <= 3; i++) { addM(G.boxGeo(1.4, 1.5, 0.1, 0, false), M.glass, i * 2.8, 3.0, 5.55, k, false); addM(G.boxGeo(1.4, 1.5, 0.1, 0, false), M.glass, i * 2.8, 6.2, 5.55, k, false); }
    addM(G.boxGeo(4, 3, 0.1, 0, false), M.glass, 0, 1.7, 5.56, k, false); addM(G.boxGeo(6, 0.3, 2.6, 0), M.concrete, 0, 3.6, 6.8, k, false); const cr = mat(0xd22b2b, { emissive: lin(0x550000) }); addM(G.boxGeo(1.8, 0.6, 0.2, 0, false), cr, -7, 8.6, 5.5, k, false); addM(G.boxGeo(0.6, 1.8, 0.2, 0, false), cr, -7, 8.6, 5.5, k, false);
    addM(G.boxGeo(7, 1.0, 0.2, 0, false), sg("KLINIK KESIHATAN", "#126b7a"), 0, 8.8, 5.7, k, false);
    const amb = new THREE.Group(); addM(G.boxGeo(2.1, 1.7, 5.2, 0), mat(0xf4f4f4, { roughness: 0.4 }), 0, 0.5, 0, amb); addM(G.boxGeo(2.12, 0.3, 5.22, 0), cr, 0, 1.1, 0, amb, false); addM(G.boxGeo(1.9, 0.6, 1.3, 0, false), M.glass, 0, 1.9, 1.6, amb, false); for (const [x, z] of [[-1, 1.7], [1, 1.7], [-1, -1.7], [1, -1.7]]) { const w2 = addM(G.cyl(0.4, 0.3, 12, false), M.tyre, x, 0.4, z, amb); w2.rotation.z = Math.PI / 2; } amb.position.set(10, 0, 12); amb.rotation.y = 0.2; k.add(amb); }
  { const sc = put(28, 200); const wallM = plasterMat(0xf3ecd8); addM(G.boxGeo(34, 4.2, 9, 3), wallM, 0, 0, 0, sc); addM(G.boxGeo(34, 4.2, 9, 3), wallM, 0, 4.4, 0, sc); addM(G.boxGeo(34.6, 0.4, 9.6, 0), M.concrete, 0, 4.2, 0, sc); addM(G.hipRoofGeo(34, 9, 2.6, 0.9), M.roofT, 0, 8.6, 0, sc);
    for (let i = -7; i <= 7; i++) for (const yy of [2.2, 6.6]) addM(G.boxGeo(1.3, 1.3, 0.1, 0, false), M.glass, i * 2.3, yy, 4.55, sc, false);
    addM(G.boxGeo(34, 0.3, 2.2, 0), M.concrete, 0, 4.0, 5.6, sc, false); for (let i = -7; i <= 7; i += 2) addM(G.cyl(0.1, 4, 6), M.white, i * 2.3, 0, 6.5, sc);
    addM(G.boxGeo(8, 1.3, 0.2, 0, false), sg("SK TAMAN HARMONI", "#1a4f9c"), 0, 9.0, 4.7, sc, false);
    const fld = addM(G.boxGeo(30, 0.06, 20, 0), mat(0x5a8a34, { roughness: 1 }), 0, 0.0, 22, sc); fld.castShadow = false; for (const fx of [-15, 15]) { addM(G.cyl(0.07, 2.4, 6), M.white, fx, 0, 22, sc); addM(G.boxGeo(0.06, 0.06, 4, 0), M.white, fx, 2.4, 22, sc, false); }
    addM(G.cyl(0.07, 9, 6), M.steel, 20, 0, 9, sc); addM(G.boxGeo(2.4, 1.4, 0.03, 0, false), mat(0xcc1f2e, { side: THREE.DoubleSide }), 21.3, 8.2, 9, sc, false); }
  { const pk = put(372, 200), wd = mat(0xb08a58, { roughness: 0.9 }), red = mat(0xc83a2a), blu = mat(0x2f6db5);
    addM(G.boxGeo(26, 0.05, 22, 0), mat(0x6a9a3c, { roughness: 1 }), 0, 0, 0, pk).castShadow = false; addM(G.boxGeo(3, 0.07, 24, 0), mat(0xcfc7b4, { roughness: 1 }), 0, 0, 0, pk, false);
    for (const sx of [-1, 1]) { addM(G.boxGeo(0.14, 3.2, 0.14, 0), M.steel, -6 + sx * 1.6, 0, -4, pk); } addM(G.boxGeo(3.6, 0.14, 0.14, 0), M.steel, -6, 3.2, -4, pk, false); for (const sx of [-0.7, 0.7]) { addM(G.boxGeo(0.03, 2.5, 0.03, 0, false), M.steel, -6 + sx, 1.9, -4, pk, false); addM(G.boxGeo(0.5, 0.06, 0.3, 0), red, -6 + sx, 0.6, -4, pk, false); }
    addM(G.boxGeo(1.6, 0.12, 1.6, 0), blu, 6, 2.0, -5, pk); for (const [ax, az] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) addM(G.boxGeo(0.12, 2.0, 0.12, 0), M.steel, 6 + ax, 0, -5 + az, pk); const sl = addM(G.boxGeo(0.9, 0.08, 3.4, 0), M.metal, 6, 1.0, -2.8, pk, false); sl.rotation.x = 0.55; addM(G.boxGeo(2, 0.1, 0.8, 0), wd, -2, 0.5, 6, pk); addM(G.boxGeo(2, 0.6, 0.1, 0), wd, -2, 0.9, 6.35, pk, false);
    for (const [tx, tz] of [[-9, 8], [9, 7], [8, -9], [-10, -8]]) { const t = G.treeObj(1.4 + (tx + tz) % 3 * 0.1, tx * 7 + tz, M); t.position.set(tx, 0, tz); pk.add(t); } const pl = G.palmObj(1.5, 33, M); pl.position.set(0, 0, 10); pk.add(pl); }
}



// ---- utility poles + overhead wires along the roads
{ const pole = mat(0x6b5a48, { roughness: 1 }), wire = mat(0x15181a, { roughness: 0.6 });
  for (let k = 0; k < GRID.length; k++) { const gz = GRID[k] - C + ROAD_W / 2 + 2.2, step = 40, n = Math.floor((WORLD - 40) / step);
    let prev: number | null = null; for (let i = -n / 2; i <= n / 2; i++) { const x = i * step;
      addM(G.cyl(0.14, 9, 8), pole, x, 0, gz, scene); addM(G.boxGeo(0.12, 0.12, 2.2, 0), pole, x, 8.4, gz, scene, false); addM(G.boxGeo(0.12, 0.12, 2.2, 0), pole, x, 7.7, gz, scene, false);
      if (prev !== null) for (const zo of [-0.9, 0, 0.9]) { const wv = addM(G.boxGeo(step, 0.035, 0.035, 0, false, 4), wire, (x + prev) / 2, 8.2 - Math.abs(zo) * 0.0, gz + zo, scene, false); wv.castShadow = false; }
      prev = x; } } }
const DECALS: any[] = [];
// ---- realism pass: ground variation decals, road wear, contact shadows, scattered far houses
{ const dr = rnd(4242), mk = (rgb: string) => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!, gr = x.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, rgb + "0.55)"); gr.addColorStop(1, rgb + "0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; };
  const dm = [mk("rgba(150,150,60,"), mk("rgba(30,60,20,"), mk("rgba(140,110,70,"), mk("rgba(90,120,40,")].map(t => new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); DECALS.push(...dm);
  for (let i = 0; i < GRID.length - 1; i++) for (let j = 0; j < GRID.length - 1; j++) { const cx = (GRID[i] + GRID[i + 1]) / 2 - C, cz = (GRID[j] + GRID[j + 1]) / 2 - C, s = GRID[i + 1] - GRID[i] - ROAD_W - 6;
    for (let k = 0; k < 14; k++) { const sz = 8 + dr() * 26, d = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz * (0.6 + dr() * 0.8)), dm[Math.floor(dr() * 4)]); d.rotation.x = -Math.PI / 2; d.rotation.z = dr() * 6; d.position.set(cx + (dr() - 0.5) * s, 0.185, cz + (dr() - 0.5) * s); d.renderOrder = 1; scene.add(d); } }
  const asp = new THREE.MeshBasicMaterial({ color: 0x1c1e20, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  GRID.forEach(gv => { for (let k = 0; k < 9; k++) { const along = (dr() - 0.5) * (WORLD - 40), off = (dr() - 0.5) * (ROAD_W - 3), a = new THREE.Mesh(new THREE.PlaneGeometry(2 + dr() * 7, 1.5 + dr() * 3), asp), b = a.clone(); a.rotation.x = b.rotation.x = -Math.PI / 2; a.position.set(along, 0.092, gv - C + off); b.position.set(gv - C + off, 0.092, along); b.rotation.z = Math.PI / 2; scene.add(a, b); } });
  const sh = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false, map: (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!, g2 = x.createRadialGradient(32, 32, 14, 32, 32, 32); g2.addColorStop(0, "rgba(0,0,0,1)"); g2.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g2; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })() });
  getLots().forEach(l => { if (l.kind === "empty") return; const [x, z] = P(l.x, l.y), q = new THREE.Mesh(new THREE.PlaneGeometry(l.w + 6, l.d + 6), sh); q.rotation.x = -Math.PI / 2; q.position.set(x, BASE + 0.03, z); q.renderOrder = 2; scene.add(q); });
  // far scattered houses among the tree belt (instanced boxes + hip roofs)
  const nH = 90, bodyG = new THREE.BoxGeometry(9, 4, 7), roofG = G.hipRoofGeo(9, 7, 2.4, 0.5), bI = new THREE.InstancedMesh(bodyG, mat(0xeee6d2), nH), rI = new THREE.InstancedMesh(roofG, M.roofT, nH), o = new THREE.Object3D();
  for (let i = 0; i < nH; i++) { const a = dr() * 6.283, rr = 270 + dr() * 420, y = 2; o.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); o.rotation.set(0, dr() * 3.14, 0); o.scale.setScalar(0.9 + dr() * 0.6); if (!landClear(o.position.x, o.position.z, 6)) o.scale.setScalar(0); o.updateMatrix(); bI.setMatrixAt(i, o.matrix); o.position.y = 4; o.updateMatrix(); rI.setMatrixAt(i, o.matrix); }
  bI.frustumCulled = rI.frustumCulled = false; scene.add(bI, rI); }
// occupied ground (houses, shops, facilities, every lot incl. future building sites) so yard greenery never grows through anything
const OCC: number[][] = [];
function collectOcc(from: number) { const b = new THREE.Box3(); for (const o of scene.children.slice(from)) { if (o.isInstancedMesh || o.isLight || o.isSprite) continue; b.setFromObject(o); if (b.isEmpty()) continue;
  const ex = b.max.x - b.min.x, ez = b.max.z - b.min.z; if (b.max.y - b.min.y < 0.3 || Math.max(ex, ez) > 70) continue; OCC.push([b.min.x - 1.5, b.min.z - 1.5, b.max.x + 1.5, b.max.z + 1.5]); } }
collectOcc(BAKE_FROM); getLots().forEach(l => { const [x, z] = P(l.x, l.y); OCC.push([x - l.w / 2 - 6, z - l.d / 2 - 5, x + l.w / 2 + 6, z + l.d / 2 + 9]); });
{ const r = bakeInto(scene, BAKE_FROM, isLowEnd ? 1e9 : 200, bendW); console.log("[bake]", r.merged, "meshes ->", r.chunks, "chunks"); }
// ------------------------------------------------------------------ construction sites (stages DERIVED from simulation state: R06)
const W = 14, D = 10, FH = 3.2, H = FH * 2, MAXS = 40;
const dirtOver = (g: any, m: any) => addM(new THREE.PlaneGeometry(SITE.w, SITE.d), m, 0, 0.02, 0, g, false);
const pileC: Record<string, any> = {};
const PILE_MAX: Record<string, number> = { cement: 40, steel: 6, gravel: 20, timber: 12, brick: 30, roofTile: 4, pipeWire: 6, paint: 3, floorTile: 5 };
const signTexCache: Record<number, any> = {};
class SiteView {
  idx: number; g = new THREE.Group(); trucks: any[] = []; P: any = {}; pl: any = {}; trees: any[] = []; gateGap = "+z";
  constructor(public site: any, idx: number) {
    this.idx = idx; const [sx0, sz0] = P(site.lot.x, site.lot.y); this.g.position.set(sx0, BASE, sz0); scene.add(this.g); const g = this.g, p = this.P, pl = this.pl;
    for (const k of ["slab", "col", "wall", "plaster", "roof", "scaf"]) pl[k] = clipPlane(0);
    const dm = M.dirt.clone(); dm.transparent = true; dm.opacity = 0; p.dirt = dirtOver(g, dm); (p.dirt as any).rotation.x = -Math.PI / 2; p.dirt.material.map = tex.dirt.clone(); p.dirt.material.map.needsUpdate = true; p.dirt.material.map.repeat.set(5, 4);
    if (site.lotIndex < 0) this.trees = [[-11, -7], [-10, 6], [10, -8], [11, 5], [-3, -9], [4, 8], [-8, 0], [9, 0]].map(([x, z], i) => { const t = G.treeObj(0.85 + (i % 3) * 0.12, i + 1, M); t.position.set(x, 0, z); g.add(t); return t; });
    // fence (corrugated sheets) with gate gap on the road side
    const dx = site.gate[0] - site.lot.x, dy = site.gate[1] - site.lot.y; const gateSide = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "E" : "W") : (dy > 0 ? "S" : "N");
    const fm = M.metal; const hw = SITE.w / 2, hd = SITE.d / 2;
    const seg = (cx: number, cz: number, len: number, alongX: boolean) => { const m = addM(G.boxGeo(alongX ? len : 0.12, 2.0, alongX ? 0.12 : len, 1), fm, cx, 0, cz, g); return m; };
    const side = (name: string, cx: number, cz: number, len: number, alongX: boolean) => { if (name !== gateSide) seg(cx, cz, len, alongX); else { const gap = 6, half = (len - gap) / 2; seg(alongX ? cx - gap / 2 - half / 2 : cx, alongX ? cz : cz - gap / 2 - half / 2, half, alongX); seg(alongX ? cx + gap / 2 + half / 2 : cx, alongX ? cz : cz + gap / 2 + half / 2, half, alongX); } };
    side("N", 0, -hd, SITE.w, true); side("S", 0, hd, SITE.w, true); side("W", -hw, 0, SITE.d, false); side("E", hw, 0, SITE.d, false);
    const sgt = new THREE.MeshStandardMaterial({ map: G.toTex(G.signCanvas(`PROJEK RUMAH #${site.id}`, "#e6a800", "#111")) }); const sb = addM(G.boxGeo(7, 1.4, 0.08, 0, false), sgt, 0, 1.1, gateSide === "S" ? -hd - 0.1 : hd + 0.1, g, false); if (gateSide === "S") sb.rotation.y = Math.PI;
    // excavation
    p.pit = addM(G.boxGeo(W + 2, 0.06, D + 2, 3), mat(0x2d2018, { roughness: 1 }), 0, 0.03, 0, g, false);
    p.mounds = [-1, 1].map(s => { const m = addM(new THREE.ConeGeometry(2.8, 1.8, 10), M.dirt, s * 10.2, 0.9, s * 5.5, g); return m; });
    // structure
    p.slab = addM(G.boxGeo(W + 1, 0.7, D + 1, 2), clipMat(M.concrete, pl.slab), 0, 0, 0, g);
    p.cols = []; for (const cx of [-W / 2 + 0.2, 0, W / 2 - 0.2]) for (const cz of [-D / 2 + 0.2, D / 2 - 0.2]) p.cols.push(addM(G.boxGeo(0.4, H, 0.4, 2), clipMat(M.concrete, pl.col), cx, 0.7, cz, g));
    p.rebar = []; for (const cx of [-W / 2 + 0.2, 0, W / 2 - 0.2]) for (const cz of [-D / 2 + 0.2, D / 2 - 0.2]) p.rebar.push(addM(G.cyl(0.02, 1.4, 6), M.rust, cx, 0.7 + H, cz, g, false));
    p.fl1 = addM(G.boxGeo(W, 0.25, D, 2), M.concrete, 0, FH + 0.6, 0, g); p.fl2 = addM(G.boxGeo(W, 0.25, D, 2), M.concrete, 0, H + 0.6, 0, g);
    const wallM = clipMat(M.brick, pl.wall), plM = (() => { const m = mat(0xf0e7d3, { map: tex.plaster, bumpMap: tex.plaster, bumpScale: 0.4 }); m.clippingPlanes = [pl.plaster]; m.clipShadows = true; return m; })();
    p.walls = []; p.plast = [];
    for (const [x, z, w, d] of [[0, -D / 2, W, 0.36], [0, D / 2, W, 0.36], [-W / 2, 0, 0.36, D], [W / 2, 0, 0.36, D]]) {
      p.walls.push(addM(G.boxGeo(w, H, d, 0.75), wallM, x, 0.7, z, g)); p.plast.push(addM(G.boxGeo(w + (w > 1 ? 0.04 : 0.08), H, d + (d > 1 ? 0.04 : 0.08), 2.5), plM, x, 0.7, z, g));
    }
    p.glass = []; for (let i = 0; i < 6; i++) for (const f of [-1, 1]) { const wg = new THREE.Group(); wg.position.set(-W / 2 + 2.2 + (i % 3) * 4.8, 1.9 + FH * Math.floor(i / 3) + 0.6, f * (D / 2 + 0.2)); wg.rotation.y = f > 0 ? 0 : Math.PI; addM(G.boxGeo(1.5, 1.3, 0.1, 0, false), M.frame, 0, 0, 0, wg, false); addM(G.boxGeo(1.3, 1.1, 0.06, 0, false), M.glass, 0, 0, 0.06, wg, false); g.add(wg); p.glass.push(wg); }
    p.door = addM(G.boxGeo(1.2, 2.15, 0.1, 0, false), M.doorM, 0, 1.75, D / 2 + 0.2, g, false);
    // roof: timber rafters first, tiles clipped upwards from the eaves
    p.rafters = new THREE.Group(); g.add(p.rafters); const rh = 3.0;
    for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) { const r = addM(G.boxGeo(0.12, 0.2, Math.hypot(D / 2 + 0.5, rh), 0), M.wood, i * (W / 6), H + 0.7 + rh / 2, s * (D / 4 + 0.25), p.rafters); r.rotation.x = s * Math.atan2(rh, D / 2 + 0.5); }
    addM(G.boxGeo(W + 1, 0.2, 0.2, 0), M.wood, 0, H + 0.7 + rh, 0, p.rafters);
    p.roof = addM(G.hipRoofGeo(W, D, rh, 0.6), clipMat(M.roofT, pl.roof), 0, H + 0.7, 0, g); p.roofH = rh; p.roof.receiveShadow = false;
    // scaffold
    p.scaf = new THREE.Group(); g.add(p.scaf); const sm = clipMat(M.steel, pl.scaf), pm = clipMat(M.wood, pl.scaf);
    for (const sz of [-1, 1]) { const zz = sz * (D / 2 + 1.1); for (let i = -4; i <= 4; i++) addM(G.cyl(0.04, H + 2.4, 6), sm, i * 1.75, 0, zz, p.scaf); for (let k = 1; k <= 4; k++) { addM(G.boxGeo(W + 2, 0.06, 0.06, 0, false), sm, 0, k * 2.0, zz, p.scaf); addM(G.boxGeo(W + 2, 0.05, 1.0, 0, false), pm, 0, k * 2.0 + 0.04, zz - sz * 0.5, p.scaf); } }
    for (const sx of [-1, 1]) { const xx = sx * (W / 2 + 1.1); for (let i = -2; i <= 2; i++) addM(G.cyl(0.04, H + 2.4, 6), sm, xx, 0, i * 2.2, p.scaf); for (let k = 1; k <= 4; k++) addM(G.boxGeo(0.06, 0.06, D + 2.4, 0, false), sm, xx, k * 2.0, 0, p.scaf); }
    // tower crane
    p.crane = new THREE.Group(); p.crane.position.set(-SITE.w / 2 + 2.2, 0, -SITE.d / 2 + 2.2); g.add(p.crane); const cr = mat(0xf0b400, { metalness: 0.3, roughness: 0.55 });
    for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) addM(G.cyl(0.07, 17, 6), cr, a, 0, b, p.crane);
    for (let k = 0; k < 8; k++) { const br = addM(G.boxGeo(1.3, 0.05, 0.05, 0, false), cr, 0, 1 + k * 2, 0.5, p.crane, false); br.rotation.z = (k % 2 ? 0.7 : -0.7); }
    p.jib = new THREE.Group(); p.jib.position.y = 17.2; p.crane.add(p.jib); addM(G.boxGeo(24, 0.5, 0.5, 0, false), cr, 6, 0.3, 0, p.jib, false); addM(G.boxGeo(6, 0.5, 0.5, 0, false), cr, -7, 0.3, 0, p.jib, false); addM(G.boxGeo(2, 1.4, 1.2, 0), mat(0x555a60), -9, -0.5, 0, p.jib, false); addM(G.boxGeo(1.4, 1.6, 1.4, 0), M.white, -0.4, 1.0, 0, p.jib, false);
    p.hook = addM(G.cyl(0.015, 8, 4, false), M.steel, 14, -3.6, 0, p.jib, false);
    // materials laydown (stack sizes follow real stock)
    const lay = new THREE.Group(); lay.position.set(-hw + 2.4, 0, hd - 2.4); g.add(lay); p.piles = {};
    const cellW = 2.6; const mk = (m: string, i: number) => {
      const pg = new THREE.Group(); pg.position.set((i % 4) * cellW, 0, -Math.floor(i / 4) * 3.2); lay.add(pg); let o: any;
      switch (m) {
        case "cement": o = addM(G.boxGeo(1.4, 1, 1.0, 0.5), M.paper, 0, 0, 0, pg); break;
        case "steel": o = new THREE.Group(); for (let k = 0; k < 9; k++) { const b = addM(G.cyl(0.03, 3, 6, false), M.steel, (k % 3) * 0.12 - 0.12, 0.08 + Math.floor(k / 3) * 0.1, 0, o, false); b.rotation.z = Math.PI / 2; b.position.x += 0; } o.scale.set(1, 1, 1); pg.add(o); break;
        case "gravel": o = addM(new THREE.ConeGeometry(1.2, 1, 10), mat(0x8b8a85, { roughness: 1 }), 0, 0.5, 0, pg); break;
        case "timber": o = addM(G.boxGeo(2.2, 1, 0.9, 0.5), M.wood, 0, 0, 0, pg); break;
        case "brick": o = addM(G.boxGeo(1.2, 1, 1.0, 0.75), M.brick, 0, 0, 0, pg); break;
        case "roofTile": o = addM(G.boxGeo(1.2, 1, 1.0, 0.8), M.roofT, 0, 0, 0, pg); break;
        case "pipeWire": o = new THREE.Group(); for (let k = 0; k < 6; k++) { const b = addM(G.cyl(0.07, 2.4, 8, false), mat(k % 2 ? 0x2b6cb0 : 0x777777), (k % 3) * 0.16, 0.1 + Math.floor(k / 3) * 0.16, 0, o, false); b.rotation.z = Math.PI / 2; } pg.add(o); break;
        case "paint": o = new THREE.Group(); for (let k = 0; k < 4; k++) addM(G.cyl(0.18, 0.4, 10), M.white, (k % 2) * 0.4, 0, Math.floor(k / 2) * 0.4, o); pg.add(o); break;
        default: o = addM(G.boxGeo(1.1, 1, 0.9, 0.6), mat(0xd8cdb4), 0, 0, 0, pg);
      } p.piles[m] = o;
    };
    (MATS as string[]).forEach((m, i) => mk(m, i));
    // site cabin
    const cab = new THREE.Group(); cab.position.set(hw - 3.6, 0, -hd + 2.2); g.add(cab); addM(G.boxGeo(5.6, 2.7, 2.5, 2), mat(0xe5ebf0, { metalness: 0.2, roughness: 0.5 }), 0, 0.5, 0, cab); addM(G.boxGeo(5.7, 0.2, 2.6, 0), M.metal, 0, 3.2, 0, cab); addWindow(cab, -1.2, 2.0, 1.26, 0, 1.1, 0.9); addWindow(cab, 1.2, 2.0, 1.26, 0, 1.1, 0.9);
    // excavator
    const ex = p.exca = new THREE.Group(); ex.position.set(-7, 0, 6.2); ex.rotation.y = 0.5; g.add(ex); const ym = mat(0xf2b705, { metalness: 0.2, roughness: 0.5 }), dk = mat(0x24272b, { roughness: 0.7 });
    for (const s of [-1, 1]) { addM(G.boxGeo(0.7, 0.75, 4.1, 0), dk, s * 1.15, 0, 0, ex); }
    const up = new THREE.Group(); up.position.y = 0.8; ex.add(up); p.upper = up; addM(G.boxGeo(2.8, 0.9, 3.0, 0), ym, 0, 0, 0, up); addM(G.boxGeo(1.6, 1.4, 1.6, 0), M.glass, -0.45, 0.9, 0.5, up); addM(G.boxGeo(1.7, 1.5, 0.12, 0, false), ym, -0.45, 1.65, 0.5, up, false); addM(G.boxGeo(2.4, 0.9, 1.1, 0), ym, 0, 0.9, -1.0, up);
    const boom = new THREE.Group(); boom.position.set(0.7, 0.6, 1.4); up.add(boom); p.boom = boom; addM(G.boxGeo(0.45, 0.45, 4.2, 0, false), ym, 0, 0, 2.0, boom);
    const stick = new THREE.Group(); stick.position.set(0, 0, 4.1); boom.add(stick); p.stick = stick; addM(G.boxGeo(0.35, 0.35, 2.6, 0, false), ym, 0, 0, 1.2, stick); const bucket = addM(G.boxGeo(1.1, 0.7, 0.9, 0, false), mat(0x333638, { metalness: 0.5 }), 0, -0.1, 2.6, stick); void bucket;
    // delivery trucks (rigid lorry with cab, open cargo bed, 6 wheels)
    site.trucks.forEach((_: any, i: number) => {
      const t = new THREE.Group(); const cabC = i ? 0xf3f3f1 : 0xe96b1d;
      addM(G.boxGeo(2.5, 0.35, 8, 0), mat(0x1c1e21), 0, 0.55, 0, t); addM(G.boxGeo(2.4, 2.2, 2.0, 0), mat(cabC, { roughness: 0.4 }), 0, 0.9, 3.0, t); addM(G.boxGeo(2.42, 0.9, 0.08, 0, false), M.glass, 0, 2.5, 4.02, t, false); addM(G.boxGeo(2.4, 0.6, 0.2, 0, false), mat(0x111111), 0, 1.2, 4.05, t, false);
      const bed = new THREE.Group(); bed.position.set(0, 0.9, -1.3); t.add(bed); addM(G.boxGeo(2.5, 0.12, 5.2, 0), M.wood, 0, 0, 0, bed); for (const s of [-1, 1]) addM(G.boxGeo(0.1, 1.0, 5.2, 0), mat(0x3d5a80), s * 1.25, 0.12, 0, bed); addM(G.boxGeo(2.5, 1.0, 0.1, 0), mat(0x3d5a80), 0, 0.12, -2.6, bed);
      const load = new THREE.Group(); bed.add(load); (t as any).load = load; addM(G.boxGeo(2.1, 0.8, 4.2, 0.6), M.paper, 0, 0.12, 0, load); load.visible = false;
      for (const [x, z] of [[-1.2, 3.2], [1.2, 3.2], [-1.2, -0.2], [1.2, -0.2], [-1.2, -1.6], [1.2, -1.6]]) { const wh = addM(G.cyl(0.5, 0.36, 16, false), M.tyre, x, 0.5, z, t); wh.rotation.z = Math.PI / 2; }
      for (const s of [-0.8, 0.8]) addM(G.boxGeo(0.35, 0.2, 0.06, 0, false), M.lamp, s, 1.0, 4.04, t, false);
      scene.add(t); this.trucks.push(t);
    });
  }
  dispose() { scene.remove(this.g); this.trucks.forEach(t => scene.remove(t)); }
  update(time: number) {
    const s = this.site, p = this.P, pl = this.pl, f = (k: any) => s.fracOf(k), y0 = BASE;
    const clr = f("CLEAR"); this.trees.forEach((t: any, i: number) => { t.visible = clr * this.trees.length <= i; });
    if (s.lotIndex >= 0 && lotTreeMeshes[s.lotIndex]) lotTreeMeshes[s.lotIndex].forEach((t: any) => { t.visible = clr <= 0; });
    p.dirt.material.opacity = clr;
    const ex = f("EXCAVATE"); p.pit.visible = ex > 0 && f("FOUNDATION") < 0.98; p.pit.scale.set(0.15 + 0.85 * ex, 1, 0.15 + 0.85 * ex); p.mounds.forEach((m: any) => { m.visible = ex > 0.05 && f("FOUNDATION") < 1; m.scale.setScalar(clamp(ex * 1.2, 0.2, 1)); });
    const fo = f("FOUNDATION"); pl.slab.constant = y0 + 0.02 + fo * 0.72; p.slab.visible = fo > 0;
    const st = f("STRUCTURE"); pl.col.constant = y0 + 0.7 + st * H + 0.01; p.cols.forEach((c: any) => { c.visible = st > 0; }); p.fl1.visible = st > 0.5; p.fl2.visible = st > 0.95;
    p.rebar.forEach((r: any) => { r.visible = st >= 0.999 && f("WALLS") < 0.4; });
    const wa = f("WALLS"); pl.wall.constant = y0 + 0.7 + wa * H + 0.01; p.walls.forEach((w: any) => { w.visible = wa > 0; });
    const fin = f("FINISH"), mep = f("MEP"); pl.plaster.constant = y0 + 0.7 + fin * H + 0.01; p.plast.forEach((w: any) => { w.visible = fin > 0; });
    const rf = f("ROOF"); p.rafters.visible = rf > 0 && rf < 1; pl.roof.constant = y0 + H + 0.7 + (rf * p.roofH) + 0.01; p.roof.visible = rf > 0.12;
    pl.roof.constant = y0 + H + 0.7 + clamp((rf - 0.12) / 0.88) * p.roofH + 0.01;
    p.glass.forEach((gl: any, i: number) => { gl.visible = mep * p.glass.length > i; }); p.door.visible = fin > 0.5;
    pl.scaf.constant = y0 + clamp(Math.max(st, wa) * (H + 2.4) + 0.4, 0, H + 2.4); p.scaf.visible = st > 0.02 && fin < 0.35 && s.status !== "COMPLETE";
    const craneOn = st > 0 && rf < 1 && s.status === "BUILDING"; p.crane.visible = craneOn; if (craneOn) { const act = s.pkgs.some((q: any) => q.status === "ACTIVE" && q.reason === "NONE" && (q.kind === "STRUCTURE" || q.kind === "WALLS" || q.kind === "ROOF")); p.jib.rotation.y = act ? Math.sin(time * 0.35 + this.idx) * 1.2 : p.jib.rotation.y; p.hook.position.y = act ? -3.6 - Math.sin(time * 0.9) * 1.8 : -3.6; }
    for (const m of MATS as Mat[]) { const q = s.stock[m], o = p.piles[m]; o.visible = q > 0.05; const k = clamp(q / PILE_MAX[m], 0.12, 1); if (m === "gravel") o.scale.set(k, k * 1.6, k); else o.scale.y = 0.2 + k * 2.0; }
    p.exca.visible = s.equipment.excavator; const act = (s.pkgs[0].status === "ACTIVE" && s.pkgs[0].reason === "NONE") || (s.pkgs[1].status === "ACTIVE" && s.pkgs[1].reason === "NONE");
    if (act) { p.boom.rotation.x = -0.35 + Math.sin(time * 1.1) * 0.25; p.stick.rotation.x = 0.7 + Math.sin(time * 1.1 + 1.2) * 0.4; p.upper.rotation.y = Math.sin(time * 0.5) * 0.5; }
    s.trucks.forEach((t: any, i: number) => { const [x, z] = P(t.x, t.y); const m = this.trucks[i]; m.position.set(x, BASE, z); m.rotation.y = Math.PI / 2 - t.heading; m.visible = t.s !== 0; m.load.visible = !!t.load; });
  }
}
let views: SiteView[] = [];
function syncViews() { while (views.length < world.sites.length && views.length < MAXS) views.push(new SiteView(world.sites[views.length], views.length)); if (views.length > world.sites.length) { views.forEach(v => v.dispose()); views = []; } }
let selId = 1; const selSite = () => world.sites.find(s => s.id === selId) ?? world.sites[0];
const [sx, sz] = P(SITE.x, SITE.y);

// ------------------------------------------------------------------ people (humanoid, instanced: torso/pelvis/head/hair-or-hat/2 legs/2 arms, real proportions, walking animation)
const PG = G.personGeos(), CAP = 430, OFF_W = 200, OFF_I = 280, OFF_A = 300, N_A = 126;
const pm = (g: any, m: any) => { const im = new THREE.InstancedMesh(g, m, CAP); im.castShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.userData.warped = true; scene.add(im); return im; };
const white = mat(0xffffff, { roughness: 0.85 });
const IM = { torso: pm(PG.torso, white), pelvis: pm(PG.pelvis, white), head: pm(PG.head, white), neck: pm(PG.neck, white), hair: pm(PG.hair, white), hat: pm(PG.hat, white), thighL: pm(PG.thigh, white), thighR: pm(PG.thigh, white), shinL: pm(PG.shin, white), shinR: pm(PG.shin, white), shoeL: pm(PG.shoe, white), shoeR: pm(PG.shoe, white), upL: pm(PG.upper, white), upR: pm(PG.upper, white), foreL: pm(PG.fore, white), foreR: pm(PG.fore, white) };
const shirts = [0xc94b3b, 0x2f6db5, 0x4f8f5a, 0xe0b441, 0x8c5aa8, 0xd8d8d2, 0x2b2f38, 0xe58a3a, 0x3b9ea6, 0xa04a6a, 0x7a8f3a, 0xb8c4d6], pants = [0x23272e, 0x3b4a66, 0x4a3b2c, 0x5a5e66, 0x1e2a3d, 0x6b6250], skins = [0xf1c9a5, 0xd9a577, 0xb67b52, 0x8d5a3a, 0x6b4430], hairs = [0x15110e, 0x2a1d14, 0x4a3320, 0x8a6a3a, 0x303030], shoesC = [0x1a1a1a, 0x2a2420, 0xe8e8e8, 0x3a4a6a];
const col = new THREE.Color(), mRoot = new THREE.Matrix4(), mLoc = new THREE.Matrix4(), mUp = new THREE.Matrix4(), mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), mH = new THREE.Matrix4(), mK = new THREE.Matrix4(), mOut = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(1, 1, 1), one = new THREE.Vector3(1, 1, 1), axX = new THREE.Vector3(1, 0, 0), axY = new THREE.Vector3(0, 1, 0), zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
function paintPerson(i: number, kind: 0 | 1 | 2) {
  const h = (i * 2654435761) >>> 0, pick = (a: number[], o: number) => a[(h >>> o) % a.length], c = (m: any, hex: number) => { m.setColorAt(i, col.set(hex).convertSRGBToLinear()); };
  const sk = pick(skins, 11), shirt = kind === 1 ? 0xff6a00 : kind === 2 ? 0xf2f2f2 : pick(shirts, 3), pa = pick(pants, 7), shorts = kind === 0 && ((h >>> 19) & 3) === 0, longSl = kind !== 0 || ((h >>> 22) & 3) === 0;
  c(IM.torso, shirt); c(IM.pelvis, pa); c(IM.thighL, pa); c(IM.thighR, pa); c(IM.shinL, shorts ? sk : pa); c(IM.shinR, shorts ? sk : pa);
  c(IM.head, sk); c(IM.neck, sk); c(IM.upL, shirt); c(IM.upR, shirt); c(IM.foreL, longSl ? shirt : sk); c(IM.foreR, longSl ? shirt : sk);
  const sh = kind === 1 ? 0x2a2018 : pick(shoesC, 26); c(IM.shoeL, sh); c(IM.shoeR, sh);
  c(IM.hair, pick(hairs, 15)); c(IM.hat, kind === 1 ? 0xffd21f : 0x2a6fdb);
}
for (let i = 0; i < CAP; i++) { paintPerson(i, i >= OFF_A ? 0 : i >= OFF_I ? 2 : i >= OFF_W ? 1 : 0); for (const k of Object.keys(IM)) (IM as any)[k].setMatrixAt(i, zeroM); }
for (const k of Object.keys(IM)) { (IM as any)[k].instanceMatrix.needsUpdate = true; if ((IM as any)[k].instanceColor) (IM as any)[k].instanceColor.needsUpdate = true; }
const loc = (out: any, px: number, py: number, pz: number, rx: number) => { q2.setFromAxisAngle(axX, rx); v2.set(px, py, pz); return out.compose(v2, q2, one); };
function setPerson(i: number, x: number, z: number, heading: number, walking: boolean, time: number, scale = 1, kind = 0) {
  q1.setFromAxisAngle(axY, Math.PI / 2 - heading); { const [wx, wh, wz] = bendW(x, z); v1.set(wx, BASE + wh, wz); } const sc2 = scale * (0.93 + ((i * 7919) % 100) / 700); v3.set(sc2, sc2, sc2 * (0.95 + ((i * 31) % 10) / 100)); mRoot.compose(v1, q1, v3);
  const ph = time * 6.5 + i * 1.7, s1 = walking ? Math.sin(ph) : 0, sw = s1 * 0.6, bob = walking ? Math.abs(Math.sin(ph)) * 0.035 : Math.sin(time * 1.3 + i) * 0.004, lean = walking ? 0.08 : 0;
  const kneeL = walking ? 0.08 + 0.95 * Math.max(0, -Math.cos(ph)) : 0.03, kneeR = walking ? 0.08 + 0.95 * Math.max(0, Math.cos(ph)) : 0.03;
  const elL = walking ? 0.3 + Math.abs(sw) * 0.5 : 0.12, elR = elL;
  const put = (mesh: any, m: any) => mesh.setMatrixAt(i, m);
  mUp.multiplyMatrices(mRoot, mA.multiplyMatrices(loc(mLoc, 0, 0.9 + bob, 0, lean), loc(mB, 0, -0.9, 0, 0)));
  put(IM.torso, mUp); put(IM.head, mUp); put(IM.neck, mUp); if (kind === 0) put(IM.hair, mUp); else put(IM.hat, mUp);
  put(IM.pelvis, mOut.multiplyMatrices(mRoot, loc(mLoc, 0, bob, 0, 0)));
  // legs: thigh(hip) -> shin(knee) -> shoe(ankle)
  for (const side of [-1, 1] as const) {
    const a = side < 0 ? sw : -sw, kn = side < 0 ? kneeL : kneeR, T = side < 0 ? IM.thighL : IM.thighR, S = side < 0 ? IM.shinL : IM.shinR, F = side < 0 ? IM.shoeL : IM.shoeR;
    mH.multiplyMatrices(mRoot, loc(mLoc, side * 0.1, 0.86 + bob, 0, a)); put(T, mH);
    mK.multiplyMatrices(mH, loc(mLoc, 0, -0.44, 0, kn)); put(S, mK);
    put(F, mOut.multiplyMatrices(mK, loc(mLoc, 0, -0.42, 0, -(a + kn) * 0.45)));
    // arms swing opposite to the same-side leg; elbow bends forward
    const aa = -a * 0.85, U = side < 0 ? IM.upL : IM.upR, R = side < 0 ? IM.foreL : IM.foreR;
    mH.multiplyMatrices(mUp, loc(mLoc, side * 0.27, 1.42, 0, aa)); put(U, mH);
    put(R, mOut.multiplyMatrices(mH, loc(mLoc, 0, -0.3, 0, -(side < 0 ? elL : elR))));
  }
  if (kind === 0) IM.hat.setMatrixAt(i, zeroM); else IM.hair.setMatrixAt(i, zeroM);
}
function hidePerson(i: number) { for (const k of Object.keys(IM)) (IM as any)[k].setMatrixAt(i, zeroM); }
const heading = new Float32Array(CAP);

// ------------------------------------------------------------------ camera
type Cam = "aerial" | "live" | "drone" | "cctv" | "fp" | "follow";
let camMode: Cam = "aerial", th = 0.78, ph = 0.27, dist = 250, tgt = new THREE.Vector3(0, 3, 0), fpIdx = 0, droneA = 0;
const camStore: Record<string, { th: number; ph: number; dist: number; tgt: any }> = { live: { th: 0.9, ph: 0.42, dist: 48, tgt: new THREE.Vector3(sx, 4, sz) } }; let lastCam: Cam = "aerial";
const ORBIT = (c: Cam) => c === "live" || c === "aerial" || c === "follow";
let followI = 0;
const cams: [Cam, string][] = [["live", "Live"], ["drone", "Drone"], ["cctv", "CCTV"], ["fp", "First Person"], ["aerial", "Udara"], ["follow", "Ikut"]];
let drag = 0, lx = 0, ly = 0;
canvas.addEventListener("pointerdown", e => { drag = e.shiftKey || e.button === 2 ? 2 : 1; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointerup", () => { drag = 0; });
canvas.addEventListener("contextmenu", e => e.preventDefault());
canvas.addEventListener("pointermove", e => {
  if (!drag) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
  if (camMode === "fp") { th -= dx * 0.005; return; }
  if (drag === 1) { th -= dx * 0.006; ph = clamp(ph - dy * 0.006, 0.04, 1.565); }
  else { const s = dist * 0.0016; tgt.x -= (Math.cos(th) * dx) * s; tgt.z -= (-Math.sin(th) * dx) * s; tgt.x += Math.sin(th) * dy * s; tgt.z += Math.cos(th) * dy * s; }
});
canvas.addEventListener("wheel", e => { e.preventDefault(); dist = clamp(dist * Math.exp(e.deltaY * 0.001), 4, 700); }, { passive: false });
let pinch = 0; canvas.addEventListener("touchmove", e => { if (e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) dist = clamp(dist * pinch / d, 4, 700); pinch = d; } }, { passive: true });
canvas.addEventListener("touchend", () => { pinch = 0; });
addEventListener("keydown", e => { if (e.key === "1") camMode = "live"; if (e.key === "2") camMode = "drone"; if (e.key === "3") camMode = "cctv"; if (e.key === "4") camMode = "fp"; if (e.key === "5") camMode = "aerial"; if (e.key === "n") fpIdx = (fpIdx + 1) % 8; if (e.key === "]") pickSite(1); if (e.key === "[") pickSite(-1); if (e.key === " ") { e.preventDefault(); setSpeed(mult ? 0 : 3600); } refreshUI(); });
const v3d = new THREE.Vector3();
function updateCamera(dt: number) {
  const ss = selSite(), crew = ss.crew, [cx, cz] = P(ss.lot.x, ss.lot.y);
  if (camMode !== lastCam) { camStore[lastCam] = { th, ph, dist, tgt: tgt.clone() }; const s = camStore[camMode]; if (s) { th = s.th; ph = s.ph; dist = s.dist; tgt.copy(s.tgt); } lastCam = camMode; }
  $("cctv").style.display = camMode === "cctv" ? "block" : "none";
  if (camMode === "follow") { const a = world.agents, i = followI % Math.max(1, a.active), [fx, fz] = P(a.x[i], a.y[i]); tgt.x = lerp(tgt.x, fx, clamp(dt * 4)); tgt.z = lerp(tgt.z, fz, clamp(dt * 4)); tgt.y = 2; }
  { const k = ORBIT(camMode) ? clamp((1.35 - ph) / 0.35) : 1; for (const d of DECALS) d.opacity = 0.25 + 0.75 * k; }
  if (ORBIT(camMode)) { camera.position.set(tgt.x + dist * Math.sin(th) * Math.cos(ph), tgt.y + dist * Math.sin(ph), tgt.z + dist * Math.cos(th) * Math.cos(ph)); camera.lookAt(tgt); camera.fov = camMode === "aerial" ? 38 : 48; }
  else if (camMode === "drone") { droneA += dt * 0.05; const r = 230, hgt = 120 + Math.sin(droneA * 1.7) * 25; camera.position.set(Math.cos(droneA) * r, hgt, Math.sin(droneA) * r); camera.lookAt(0, 0, 0); camera.fov = 52; }
  else if (camMode === "cctv") { camera.position.set(cx - 30, 8, cz - 24); camera.lookAt(cx, 3, cz); camera.fov = 62; }
  else { const w = crew[fpIdx]; const [x, z] = P(w.x, w.y); const a = heading[OFF_W + ss.id % 1 * 0 + fpIdx] || 0; camera.position.set(x, 1.68 + BASE, z); camera.lookAt(x + Math.cos(a) * 10 + Math.sin(th) * 4, 1.55 + BASE, z + Math.sin(a) * 10); camera.fov = 70; }
  { // landscape bend: shift the whole rig by the bend at the focus point so the view lands on the drawn (curved, hilly) spot
    const f = ORBIT(camMode) ? tgt : camMode === "drone" ? v2.set(0, 0, 0) : camMode === "cctv" ? v2.set(cx, 0, cz) : camera.position;
    const [wx, wh, wz] = bendW(f.x, f.z), ox = wx - f.x, oz = wz - f.z; camera.position.x += ox; camera.position.z += oz; camera.position.y += wh;
    if (camMode === "fp") { const [, h2] = bendW(camera.position.x, camera.position.z); camera.position.y = Math.max(camera.position.y, h2 + BASE + 1.2); }
    camera.getWorldDirection(v3d); camera.lookAt(camera.position.x + v3d.x, camera.position.y + v3d.y, camera.position.z + v3d.z);
    camera.position.y = Math.max(camera.position.y, bendW(camera.position.x - ox, camera.position.z - oz)[1] + BASE + 1.2); }
  camera.near = clamp(camera.position.y * 0.02, 0.2, 6);   // depth precision: far views used to make grass and concrete flicker into pale striped wedges
  camera.updateProjectionMatrix(); sky.position.copy(camera.position);
}

// ------------------------------------------------------------------ day / night + weather (sun position, sky, exposure, wet ground)
const cNight = new THREE.Color(0x050a18), cNightH = new THREE.Color(0x101a30), cDayT = new THREE.Color(0x2f6fc2), cDayH = new THREE.Color(0xbcd6ea), cDuskH = new THREE.Color(0xf29a62), cDuskT = new THREE.Color(0x4a5f96), cGrey = new THREE.Color(0x8d959e), cGreyH = new THREE.Color(0xa7aeb6), tmpA = new THREE.Color(), tmpB = new THREE.Color();
const sunDir = new THREE.Vector3();
// ---- "Suasana" (display only): a viewer can pick golden hour / night / rain without touching the simulation's own clock or weather
const VIS = { min: -1, cond: -1, wx: 0, grade: 0 };   // grade: 1 golden hour, 2 lamp-lit night
const vMin = () => VIS.min >= 0 ? VIS.min : world.clock.minuteOfDay, vCond = () => VIS.cond >= 0 ? VIS.cond : world.weather.cond, vWx = () => VIS.cond >= 0 ? VIS.wx : world.weather.intensity;
function updateEnv() {
  const m = vMin(), a = (m - 360) / 720 * Math.PI, el = Math.sin(a), wxf = vWx(), cl = vCond() === Wx.Cloudy ? 0.35 : 0, over = clamp(wxf * 0.9 + cl);
  const day = clamp(el * 2.5 + 0.1), dusk = VIS.grade === 1 ? 0.92 : clamp(1 - Math.abs(el) * 4.5) * (el > -0.25 ? 1 : 0);   // golden-hour mood holds the warm dusk grade
  tmpA.copy(cNight).lerp(cDayT, day).lerp(cDuskT, dusk * 0.6).lerp(cGrey, over); tmpB.copy(cNightH).lerp(cDayH, day).lerp(cDuskH, dusk * 0.75).lerp(cGreyH, over);
  skyMat.uniforms.top.value.copy(tmpA); skyMat.uniforms.hor.value.copy(tmpB); skyMat.uniforms.night.value = clamp(1 - day * 2) * (1 - over); skyMat.uniforms.haze.value = over; skyMat.uniforms.skyM.value = skyLoaded ? clamp(day * 1.5 - 0.25) * (1 - over) : 0;
  skyMat.uniforms.sunDir.value.set(Math.cos(a) * 0.9, el, 0.3).normalize(); skyMat.uniforms.sunCol.value.setHSL(0.09, 0.9, 0.45 + 0.1 * (1 - dusk)).multiplyScalar(clamp(el * 4 + 0.3) * (1 - over));
  scene.fog.color.copy(tmpB).convertSRGBToLinear(); scene.fog.far = lerp(2300, 400, over) * (1 - 0.35 * dusk); scene.fog.near = lerp(420, 40, over);   // aerial perspective: distant land fades into haze
  { // the sun (and its shadow box) follows what the camera looks at; elevation is floored at ~25° so low sun never smears endless striped shadow wedges
    const [fx, , fz] = bendW(tgt.x, tgt.z), half = clamp(dist * 0.75, 50, 260) / 1, d = sunDir.set(Math.cos(a) * 0.9, Math.max(el, 0.42), 0.35).normalize();
    sun.target.position.set(fx, 0, fz); sun.position.set(fx + d.x * 300, d.y * 300, fz + d.z * 300);
    if (Math.abs(sc.right - half) > 4) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.far = 800; sc.updateProjectionMatrix(); } }
  sun.intensity = clamp(el * 1.8) * 2.6 * (1 - 0.72 * over) * (VIS.grade === 1 ? 1.4 : 1); sun.color.setHSL(0.095, 0.55 + dusk * 0.4, 0.9 - dusk * 0.18);
  glowMat.opacity = clamp(1 - day * 2.2) * (1 - 0.4 * over);
  bdMat.color.setScalar(lerp(0.12, 0.92, day) * (1 - 0.3 * over));
  hemi.intensity = (0.34 + 0.5 * day * (1 - 0.35 * over)) * (REAL?.hasEnv ? 0.45 : 1);   // sky IBL now provides most ambient light hemi.color.copy(tmpA).lerp(new THREE.Color(0xffffff), 0.35).convertSRGBToLinear(); hemi.groundColor.set(lin(0x40503a));
  moon.position.set(sx - 80, 120, sz + 60); moon.target.position.set(sx, 0, sz); moon.intensity = clamp(0.35 - el * 1.2) * 0.9;
  renderer.toneMappingExposure = VIS.grade === 2 ? 1.1 : lerp(2.0, 0.95, day);
  if (VIS.grade === 1) { hemi.color.setHSL(0.08, 0.4, 0.74); scene.fog.color.setHSL(0.07, 0.55, 0.64).convertSRGBToLinear(); scene.fog.near = 160; scene.fog.far = 1500; } else hemi.color.setHex(0xcfe4ff);   // golden haze REAL?.update(day, over);
  const glow = el < 0.08 ? 1 : 0; M.glass.emissiveIntensity = glow * 0.95; for (const sm of SIGNS) sm.emissiveIntensity = glow * 0.85; M.lamp.emissiveIntensity = glow * 2.4; G.CAR_LIGHTS.head.emissiveIntensity = 0.1 + (glow || over > 0.5 ? 1 : 0) * 2.2; G.CAR_LIGHTS.tail.emissiveIntensity = 0.15 + (glow || over > 0.5 ? 1 : 0) * 1.4;
  const wet = clamp(wxf * 1.4); M.road.roughness = lerp(0.92, 0.38, wet); M.road.color.setScalar(lerp(1, 0.7, wet)); M.ground.color.setScalar(lerp(1, 0.78, wet)); M.lawn.color.setScalar(lerp(1, 0.8, wet)); M.pad.roughness = lerp(0.9, 0.5, wet);
  const cop = clamp(0.1 + over * 0.75 + cl * 0.2) * clamp(day * 1.2 + 0.1); clouds.forEach((c: any, i: number) => { c.material.opacity = cop * (0.5 + 0.5 * ((i * 37) % 10) / 10); c.position.x += 0.04 * (1 + (i % 3)) * (1 + wxf); if (c.position.x > 1100) c.position.x = -1100; c.material.color.setScalar(lerp(1, 0.55, over) * clamp(day + 0.2)); });
  rain.visible = wxf > 0.04; (rain.material as any).opacity = 0.18 + wxf * 0.45;
}
const RN = 3500, rp = new Float32Array(RN * 6); for (let i = 0; i < RN; i++) { const x = (Math.random() - 0.5) * 160, y = Math.random() * 70, z = (Math.random() - 0.5) * 160; rp.set([x, y, z, x + 0.12, y - 1.1, z + 0.02], i * 6); }
const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(rp, 3));
const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xc8d8ea, transparent: true, opacity: 0.4, fog: false })); rain.frustumCulled = false; scene.add(rain);
function updateRain(dt: number) {
  const wxf = vWx(), heavy = vCond() === Wx.Heavy; rg.setDrawRange(0, Math.floor(RN * clamp(0.25 + wxf * 0.9)) * 2);
  if (!rain.visible) return; const pos = rg.attributes.position.array as Float32Array, sp = (heavy ? 66 : 48) * dt;
  const cxx = ORBIT(camMode) ? tgt.x : camera.position.x, czz = ORBIT(camMode) ? tgt.z : camera.position.z; rain.position.set(cxx, 0, czz);
  for (let i = 0; i < RN; i++) { const k = i * 6, fall = sp * (0.85 + (i % 7) * 0.04); pos[k + 1] -= fall; pos[k + 4] -= fall; if (pos[k + 4] < 0) { pos[k + 1] += 70; pos[k + 4] += 70; } }
  rg.attributes.position.needsUpdate = true;
}
// ---- puddles: dark glossy patches on roads/lawns that grow while it rains and dry slowly
const pudMat = new THREE.MeshStandardMaterial({ color: 0x2c363f, roughness: 0.03, metalness: 0.15, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
{ const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!, gr = x.createRadialGradient(64, 64, 8, 64, 64, 62); gr.addColorStop(0, "#fff"); gr.addColorStop(0.7, "#bbb"); gr.addColorStop(1, "#000"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); pudMat.alphaMap = new THREE.CanvasTexture(c);
  const pr = rnd(9191); for (let i = 0; i < 160; i++) { const g = GRID[Math.floor(pr() * GRID.length)] - C, along = (pr() - 0.5) * (WORLD - 30), off = (pr() - 0.5) * (ROAD_W - 2), w = 2 + pr() * 5, m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * (0.5 + pr() * 0.7)), pudMat), horiz = pr() < 0.5; m.rotation.x = -Math.PI / 2; m.rotation.z = pr() * 3; m.position.set(horiz ? along : g + off, 0.097, horiz ? g + off : along); m.renderOrder = 2; scene.add(m); } }
let pudAmt = 0;
// ---- splashes: tiny white flecks popping up around the camera target while it rains
const SPN = 260, spp = new Float32Array(SPN * 3), spg = new THREE.BufferGeometry(); spg.setAttribute("position", new THREE.BufferAttribute(spp, 3));
const spt = new THREE.Points(spg, new THREE.PointsMaterial({ color: 0xdfe9f2, size: 0.34, transparent: true, opacity: 0, depthWrite: false, fog: false })); spt.frustumCulled = false; scene.add(spt);
function updateSplash(wxf: number) {
  spt.visible = wxf > 0.05; (spt.material as any).opacity = clamp(wxf * 0.9); if (!spt.visible) return;
  { const fx = ORBIT(camMode) ? tgt.x : camera.position.x, fz = ORBIT(camMode) ? tgt.z : camera.position.z, [wx, wh, wz] = bendW(fx, fz); spt.position.set(wx - fx, wh, wz - fz); }
  const cxx = ORBIT(camMode) ? tgt.x : camera.position.x, czz = ORBIT(camMode) ? tgt.z : camera.position.z, n = Math.floor(SPN * clamp(0.2 + wxf));
  for (let i = 0; i < SPN; i++) { const k = i * 3; if (i >= n) { spp[k + 1] = -50; continue; } if (Math.random() < 0.18) { spp[k] = cxx + (Math.random() - 0.5) * 120; spp[k + 1] = 0.2 + Math.random() * 0.15; spp[k + 2] = czz + (Math.random() - 0.5) * 120; } }
  spg.attributes.position.needsUpdate = true;
}
// ---- lightning (heavy rain only): bolt + sky flash, double strike
const boltG = new THREE.BufferGeometry(), boltP = new Float32Array(30 * 6); boltG.setAttribute("position", new THREE.BufferAttribute(boltP, 3));
const bolt = new THREE.LineSegments(boltG, new THREE.LineBasicMaterial({ color: 0xeaf0ff, transparent: true, opacity: 0, fog: false, depthTest: false })); bolt.frustumCulled = false; bolt.renderOrder = 9; scene.add(bolt);
let flash = 0, nextFlash = 6, strike2 = 0;
function newBolt() { LIFE?.thunder(); const cxx = ORBIT(camMode) ? tgt.x : camera.position.x, czz = ORBIT(camMode) ? tgt.z : camera.position.z, a = Math.random() * 6.28, r = 150 + Math.random() * 300; let x = cxx + Math.cos(a) * r, z = czz + Math.sin(a) * r, y = 330; for (let i = 0; i < 30; i++) { const nx = x + (Math.random() - 0.5) * 26, ny = Math.max(0, y - 11), nz = z + (Math.random() - 0.5) * 26; boltP.set([x, y, z, nx, ny, nz], i * 6); x = nx; y = ny; z = nz; } boltG.attributes.position.needsUpdate = true; }
function updateLightning(dt: number) {
  const heavy = vCond() === Wx.Heavy && (mult > 0 || VIS.cond >= 0);
  if (heavy) { nextFlash -= dt; if (nextFlash <= 0) { flash = 1; newBolt(); nextFlash = 5 + Math.random() * 18; strike2 = 0.14 + Math.random() * 0.1; } }
  if (strike2 > 0) { strike2 -= dt; if (strike2 <= 0) flash = Math.max(flash, 0.85); }
  flash *= Math.exp(-dt * 9); if (flash < 0.01) flash = 0;
  (bolt.material as any).opacity = clamp(flash * 1.4); bolt.visible = flash > 0;
  if (flash > 0) { hemi.intensity += flash * 2.4; renderer.toneMappingExposure += flash * 0.9; skyMat.uniforms.top.value.lerp(tmpFlash, flash * 0.6); skyMat.uniforms.hor.value.lerp(tmpFlash, flash * 0.5); scene.fog.color.lerp(tmpFlashL, flash * 0.5); }
}
const tmpFlash = new THREE.Color(0xdbe6ff), tmpFlashL = new THREE.Color(0xdbe6ff).convertSRGBToLinear();
function updatePuddles(dt: number) {
  const tgtP = clamp(vWx() * 1.6 - 0.1); pudAmt += (tgtP - pudAmt) * Math.min(1, dt * (tgtP > pudAmt ? 0.25 : 0.03)); pudMat.opacity = pudAmt * 0.82;
}
// ---- ambient traffic: cars drive the road grid (purely visual, deterministic enough, zero sim cost)
const TRAF: { o: any; horiz: boolean; line: number; lane: number; dir: number; s: number; v: number }[] = [];
{ const tr = rnd(5150), cc = [0x8a1c1c, 0x1c3f7a, 0xcfd2d6, 0x222428, 0x2f5a3a, 0xd8d4c8, 0x9a7a2a, 0x5a1f5a];
  for (let i = 0, nCar = isLowEnd ? 12 : 22; i < nCar; i++) { const o = G.carObj(cc[Math.floor(tr() * cc.length)], M); o.scale.setScalar(1.05); const br = bakeInto(o, 0, 1e9); if (i === 0) console.log("[bake] car", br.merged, br.chunks, o.children.length); scene.add(o); const dir = tr() < 0.5 ? 1 : -1; TRAF.push({ o, horiz: tr() < 0.5, line: GRID[Math.floor(tr() * GRID.length)] - C, lane: -dir * ROAD_W * 0.23, dir, s: (tr() - 0.5) * WORLD, v: 5 + tr() * 5 }); } }
let LIFE: any = null;
function updateTraffic(dt: number) {
  const wxf = world.weather.intensity, k = Math.min(dt, 0.1) * (1 - 0.35 * wxf) * (mult > 0 ? 1 : 0);
  for (const c of TRAF) { if (!(LIFE && LIFE.blocked(c.horiz, c.s, c.dir, performance.now() / 1000))) c.s += c.v * c.dir * k; const half = WORLD / 2 - 6; if (c.s > half) c.s = -half; if (c.s < -half) c.s = half; const y = BASE - 0.08;
    if (c.horiz) { c.o.position.set(c.s, y, c.line + c.lane); c.o.rotation.y = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2; } else { c.o.position.set(c.line - c.lane, y, c.s); c.o.rotation.y = c.dir > 0 ? 0 : Math.PI; } }
}

// ------------------------------------------------------------------ sync meshes from sim state
let STUDIO: any = null;
function updateActors(time: number) {
  syncViews(); views.forEach(v => v.update(time));
  for (const v of views) {
    const s = v.site;
    s.crew.forEach((w: any, i: number) => { const k = OFF_W + v.idx * 8 + i; if (k >= OFF_I) return; if (w.s === WState.Home) { hidePerson(k); return; } const [x, z] = P(w.x, w.y); const moving = w.s === WState.ToSite || w.s === WState.ToHome; if (moving) heading[k] = w.heading; else if (w.s === WState.Working) heading[k] = Math.atan2(s.lot.y - w.y, s.lot.x - w.x); setPerson(k, x, z, heading[k], moving, time, 1, 1); });
    const k = OFF_I + v.idx; if (k < CAP) { const ins = s.inspector; if (ins.s === 0) hidePerson(k); else { const [x, z] = P(ins.x, ins.y); const moving = ins.s === 1 || ins.s === 3; if (moving && ins.path[ins.pi.i]) heading[k] = Math.atan2(ins.path[ins.pi.i][1] - ins.y, ins.path[ins.pi.i][0] - ins.x); setPerson(k, x, z, heading[k], moving, time, 1, 2); } }
  }
  const a = world.agents;
  for (let i = 0; i < OFF_W; i++) {
    const cp = STUDIO?.castPos(i); if (cp) { setPerson(i, cp.x, cp.z, cp.h, cp.walk, time, 1, 0); continue; }
    if (i >= a.active) { hidePerson(i); continue; }
    const st = a.state[i];
    const atHome = Math.abs(a.x[i] - a.homeX[i]) + Math.abs(a.y[i] - a.homeY[i]) < 3;
    if (st === AState.Sleeping || st === AState.Working || (st !== AState.Moving && atHome)) { hidePerson(i); continue; }
    const [x, z] = P(a.x[i], a.y[i]); const moving = st === AState.Moving; const path = a.path[i];
    if (moving && path && path[a.pi[i]]) heading[i] = Math.atan2(path[a.pi[i]][1] - a.y[i], path[a.pi[i]][0] - a.x[i]);
    setPerson(i, x, z, heading[i], moving, time, 1, 0);
  }
  for (const k of Object.keys(IM)) (IM as any)[k].instanceMatrix.needsUpdate = true;
}

// ------------------------------------------------------------------ UI
const PK: Record<string, string> = { CLEAR: "Bersih tanah", EXCAVATE: "Penggalian", FOUNDATION: "Asas", STRUCTURE: "Struktur", WALLS: "Dinding", ROOF: "Bumbung", MEP: "Elektrik & paip", FINISH: "Kemasan", REWORK: "Kerja semula" };
const RS: Record<string, string> = { NONE: "", OFF_HOURS: "luar waktu kerja", CURING: "konkrit mengeras", WEATHER_RAIN: "hujan — kerja luar dihentikan", MATERIAL_SHORTAGE: "bahan belum sampai", NO_FUNDS: "dana tidak mencukupi", NO_WORKERS: "pekerja tidak cukup", EQUIPMENT_MISSING: "jentera belum tiba" };
const MN: Record<string, string> = { cement: "simen", steel: "keluli", gravel: "batu kerikil", timber: "kayu", brick: "bata", roofTile: "jubin bumbung", pipeWire: "paip/wayar", paint: "cat", floorTile: "jubin lantai", excavator: "jentera gali" };
const WXN = ["☀️ Cerah", "⛅ Mendung", "🌧️ Hujan", "⛈️ Hujan lebat"];
const rm = (n: number) => "RM " + Math.round(n).toLocaleString("ms-MY");
const fmtT = (tick: number) => { const d = Math.floor(tick / 1440), m = tick % 1440; return `H${d + 1} ${DAYS[d % 7]} ${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
function evText(e: any): [string, string] {
  const k = PK[e.a] ?? MN[e.a] ?? e.a;
  switch (e.type) {
    case "PKG_START": return ["🔨", `Mula: ${k}`]; case "PKG_DONE": return ["✅", `Siap: ${k}`];
    case "PKG_BLOCKED": return ["⏳", `${k} tertangguh: ${RS[e.reason]}`]; case "PKG_RESUMED": return ["▶️", `${k} disambung semula`];
    case "ORDER": return ["📦", `Tempahan ${k} (${rm(e.n)})`]; case "DELIVERED": return ["🚚", `Tiba di tapak: ${String(e.a).split(",").map(x => MN[x] ?? x).join(", ")}`];
    case "PAYMENT": return ["💰", `Bayaran kemajuan ${k}`]; case "CURING_START": return ["🧱", `Konkrit ${k} mengeras 1 hari`];
    case "EQUIPMENT_LEAVES": return ["🚜", "Jentera gali dipindahkan"]; case "WORK_FINISHED": return ["🏁", "Kerja pembinaan selesai, tunggu pemeriksaan"];
    case "INSPECTOR_DISPATCHED": return ["🕵️", "Pemeriksa menuju ke tapak"]; case "INSPECTION_PASS": return ["🏠", "Lulus pemeriksaan: rumah siap!"];
    case "PROJECT_APPROVED": return ["🏛️", `Kerajaan meluluskan rumah baharu (${rm(e.n)})`]; case "PROJECT_DEFERRED": return ["⏳", "Projek baharu ditangguh: perbendaharaan tidak cukup"]; case "IMMIGRANTS": return ["🧳", `${e.n} penduduk baharu tiba`];
    case "INSPECTION_FAIL": return ["❌", "Gagal pemeriksaan: kerja semula"]; case "MOVE_IN": return ["👨‍👩‍👧", `${e.n} penduduk berpindah masuk`];
  } return ["•", e.type];
}
const speedsEl = $("speeds"), camsEl = $("cams");
SPEEDS.forEach(([l, v]) => { const b = document.createElement("button"); b.textContent = l; b.dataset.v = String(v); b.onclick = () => setSpeed(v); speedsEl.appendChild(b); });
cams.forEach(([k, l], i) => { const b = document.createElement("button"); b.textContent = `${i + 1} ${l}`; b.onclick = () => { camMode = k; refreshUI(); }; b.dataset.k = k; camsEl.appendChild(b); });
function setSpeed(v: number) { mult = v; save(); refreshUI(); }
function refreshUI() { speedsEl.querySelectorAll("button").forEach(b => b.classList.toggle("on", Number((b as any).dataset.v) === mult)); camsEl.querySelectorAll("button").forEach(b => b.classList.toggle("on", (b as any).dataset.k === camMode)); }
$("reset").onclick = () => { try { localStorage.removeItem(SCHED_KEY); } catch { /* ignore */ } newWorld(Math.floor(Math.random() * 1e9)); mult = 3600; save(); refreshUI(); };
$("replay").onclick = () => { newWorld(seed); mult = 14400; save(); refreshUI(); };
$("tgl").onclick = () => $("left").classList.toggle("show"); $("tgr").onclick = () => $("right").classList.toggle("show");
const pkgsEl = $("pkgs"); let pkgRows: any[] = [], pkgCount = 0;
function buildPkgs() { pkgsEl.innerHTML = ""; pkgRows = []; world.site.pkgs.forEach(() => { const d = document.createElement("div"); d.className = "pk"; d.innerHTML = '<span class="dot"></span><span class="n"></span><span class="p"></span><div class="bar"><i></i></div><span class="rs"></span>'; pkgsEl.appendChild(d); pkgRows.push(d); }); pkgCount = world.site.pkgs.length; }
let lastEvIdx = 0, uiT = 0; (window as any).__pick = (id: number) => { selId = id; const ss = selSite(); const [x, z] = P(ss.lot.x, ss.lot.y); tgt.set(x, 3, z); lastCity = ""; };
function pickSite(d: number) { const i = world.sites.findIndex(x => x.id === selId); const n = world.sites[(i + d + world.sites.length) % world.sites.length]; (window as any).__pick(n.id); }
let lastCity = "";
function updateUI() {
  const c = world.clock, s = selSite(); $("clock").textContent = `Hari ${c.day + 1} · ${DAYS[c.day % 7]} ${String(c.hour).padStart(2, "0")}:${String(c.minuteOfDay % 60).padStart(2, "0")}`; $("wx").textContent = WXN[world.weather.cond] + (c.isNight ? " · 🌙" : "");
  $("cctvt").textContent = `CAM 01 · TAPAK #1 · ${$("clock").textContent}`;
  $("ph").textContent = `Pembinaan · Rumah #${s.id}`;
  { const key = world.sites.map(x => x.id + x.status + Math.round(x.pkgs.reduce((q, p) => q + p.done, 0) / 50) + (x.id === selId)).join("|") + world.completedHouses; if (key !== lastCity) { lastCity = key; $("city").innerHTML = world.sites.map(x => { const tot = x.pkgs.reduce((q, p) => q + p.labor, 0), dn = x.pkgs.reduce((q, p) => q + p.done, 0); return `<button class="${x.id === selId ? "on" : ""}" onclick="__pick(${x.id})">#${x.id} ${x.status === "COMPLETE" ? "✅" : Math.round(dn / tot * 100) + "%"}</button>`; }).join(""); } }
  if (pkgCount !== s.pkgs.length || (pkgRows as any).sid !== s.id) { buildPkgs(); (pkgRows as any).sid = s.id; }
  s.pkgs.forEach((p: Pkg, i: number) => {
    const r = pkgRows[i], f = s.frac(p), blocked = p.status === "BLOCKED", wait = p.status === "WAITING" || p.reason === "OFF_HOURS" || p.reason === "CURING";
    (r.children[0] as HTMLElement).className = "dot " + (p.status === "DONE" ? "g" : blocked ? "r" : p.status === "WAITING" ? "" : wait ? "y" : "g");
    r.children[1].textContent = PK[p.kind]; r.children[2].textContent = Math.round(f * 100) + "%"; (r.querySelector("i") as HTMLElement).style.width = f * 100 + "%";
    r.querySelector(".rs").textContent = p.status === "DONE" ? "" : p.status === "WAITING" ? "menunggu" : (RS[p.reason] || "sedang berjalan");
  });
  const dm = s.delayMinutes, tot = (k: string) => Math.round((dm[k] ?? 0) / 60) + " j";
  { let wal = 0, n = world.agents.active; for (let i = 0; i < n; i++) wal += world.agents.wallet[i];
    $("shops").innerHTML = `<div class="row"><span>Purata dompet</span><span>${rm(wal / Math.max(1, n))}</span></div>` + world.shopList.map((sh, k) => { const pc = Math.round(sh.stock / 3); return `<div class="row"><span>Kedai ${k + 1} · ${rm(sh.price)}/hidangan</span><span style="color:${pc < 20 ? "#f87171" : pc < 50 ? "#fbbf24" : "#4ade80"}">stok ${sh.stock} · tunai ${rm(sh.cash)}</span></div>`; }).join("") + `<div class="row"><span>Hidangan terjual</span><span>${world.shopList.reduce((q, z) => q + z.sold, 0)}</span></div>`; }
  $("cityst").innerHTML = [["Penduduk", String(world.population)], ["Rumah", `${world.houseCount} (${world.completedHouses} dibina sendiri)`], ["Tapak aktif", `${world.activeSites.length} / 2`], ["Perbendaharaan", rm(world.treasury)]].map(([q, r]) => `<div class="row"><span>${q}</span><span>${r}</span></div>`).join("");
  $("fin").innerHTML = [["Status", s.status === "COMPLETE" ? "🏠 SIAP & diduduki" : s.status === "INSPECTION" ? "🕵️ Pemeriksaan" : "🔨 Dalam pembinaan"], ["Tunai kontraktor", rm(s.cash)], ["Dibayar kerajaan", rm(260000 - s.owner)], ["Belanja bahan/jentera", rm(s.supplier)], ["Gaji pekerja", rm(s.wages)], ["Jam-pekerja", Math.round(s.workedHours) + " j"],
    ["Tangguh: hujan", tot("WEATHER_RAIN")], ["Tangguh: bahan", tot("MATERIAL_SHORTAGE")], ["Tangguh: dana", tot("NO_FUNDS")], ["Kerja semula", String(s.reworks)],
    ["Stok tapak", MATS.filter(m => s.stock[m] > 0.05).map(m => `${MN[m]} ${s.stock[m].toFixed(1)}`).join(", ") || "—"]].map(([a, b]) => `<div class="row"><span>${a}</span><span style="text-align:right">${b}</span></div>`).join("");
  const a = world.agents, cnt = [0, 0, 0, 0, 0]; for (let i = 0; i < a.active; i++) cnt[a.state[i]]++;
  const NM = ["Melahu", "Berjalan", "Bekerja", "Makan", "Tidur"], CC = ["#9aa4b2", "#4da3ff", "#34d3b5", "#ffd24d", "#6b5bd6"];
  const wc = [0, 0, 0, 0, 0, 0]; s.crew.forEach(w => wc[w.s]++); const WN = ["Di rumah", "Ke tapak", "Bekerja", "Rehat", "Menunggu", "Pulang"];
  $("agents").innerHTML = `<div class="row"><span>Penduduk (${a.active})</span><span></span></div>` + NM.map((n, i) => `<div class="row"><span><b style="color:${CC[i]}">●</b> ${n}</span><span>${cnt[i]}</span></div>`).join("") +
    `<div class="row" style="margin-top:6px"><span>Pekerja binaan (8)</span><span></span></div>` + WN.map((n, i) => wc[i] ? `<div class="row"><span>${n}</span><span>${wc[i]}</span></div>` : "").join("") +
    `<div class="row"><span>Lori hantar bahan</span><span>${s.trucks.filter(t => t.s).length}/2 bergerak</span></div><div class="row"><span>Keputusan</span><span>Utility AI + FSM</span></div>`;
  const ev = world.events; const evKey = ev.length ? ev[ev.length - 1].tick * 1000 + ev.length : 0; if (evKey !== lastEvIdx) { lastEvIdx = evKey; $("ev").innerHTML = ev.slice(-14).reverse().map(e => { const [ic, tx] = evText(e); return `<div><time>${fmtT(e.tick)}</time>${e.site ? "<b>#" + e.site + "</b> " : ""}${ic} ${tx}</div>`; }).join(""); }
}

// ---- Sudut & Suasana pickers (display only: camera presets and a viewing time/weather; the simulation itself is untouched)
const VIEWS: { n: string; f: () => [number, number, number, number, number, number] }[] = [   // [x, y, z, th, ph, dist]
  { n: "🛰️ Udara tinggi", f: () => [0, 0, 0, 0.78, 1.0, 520] },
  { n: "🏙️ Isometrik bandar", f: () => [0, 0, 0, 0.785, 0.62, 380] },
  { n: "🛣️ Aras jalan", f: () => [-20, 1.6, GRID[1] - C, Math.PI / 2, 0.05, 26] },
  { n: "🚉 Stesen LRT", f: () => [0, 9, -176, 0.5, 0.16, 42] },
  { n: "🌉 Sungai & jambatan", f: () => [GRID[1] - C, 0, riverZ(GRID[1] - C), 2.6, 0.42, 120] },
  { n: "🦆 Kolam kampung", f: () => [POND[0], 0, POND[1], 0.9, 0.35, 70] },
  { n: "🏪 Pekan & kedai", f: () => { const l = getLots().find(q => q.kind === "shop")!; const [x, z] = P(l.x, l.y); return [x, 2, z + l.d / 2, 0, 0.22, 46]; } },
  { n: "🛍️ Pasar malam", f: () => { const [x, z] = P(372, 125); return [x, 1, z, 0.6, 0.35, 50]; } },
  { n: "🏡 Kampung", f: () => { const [x, z] = P(374, 280); return [x, 1, z, 0.8, 0.4, 72]; } },
  { n: "🕌 Masjid", f: () => [LM.mosque[0], 6, LM.mosque[1], 0.5, 0.18, 62] },
  { n: "⛵ Jeti & pantai", f: () => [LM.jetty[0] + 45, 0, LM.jetty[1], 0.35, 0.3, 140] },
  { n: "🌳 Pinggir hutan", f: () => [0, 0, -262, Math.PI, 0.22, 120] },
];
const MOODS: { n: string; min: number; cond: number; wx: number; g?: number }[] = [
  { n: "⏱️ Ikut simulasi", min: -1, cond: -1, wx: 0 }, { n: "☀️ Siang cerah", min: 720, cond: 0, wx: 0 }, { n: "🌅 Pagi keemasan", min: 420, cond: 0, wx: 0, g: 1 },
  { n: "🌇 Senja keemasan", min: 1050, cond: 0, wx: 0, g: 1 }, { n: "🌙 Malam berlampu", min: 1290, cond: 0, wx: 0, g: 2 }, { n: "☁️ Mendung", min: 790, cond: 1, wx: 0.15 }, { n: "🌧️ Hujan lebat", min: 900, cond: 3, wx: 0.9 },
];
{ const mk = (id: string, title: string, items: string[], on: (i: number) => void) => { const sel = document.createElement("select"); sel.id = id; sel.title = title; sel.className = "pick";
    sel.innerHTML = items.map((t, i) => `<option value="${i}">${t}</option>`).join(""); sel.onchange = () => on(+sel.value); document.getElementById("top")?.appendChild(sel); return sel; };
  const vs = mk("sudut", "Sudut kamera", ["🎥 Sudut…", ...VIEWS.map(v => v.n)], i => { if (!i) return; const [x, y, z, t, p, d] = VIEWS[i - 1].f(); camMode = "aerial"; tgt.set(x, y, z); th = t; ph = p; dist = d; refreshUI(); vs.value = "0"; });
  mk("suasana", "Suasana paparan (tidak mengubah simulasi)", MOODS.map(m => m.n), i => { const m = MOODS[i]; VIS.min = m.min; VIS.cond = m.cond; VIS.wx = m.wx; VIS.grade = m.g || 0; });
  (window as any).__rwVis = { views: VIEWS.map(v => v.n), moods: MOODS.map(m => m.n), view: (i: number) => { vs.value = String(i + 1); vs.onchange!(new Event("change")); }, mood: (i: number) => { const m = MOODS[i]; VIS.min = m.min; VIS.cond = m.cond; VIS.wx = m.wx; VIS.grade = m.g || 0; } }; }
{ const qb = document.createElement("button"); qb.id = "qual"; qb.textContent = HQ ? "✨ Kualiti tinggi" : isLowEnd ? "📱 Jimat" : "⚡ Ringan"; qb.title = "Jimat = untuk telefon (paling lancar, bateri tahan). Ringan = lancar & data kecil. Kualiti tinggi = tekstur foto dari internet (lebih berat). Klik untuk tukar.";
  qb.onclick = () => { try { const next = HQ ? ["0", "1"] : isLowEnd ? ["0", "0"] : ["1", "0"]; localStorage.setItem("rw.hq", next[0]); localStorage.setItem("rw.lite", next[1]); } catch { /* ignore */ } location.reload(); }; document.getElementById("top")?.appendChild(qb); }

// ------------------------------------------------------------------ kad maklumat (klik rumah/kedai) + mod foto
{
  const FAM = ["Ahmad", "Lim", "Kumar", "Hassan", "Tan", "Rahman", "Singh", "Wong", "Ismail", "Ali", "Chong", "Nair", "Yusof", "Lee", "Abdullah", "Raj"], STY = ["Rumah biasa", "Rumah kampung (bertiang)", "Rumah teres 2 tingkat", "Semi-D", "Rumah moden"];
  const card = document.createElement("div"); card.style.cssText = "position:fixed;left:50%;bottom:64px;transform:translateX(-50%);padding:8px 14px;border-radius:12px;background:rgba(10,16,30,.86);color:#fff;font:12.5px/1.5 system-ui;display:none;z-index:6;border:1px solid rgba(255,255,255,.2);pointer-events:none;max-width:86vw;text-align:center"; document.body.appendChild(card);
  const ray = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BASE), hit = new THREE.Vector3(), nd = new THREE.Vector2(); let hideT = 0, dx0 = 0, dy0 = 0;
  canvas.addEventListener("pointerdown", e => { dx0 = e.clientX; dy0 = e.clientY; });
  canvas.addEventListener("pointerup", e => {
    if (Math.hypot(e.clientX - dx0, e.clientY - dy0) > 5 || e.button !== 0) return;
    nd.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(nd, camera); pl.constant = -(BASE + bendW(tgt.x, tgt.z)[1]); if (!ray.ray.intersectPlane(pl, hit)) return; { const [lx, lz] = unW(hit.x, hit.z); hit.x = lx; hit.z = lz; }
    let best = -1, bd = 1e9; const L = getLots(); L.forEach((l, i) => { const [x, z] = P(l.x, l.y); const dx = Math.abs(hit.x - x) - l.w / 2, dz = Math.abs(hit.z - z) - l.d / 2, dd = Math.max(dx, dz); if (dd < bd) { bd = dd; best = i; } });
    if (best < 0 || bd > 3) { card.style.display = "none"; return; }
    const l = L[best], r = rnd(best * 53 + 5), fam = FAM[Math.floor(r() * FAM.length)], occ = 2 + Math.floor(r() * 5); let t = "";
    if (l.kind === "house") { const q = rnd(best * 977 + 3)(), sty = q < 0.28 ? 0 : q < 0.48 ? 1 : q < 0.68 ? 2 : q < 0.84 ? 3 : 4; t = `<b>🏠 Rumah Keluarga ${fam}</b><br>${STY[sty]} · ${occ} penghuni · lot #${best}`; }
    else if (l.kind === "shop") { t = `<b>🏪 ${shopNames[best % shopNames.length]}</b><br>Buka 9:00 – 22:00 · pemilik: En. ${fam} · lot #${best}`; }
    else t = `<b>🌳 Tapak kosong</b><br>Lot #${best} · belum dibangunkan`;
    card.innerHTML = t; card.style.display = "block"; clearTimeout(hideT); hideT = window.setTimeout(() => { card.style.display = "none"; }, 6000);
  });
  const pb = document.createElement("button"); pb.id = "photo"; pb.textContent = "📷 Foto"; pb.title = "Tangkap gambar bersih dengan tarikh & masa simulasi";
  pb.onclick = () => {
    if (!HQ && !hqDone) { pb.textContent = "⏳ Memuat tekstur foto…"; loadHQ(); window.setTimeout(() => { pb.textContent = "📷 Foto"; pb.click(); }, 4500); return; }
    const ui = ["top", "left", "right"].map(i => document.getElementById(i)).filter(Boolean) as HTMLElement[], foot = document.querySelector("footer") as HTMLElement | null, old = ui.map(e => e.style.display);
    ui.forEach(e => { e.style.display = "none"; }); if (foot) foot.style.display = "none"; card.style.display = "none";
    requestAnimationFrame(() => { const pr0 = renderer.getPixelRatio(), sm0 = sun.shadow.mapSize.x; if (sm0 < 4096) { sun.shadow.mapSize.set(4096, 4096); sun.shadow.map?.dispose(); sun.shadow.map = null; } renderer.setPixelRatio(Math.min(4, 3840 / innerWidth)); renderer.setSize(innerWidth, innerHeight, false); renderer.shadowMap.needsUpdate = true; warpRigid(true); renderer.render(scene, camera); warpRigid(false); const smRestore = () => { if (sm0 < 4096) { sun.shadow.mapSize.set(sm0, sm0); sun.shadow.map?.dispose(); sun.shadow.map = null; } }; const c2 = document.createElement("canvas"); c2.width = canvas.width; c2.height = canvas.height; const x = c2.getContext("2d")!; x.drawImage(canvas, 0, 0);
      const hh = world.clock.minuteOfDay, label = `REAL WORLD 365 · Hari ${world.clock.day + 1} · ${String(Math.floor(hh / 60)).padStart(2, "0")}:${String(Math.floor(hh % 60)).padStart(2, "0")}`; x.font = `${Math.round(c2.width / 55)}px system-ui`; x.fillStyle = "rgba(0,0,0,.45)"; x.fillRect(12, c2.height - 12 - c2.width / 40, x.measureText(label).width + 20, c2.width / 40); x.fillStyle = "#fff"; x.fillText(label, 22, c2.height - 18 - c2.width / 160);
      renderer.setPixelRatio(pr0); smRestore(); resize();
      c2.toBlob(b => { if (b) { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "real-world-365.png"; a.click(); } ui.forEach((e, i) => { e.style.display = old[i]; }); if (foot) foot.style.display = ""; }); });
  };
  document.getElementById("top")?.appendChild(pb);
  const tb = document.createElement("button"); tb.id = "top90"; tb.textContent = "🛰 Atas 90°"; tb.title = "Pandangan dron tegak dari atas (utara di atas)";
  tb.onclick = () => { camMode = "aerial"; th = 0; ph = 1.565; dist = 330; tgt.set(0, 0, 0); refreshUI(); }; document.getElementById("top")?.appendChild(tb);
}
const LIFE_FROM = scene.children.length;
LIFE = initLife({ scene, M, G, P, GRID, ROAD_W, WORLD, C, BASE, mat, addM, rnd, world: () => world, getLots, setPerson, hidePerson, OFF_A, N_A, mult: () => mult, frac: () => acc, buildHouseVariant, shopLamp: SHOPLAMP, renderer, camera });
// ---- yard greenery: shrubs, kampung trees (with trunks) and ground-cover patches in the open lawns of every block (instanced: 3 draw calls)
collectOcc(LIFE_FROM);
const LM = initLandmarks({ scene, G, M, mat, BASE, rnd, lowEnd: isLowEnd, free: (x, z, m) => landClear(x, z, m) && Math.abs(z + 176) > 8 + m && !(Math.max(Math.abs(x), Math.abs(z)) < WORLD / 2 + m && GRID.some(g => Math.abs(x - (g - C)) < ROAD_W / 2 + m || Math.abs(z - (g - C)) < ROAD_W / 2 + m)) && !OCC.some(o => x > o[0] - m && x < o[2] + m && z > o[1] - m && z < o[3] + m) });
OCC.push([LM.mosque[0] - 21, LM.mosque[1] - 21, LM.mosque[0] + 21, LM.mosque[1] + 21]);
{ const gr = rnd(5150), dummy = new THREE.Object3D(), c = new THREE.Color(), free = (x: number, z: number, m: number) => landClear(x, z) && !OCC.some(o => x > o[0] - m && x < o[2] + m && z > o[1] - m && z < o[3] + m);
  const bush: number[][] = [], tree: number[][] = [];
  for (let i = 0; i < GRID.length - 1; i++) for (let j = 0; j < GRID.length - 1; j++) { const x0 = GRID[i] + ROAD_W / 2 + 4 - C, x1 = GRID[i + 1] - ROAD_W / 2 - 4 - C, z0 = GRID[j] + ROAD_W / 2 + 4 - C, z1 = GRID[j + 1] - ROAD_W / 2 - 4 - C;
    for (let k = 0, nb = 0, nt = 0; k < 400 && (nb < 34 || nt < 12); k++) { const clump = gr() < 0.5, x = x0 + gr() * (x1 - x0), z = z0 + gr() * (z1 - z0);
      if (nt < 12 && !clump) { if (free(x, z, 3)) { tree.push([x, z, 0.9 + gr() * 0.9]); nt++; } }
      else if (nb < 34 && free(x, z, 1)) { const n = 1 + Math.floor(gr() * 3); for (let q = 0; q < n; q++) bush.push([x + (gr() - 0.5) * 3, z + (gr() - 0.5) * 3, 0.6 + gr() * 0.9]); nb++; } } }
  // town edge -> forest: scattered trees and thickets thinning out into the belt (no more bare grass ring), roads kept clear
  for (let k = 0, n = 0; k < 4000 && n < (isLowEnd ? 260 : 520); k++) { const a = gr() * 6.283, rr = WORLD / 2 + 6 + Math.pow(gr(), 0.8) * 95, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (GRID.some(g => Math.abs(x - (g - C)) < ROAD_W / 2 + 4 || Math.abs(z - (g - C)) < ROAD_W / 2 + 4) || !free(x, z, 2)) continue; n++;
    if (gr() < 0.55) tree.push([x, z, 0.9 + gr() * 1.1]); else for (let q = 0; q < 3; q++) bush.push([x + (gr() - 0.5) * 4, z + (gr() - 0.5) * 4, 0.7 + gr() * 1.0]); }
  const put = (geo: any, m: any, list: number[][], f: (d: any, e: number[]) => void, col: boolean, shadow: boolean) => { const im = new THREE.InstancedMesh(geo, m, list.length);
    list.forEach((e, k) => { f(dummy, e); dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix); if (col) im.setColorAt(k, c.setHex(CANOPY_GREENS[Math.floor(gr() * CANOPY_GREENS.length)]).convertSRGBToLinear().multiplyScalar(3.6 + gr() * 1.2)); });
    im.castShadow = shadow; im.receiveShadow = true; scene.add(im); };
  put(canopyLite, canopyMat, bush, (d, [x, z, s]) => { d.position.set(x, BASE + s * 0.3, z); d.scale.set(s * 1.1, s * 0.75, s); d.rotation.set(0, gr() * 6.28, 0); }, true, !isLowEnd);
  put(canopyGeo, canopyMat, tree, (d, [x, z, s]) => { d.position.set(x, BASE + 3.4 * s + 1.2, z); d.scale.set(2.6 * s, 2.2 * s, 2.6 * s); d.rotation.set(0, gr() * 6.28, 0); }, true, true);
  put(G.cyl(0.18, 1, 6), M.bark, tree, (d, [x, z, s]) => { d.position.set(x, BASE, z); d.scale.set(s, 3.6 * s + 0.6, s); d.rotation.set(0, 0, 0); }, false, true);
  console.log("[green]", bush.length, "pokok renek,", tree.length, "pokok"); }

// ---- landscape bend (display only): static things are bent once, everything else is shifted rigidly every frame
for (const o of [sky, bd, rain, spt, bolt, sun, sun.target]) o.userData.noWarp = true;
const RIGID: any[] = [];
{ const box = new THREE.Box3(), sz = new THREE.Vector3(); let nV = 0, nI = 0;
  const vertsOf = (o: any) => o.traverse((m: any) => { if (m.isMesh && !m.isInstancedMesh && !m.userData.warped) { warpMeshVertices(m); nV++; } else if (m.isInstancedMesh && !m.userData.warped) { warpInstances(m); nI++; } });
  for (const o of scene.children) { const u = o.userData;
    if (u.noWarp || u.warped) continue;
    if (u.bendVerts) { vertsOf(o); u.warped = true; continue; }
    if (o.isInstancedMesh) { warpInstances(o); nI++; continue; }
    if (o.isGroup && o.children.length && o.children.every((c: any) => c.isInstancedMesh)) { o.children.forEach((c: any) => { warpInstances(c); nI++; }); u.warped = true; continue; }
    if (o.isMesh && !u.dynamic) { box.setFromObject(o).getSize(sz); if (Math.max(sz.x, sz.z) > 25) { warpMeshVertices(o); nV++; continue; } }
    // groups parked at the origin hold things spread over the map: shift each child on its own
    if (o.isGroup && Math.abs(o.position.x) + Math.abs(o.position.z) < 0.5 && o.children.length) RIGID.push(...o.children); else RIGID.push(o); }
  console.log("[warp] verts", nV, "inst", nI, "rigid", RIGID.length); }
const rigSave = new Float32Array(RIGID.length * 4), wp = new THREE.Vector3();
// shift + turn: each object also turns by the local bend angle, so cars, buses and the train follow the curved roads and
// houses line up with the street they face
function warpRigid(on: boolean) {
  for (let i = 0; i < RIGID.length; i++) { const o = RIGID[i], p = o.position, k = i * 4;
    if (on) { rigSave[k] = p.x; rigSave[k + 1] = p.y; rigSave[k + 2] = p.z; rigSave[k + 3] = o.rotation.y; if (!o.visible) continue; o.getWorldPosition(wp);
      const [x, h, z] = bendW(wp.x, wp.z), [x2, , z2] = bendW(wp.x + 1, wp.z); p.x += x - wp.x; p.y += h; p.z += z - wp.z; if (o.rotation.x === 0 && o.rotation.z === 0) o.rotation.y -= Math.atan2(z2 - z, x2 - x); }
    else { p.x = rigSave[k]; p.y = rigSave[k + 1]; p.z = rigSave[k + 2]; o.rotation.y = rigSave[k + 3]; } }
}
STUDIO = initStudio({ seed: () => seed, world: () => world, P, getLots, SITE, setSpeed, resize: () => resize(), canvas, camera, renderer, view: (t: number, p: number, d: number, x: number, z: number) => { camMode = "aerial"; th = t; ph = p; dist = d; tgt.set(x, 2, z); } });
// ------------------------------------------------------------------ dasar & peristiwa, ikut orang, berita bandar
{
  const el = (id: string) => document.getElementById(id) as any;
  const pol = () => world.policy, sbx = () => { el("sbx").textContent = sandbox() ? "🧪 mod uji — tidak disegerak server" : ""; };
  const labels = () => { el("o_shop").textContent = Math.round(pol().shopTax * 100) + "%"; el("o_work").textContent = "RM " + pol().workerTax; el("o_wage").textContent = pol().wageMul.toFixed(1) + "×"; el("p_shop").value = String(Math.round(pol().shopTax * 100)); el("p_work").value = String(pol().workerTax); el("p_wage").value = String(pol().wageMul); };
  const push = (c: any) => { const e = [world.clock.tick, c]; const list = getSched(); list.push(e); try { localStorage.setItem(SCHED_KEY, JSON.stringify(list)); } catch { /* ignore */ } (world as any).sched.push([e[0], c]); serverMode = false; sbx(); save(); };
  const pc = () => push({ policy: { shopTax: +el("p_shop").value / 100, workerTax: +el("p_work").value, wageMul: +el("p_wage").value } });
  for (const [id, f] of [["p_shop", () => (el("o_shop").textContent = el("p_shop").value + "%")], ["p_work", () => (el("o_work").textContent = "RM " + el("p_work").value)], ["p_wage", () => (el("o_wage").textContent = (+el("p_wage").value).toFixed(1) + "×")]] as [string, () => void][]) { el(id).oninput = f; el(id).onchange = pc; }
  el("ev_rain").onclick = () => push({ weather: 3 }); el("ev_clear").onclick = () => push({ weather: 0 });
  let fi = 0; el("ev_fest").onclick = () => { const k = ["raya", "merdeka", "cny"][fi++ % 3]; if (LIFE) { LIFE.shared.fest = k; LIFE.shared.festUntil = world.clock.tick + 1440; } };
  const STN = ["menunggu", "berjalan", "bekerja", "makan", "tidur"], RSN = ["", "lapar", "letih", "waktu kerja", "balik rumah", "malam"];
  el("ev_follow").onclick = () => { const a = world.agents; let n = followI + 1; for (let k = 0; k < a.active; k++) { const i = (followI + 1 + k) % a.active; if (a.state[i] === AState.Moving) { n = i; break; } } followI = n; camMode = "follow"; dist = 28; ph = 0.4; refreshUI(); };
  addEventListener("keydown", e => { if (e.key === "6") { el("ev_follow").onclick(); } });
  labels(); sbx();
  const news = document.createElement("div"); news.className = "hud"; news.style.cssText = "position:fixed;top:var(--toph,128px);left:50%;transform:translateX(-50%);padding:4px 14px;border-radius:14px;background:rgba(10,16,30,.78);color:#fff;font:12.5px system-ui;display:none;pointer-events:none;z-index:5;border:1px solid rgba(255,255,255,.18);max-width:88vw;text-align:center"; document.body.appendChild(news);
  let nT = 0, lastEt = world.clock.tick, lastDayN = world.clock.day, lastTr = world.treasury, lastCond = world.weather.cond;
  const show = (t: string) => { news.textContent = t; news.style.display = "block"; nT = 10; };
  setInterval(() => {
    const w = world, ev = w.events, now = w.clock.tick; let head = "";
    if (now < lastEt) { lastEt = now; lastDayN = w.clock.day; lastTr = w.treasury; }
    for (let i = ev.length - 1; i >= 0 && ev[i].tick > lastEt; i--) { const e = ev[i]; const t = e.type === "PROJECT_APPROVED" ? `📰 Projek rumah #${e.site} diluluskan` : e.type === "MOVE_IN" ? `🏡 Keluarga baharu berpindah ke rumah #${e.site}` : e.type === "INSPECTION_PASS" ? `✅ Rumah #${e.site} lulus pemeriksaan` : e.type === "INSPECTION_FAIL" ? `⚠️ Rumah #${e.site} gagal pemeriksaan — kerja semula` : e.type === "IMMIGRANTS" ? `👥 ${e.n} penduduk baharu tiba` : e.type === "PROJECT_DEFERRED" ? "⏸️ Projek ditangguh: dana tidak cukup" : ""; if (t && !head) head = t; }
    lastEt = ev.length ? Math.max(lastEt, ev[ev.length - 1].tick) : lastEt;
    if (w.clock.day !== lastDayN) { const d = w.treasury - lastTr; lastDayN = w.clock.day; lastTr = w.treasury; if (!head && Math.abs(d) > 1) head = `💰 Perbendaharaan ${d >= 0 ? "naik" : "turun"} ${rm(Math.abs(d))} semalam · harga makanan RM ${w.price()}`; }
    if (w.weather.cond !== lastCond) { if (w.weather.cond === 3 && !head) head = "⛈️ Amaran hujan lebat — banjir kilat mungkin berlaku"; lastCond = w.weather.cond; }
    if (head) show(head); else if (nT > 0 && --nT <= 0) news.style.display = "none";
    if (camMode === "follow") { const a = w.agents, i = followI % Math.max(1, a.active); el("follow").textContent = `Orang #${i + 1} · ${STN[a.state[i]] ?? ""}${RSN[a.reason[i]] ? " (" + RSN[a.reason[i]] + ")" : ""} · lapar ${Math.round(a.hunger[i] * 100)}% · tenaga ${Math.round(a.energy[i] * 100)}% · dompet ${rm(a.wallet[i])}`; } else el("follow").textContent = "";
  }, 1000);
}
// Fasa 20: laporan harian bandar (baca sahaja)
initReport({ world: () => world, top: document.getElementById("top"), catchingUp: () => $("ff").style.display === "flex" });
// Model 3D realistik (.glb) dari /models/manifest.json; kosong = model prosedur biasa.
// Prop jalan realistik (CC0): kedudukan daripada susun atur statik + RNG sendiri, tidak sentuh simulasi.
function propSpots(): PropSpot[] {
  const out: PropSpot[] = [], pr = rnd(36524), y = BASE;
  getLots().forEach(l => { if (l.kind !== "shop") return; const [x, z] = P(l.x, l.y), fz = z + l.d / 2;
    out.push({ id: "trash_can", x: x - l.w / 2 - 0.9, y, z: fz + 0.8, ry: pr() * 6.28 });
    out.push({ id: "planter_box", x: x - l.w / 2 - 0.9, y, z: fz - 2.2, ry: Math.PI / 2 }, { id: "planter_box", x: x + l.w / 2 + 0.9, y, z: fz - 4.4, ry: Math.PI / 2 });
    out.push({ id: "barrel", x: x + l.w / 2 + 1.0, y, z: z - l.d / 2 + 1.2, ry: pr() * 6.28 }, { id: "cardboard_box", x: x + l.w / 2 + 1.2, y, z: z - l.d / 2 + 2.6, ry: pr() * 6.28 }); });
  for (let i = 0; i < GRID.length - 1; i++) for (let j = 0; j < GRID.length; j++) {
    const t = (GRID[i] + GRID[i + 1]) / 2 - C + 4, g = GRID[j] - C, e = ROAD_W / 2 + 2.4;
    for (const [x, z, ry] of [[t, g + e, 0], [g + e, t, Math.PI / 2]] as number[][]) {
      const q = pr(); if (q < 0.22) out.push({ id: "street_bench", x, y: 0.16, z, ry }, { id: "trash_can", x: x + (ry ? 0 : 2.2), y: 0.16, z: z + (ry ? 2.2 : 0), ry: 0 });
      else if (q < 0.34) out.push({ id: "wooden_bench", x, y: 0.16, z, ry });
    }
    if (j < GRID.length && pr() < 0.35) out.push({ id: "fire_hydrant", x: GRID[i] - C + ROAD_W / 2 + 1.1, y: 0.16, z: g + ROAD_W / 2 + 1.1, ry: pr() * 6.28 });
  }
  { const [dx, dz] = P(28, 28); for (let k = 0; k < 6; k++) out.push({ id: k < 3 ? "barrel" : "cardboard_box", x: dx + 12.2 + (k % 2) * 0.9, y, z: dz - 5 + k * 1.3, ry: pr() * 6.28 });
    for (let k = 0; k < 3; k++) out.push({ id: "road_barrier", x: dx - 16 + k * 3.2, y, z: dz + 11, ry: 0 });
    out.push({ id: "covered_car", x: dx - 14.5, y, z: dz + 3, ry: Math.PI / 2 }); }
  return out;
}
// Realistic shop building (kind "shop"): replaces the procedural shop body; the lot, parked cars and the sim are untouched.
function placeShopModel() {
  const e = modelsOf("shop")[0]; if (!e) return;
  loadModel(e).then(tpl => { if (!tpl) return;
    const sz = new THREE.Box3().setFromObject(tpl).getSize(new THREE.Vector3());
    for (const s of SHOPS) { const o = tpl.clone(); o.scale.setScalar(s.w / Math.max(0.01, sz.x)); o.name = `shop:${e.id}`; s.g.add(o); s.body.visible = false; }
    renderer.shadowMap.needsUpdate = true; console.info(`[models] ${SHOPS.length} kedai guna ${e.id}`);
  });
}
loadManifest().then(list => {
  placeShopModel();
  if (list.length) placeProps(scene, propSpots()).then(n => console.info(`[models] ${n} prop diletakkan`)).catch(e => console.warn("[models] prop gagal", e));
  const t = creditsText(); if (t) { const d = document.createElement("div"); d.id = "credits"; d.textContent = t; d.style.cssText = "position:fixed;left:6px;bottom:4px;font:10px system-ui;color:#fff8;pointer-events:none;z-index:5"; document.body.appendChild(d); }
  if (list.length) console.info(`[models] ${list.length} model dalam manifest`);
});
(window as any).__rwModels = { loadManifest, loadModel, spots: () => propSpots(), view: (x: number, z: number, d: number, t = 0.6, p = 0.12) => { camMode = "aerial"; th = t; ph = p; dist = d; tgt.set(x, 1.5, z); } };
// ------------------------------------------------------------------ main loop
function resize() { const h = innerHeight, w = STUDIO?.active ? Math.floor(h * 9 / 16) : innerWidth; renderer.setSize(w, h, false); canvas.style.cssText = STUDIO?.active ? `inset:0 auto auto 50%;transform:translateX(-50%);width:${w}px;height:${h}px` : ""; camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize(); buildPkgs(); refreshUI();
// side panels start below the top bar, however many rows its buttons wrap into
{ const bar = document.getElementById("top");
  if (bar && typeof ResizeObserver !== "undefined") new ResizeObserver(() => document.documentElement.style.setProperty("--toph", `${Math.ceil(bar.getBoundingClientRect().bottom) + 8}px`)).observe(bar); }
{ const top = document.getElementById("top"), mt = document.getElementById("mtg");   // phones: controls fold away so the city fills the screen
  if (top && mt) { if (innerWidth <= 600) top.classList.add("min"); mt.onclick = () => top.classList.toggle("min"); } }
let last = performance.now(), saveT = 0;
// ---- redraw the sun's shadow map only every 2nd frame (phones: 4th), and trade pixels for frame rate when it drops (all quality modes)
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
const DPR_MAX = renderer.getPixelRatio(), DPR_MIN = Math.min(DPR_MAX, isLowEnd ? 0.6 : 0.7), SH_EVERY = isLowEnd ? 4 : 2; let shN = 0, dprT = 0, dprN = 0, dprS = 0;
function adaptQuality(dt: number, busy: boolean) {
  if (++shN % SH_EVERY === 0) renderer.shadowMap.needsUpdate = true;
  if (busy) { dprT = dprN = dprS = 0; return; } dprT += dt; dprS += dt; dprN++; if (dprT < 2) return;
  const avg = dprS / dprN, pr = renderer.getPixelRatio(); dprT = dprN = dprS = 0;
  const np = avg > 0.036 ? Math.max(DPR_MIN, pr - 0.15) : avg < 0.022 ? Math.min(DPR_MAX, pr + 0.1) : pr;
  if (Math.abs(np - pr) > 1e-3) { renderer.setPixelRatio(np); resize(); console.log("[perf] dpr", np.toFixed(2), "avg ms", Math.round(avg * 1000)); }
}
function frame(now: number) {
  { const ts = now / 1000; for (const s of G.SWAY) { s.o.rotation.z = Math.sin(ts * 1.4 + s.p) * s.a; s.o.rotation.x = Math.cos(ts * 1.1 + s.p) * s.a * 0.7; } }
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (serverMode) ffTarget = Math.floor(srvTick + (now - srvAt) / 1000 * srvRate);
  if (world.clock.tick < ffTarget) {                       // offline catch-up (macro replay of elapsed time, deterministic)
    setFF(true); const t0 = performance.now();
    while (world.clock.tick < ffTarget && performance.now() - t0 < 30) world.step(Math.min(240, ffTarget - world.clock.tick));
    const p = world.clock.tick / ffTarget; ($("ffbar").firstElementChild as HTMLElement).style.width = p * 100 + "%"; $("ffs").textContent = `Hari ${Math.floor(world.clock.tick / 1440) + 1} / ${Math.floor(ffTarget / 1440) + 1}`;
    if (world.clock.tick >= ffTarget) setFF(false);
  } else if (mult > 0 && !serverMode) {
    acc += dt * mult / 60; let n = Math.min(Math.floor(acc), 1500); acc -= Math.floor(acc); if (n > 0) world.step(n);
  }
  LIFE.update(dt, now / 1000); updateEnv(); updateLightning(dt); updatePuddles(dt); updateSplash(vWx()); updateActors(now / 1000); updateTraffic(dt); updateCamera(dt); updateRain(dt); { const m = vMin(); LM.update(now / 1000, m < 400 || m > 1150 ? 1 : 0); }
  uiT += dt; if (uiT > 0.5) { uiT = 0; updateUI(); }
  saveT += dt; if (saveT > 3) { saveT = 0; save(); }
  adaptQuality(dt, world.clock.tick < ffTarget); warpRigid(true); renderer.render(scene, camera); warpRigid(false); requestAnimationFrame(frame);
}
addEventListener("pagehide", save); document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
syncServer(true); setInterval(() => syncServer(false), 30000);
requestAnimationFrame(frame);
(window as any).__rw = { get world() { return world; }, scene,  setSpeed, info: () => ({ ...renderer.info.render, geo: renderer.info.memory.geometries, tex: renderer.info.memory.textures, dpr: renderer.getPixelRatio() }), setCam: (c: Cam) => { camMode = c; refreshUI(); }, view: (t: number, p: number, d: number, x: number, z: number) => { th = t; ph = p; dist = d; tgt.set(x, 3, z); } };

