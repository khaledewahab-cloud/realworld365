/* eslint-disable @typescript-eslint/no-explicit-any */
// Realistic-look helpers: procedural PBR textures (no external images), geometry builders. Pure rendering — never touches sim state.
declare const THREE: any;
import { realCar, type BodyKind } from "./car3d";
import { realPalm } from "./palm3d";

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const cv = (w: number, h = w) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
export function toTex(c: HTMLCanvasElement, rx = 1, ry = 1, srgb = true) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.encoding = THREE.sRGBEncoding; return t; }
export const lin = (hex: number) => new THREE.Color(hex).convertSRGBToLinear();
const matCache = new Map<string, any>();
/** Memoised standard material (same colour+options => same instance): far fewer materials, so static geometry can be merged into few draw calls. */
export const mat = (c: number, o: any = {}) => { const key = c + "|" + Object.keys(o).sort().map(k => { const v = o[k]; return k + "=" + (v && typeof v === "object" ? (v.uuid ?? JSON.stringify(v)) : v); }).join(","); let m = matCache.get(key); if (!m) { m = new THREE.MeshStandardMaterial({ color: lin(c), roughness: 0.9, metalness: 0, ...o }); matCache.set(key, m); } return m; };

function noise(ctx: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number, lo: number, hi: number, a = 0.5, size = 1) {
  for (let i = 0; i < n; i++) { const v = Math.floor(lo + r() * (hi - lo)); ctx.fillStyle = `rgba(${v},${v},${v},${a})`; ctx.fillRect(r() * w, r() * h, size, size); }
}
export function grassCanvas(): HTMLCanvasElement {
  const c = cv(512), x = c.getContext("2d")!, r = rng(11); x.fillStyle = "#4c6b2c"; x.fillRect(0, 0, 512, 512);
  const pal = ["#66863a", "#4a6a2a", "#7c9444", "#566f2e", "#8a9a48", "#3f5a24", "#9aa050"];
  for (let i = 0; i < 420; i++) { x.globalAlpha = 0.10; x.fillStyle = pal[Math.floor(r() * pal.length)]; x.beginPath(); x.arc(r() * 512, r() * 512, 6 + r() * 34, 0, 7); x.fill(); }
  x.globalAlpha = 0.7;
  for (let i = 0; i < 9000; i++) { x.strokeStyle = pal[Math.floor(r() * pal.length)]; x.lineWidth = 1; const px = r() * 512, py = r() * 512; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 3, py - 2 - r() * 5); x.stroke(); }
  x.globalAlpha = 1; return c;
}
export function asphaltCanvas(): HTMLCanvasElement {
  const c = cv(512), x = c.getContext("2d")!, r = rng(21); x.fillStyle = "#3b3d41"; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) { x.globalAlpha = 0.06; x.fillStyle = r() < 0.5 ? "#2a2b2e" : "#4c4e53"; x.beginPath(); x.arc(r() * 512, r() * 512, 10 + r() * 50, 0, 7); x.fill(); }
  x.globalAlpha = 1; noise(x, 512, 512, r, 16000, 25, 130, 0.55, 1.5);
  x.strokeStyle = "rgba(15,15,16,.5)"; x.lineWidth = 1; for (let i = 0; i < 7; i++) { let px = r() * 512, py = r() * 512; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (r() - 0.5) * 40; py += (r() - 0.2) * 40; x.lineTo(px, py); } x.stroke(); }
  return c;
}
export function dashCanvas(): HTMLCanvasElement { const c = cv(32, 128), x = c.getContext("2d")!; x.clearRect(0, 0, 32, 128); x.fillStyle = "rgba(235,235,225,.92)"; x.fillRect(12, 8, 8, 56); return c; }
export function concreteCanvas(): HTMLCanvasElement {
  const c = cv(256), x = c.getContext("2d")!, r = rng(31); x.fillStyle = "#a6a6a1"; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) { x.globalAlpha = 0.08; x.fillStyle = r() < 0.5 ? "#85857f" : "#bdbdb7"; x.beginPath(); x.arc(r() * 256, r() * 256, 8 + r() * 30, 0, 7); x.fill(); }
  x.globalAlpha = 1; noise(x, 256, 256, r, 5000, 100, 200, 0.35, 1.5); return c;
}
export function sidewalkCanvas(): HTMLCanvasElement {
  const c = concreteCanvas(), x = c.getContext("2d")!; x.strokeStyle = "rgba(60,60,58,.7)"; x.lineWidth = 2; x.strokeRect(1, 1, 254, 254); x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 256); x.stroke(); return c;
}
export function brickCanvas(): HTMLCanvasElement {
  const c = cv(256), x = c.getContext("2d")!, r = rng(41); x.fillStyle = "#b8b1a2"; x.fillRect(0, 0, 256, 256);
  const rows = 8, bh = 256 / rows, bw = 64;
  for (let j = 0; j < rows; j++) for (let i = -1; i < 4; i++) {
    const off = (j % 2) * (bw / 2), cr = 150 + r() * 40, cg = 62 + r() * 24, cb = 42 + r() * 18;
    x.fillStyle = `rgb(${cr | 0},${cg | 0},${cb | 0})`; x.fillRect(i * bw + off + 2, j * bh + 2, bw - 4, bh - 4);
    x.fillStyle = "rgba(0,0,0,.08)"; x.fillRect(i * bw + off + 2, j * bh + bh - 6, bw - 4, 4);
  }
  noise(x, 256, 256, r, 3000, 40, 160, 0.25, 1.5); return c;
}
export function plasterCanvas(): HTMLCanvasElement { const c = cv(256), x = c.getContext("2d")!, r = rng(51); x.fillStyle = "#e9e4d8"; x.fillRect(0, 0, 256, 256); noise(x, 256, 256, r, 9000, 150, 255, 0.18, 2); for (let i = 0; i < 40; i++) { x.globalAlpha = 0.04; x.fillStyle = "#666"; x.beginPath(); x.arc(r() * 256, r() * 256, 10 + r() * 30, 0, 7); x.fill(); } return c; }
export function roofCanvas(): HTMLCanvasElement {
  const c = cv(256), x = c.getContext("2d")!, r = rng(61); x.fillStyle = "#3b1f17"; x.fillRect(0, 0, 256, 256);
  const th = 32, tw = 32;
  for (let j = 0; j < 8; j++) for (let i = -1; i < 9; i++) {
    const off = (j % 2) * (tw / 2), cr = 140 + r() * 40, cg = 60 + r() * 22, cb = 40 + r() * 16;
    const grad = x.createLinearGradient(0, j * th, 0, j * th + th); grad.addColorStop(0, `rgb(${(cr * 0.62) | 0},${(cg * 0.62) | 0},${(cb * 0.62) | 0})`); grad.addColorStop(0.55, `rgb(${cr | 0},${cg | 0},${cb | 0})`); grad.addColorStop(1, `rgb(${(cr * 0.8) | 0},${(cg * 0.8) | 0},${(cb * 0.8) | 0})`);
    x.fillStyle = grad; x.beginPath(); x.moveTo(i * tw + off + 1, j * th); x.lineTo(i * tw + off + tw - 1, j * th); x.lineTo(i * tw + off + tw - 1, j * th + th - 8); x.quadraticCurveTo(i * tw + off + tw / 2, j * th + th + 4, i * tw + off + 1, j * th + th - 8); x.fill();
  }
  noise(x, 256, 256, r, 2500, 30, 140, 0.18, 1.5); return c;
}
export function woodCanvas(): HTMLCanvasElement { const c = cv(256), x = c.getContext("2d")!, r = rng(71); x.fillStyle = "#a07848"; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 260; i++) { x.strokeStyle = `rgba(${60 + r() * 50 | 0},${38 + r() * 30 | 0},${15 + r() * 20 | 0},${0.2 + r() * 0.3})`; x.lineWidth = 1 + r() * 2; const y = r() * 256; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(80, y + (r() - 0.5) * 8, 170, y + (r() - 0.5) * 8, 256, y); x.stroke(); } return c; }
export function metalCanvas(): HTMLCanvasElement { const c = cv(128), x = c.getContext("2d")!; for (let i = 0; i < 16; i++) { const g = x.createLinearGradient(i * 8, 0, i * 8 + 8, 0); g.addColorStop(0, "#9aa3a8"); g.addColorStop(0.5, "#d6dce0"); g.addColorStop(1, "#7f8a90"); x.fillStyle = g; x.fillRect(i * 8, 0, 8, 128); } noise(x, 128, 128, rng(3), 800, 80, 200, 0.2); return c; }
export function dirtCanvas(): HTMLCanvasElement { const c = cv(256), x = c.getContext("2d")!, r = rng(81); x.fillStyle = "#6e5236"; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 90; i++) { x.globalAlpha = 0.1; x.fillStyle = r() < 0.5 ? "#523a25" : "#8a6a48"; x.beginPath(); x.arc(r() * 256, r() * 256, 4 + r() * 20, 0, 7); x.fill(); } x.globalAlpha = 1; noise(x, 256, 256, r, 7000, 40, 150, 0.4, 2); return c; }
export function cloudCanvas(): HTMLCanvasElement { const c = cv(256), x = c.getContext("2d")!, r = rng(91); for (let i = 0; i < 40; i++) { const px = 40 + r() * 176, py = 90 + r() * 70, rad = 22 + r() * 36, g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill(); } return c; }
export function signCanvas(text: string, bg = "#0f3d6e", fg = "#fff"): HTMLCanvasElement { const c = cv(512, 128), x = c.getContext("2d")!; x.fillStyle = bg; x.fillRect(0, 0, 512, 128); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(6, 6, 500, 116); x.fillStyle = fg; x.font = "bold 64px system-ui,Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 256, 68); return c; }

/** Box with its base at y=0 (origin on the ground). uvScale makes textures keep world scale (tile = metres). */
/** segLen > 0 subdivides long sides every segLen metres (needed so the landscape bend can curve roads, pads and wires). */
export function boxGeo(w: number, h: number, d: number, tile = 0, baseline = true, segLen = 0) {
  const g = segLen > 0 ? new THREE.BoxGeometry(w, h, d, Math.max(1, Math.ceil(w / segLen)), 1, Math.max(1, Math.ceil(d / segLen))) : new THREE.BoxGeometry(w, h, d); if (baseline) g.translate(0, h / 2, 0);
  if (tile > 0) { const uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)); const u = uv.getX(i), v = uv.getY(i); let su = w, sv = h; if (nx > 0.5) { su = d; sv = h; } else if (ny > 0.5) { su = w; sv = d; } else { su = w; sv = h; } uv.setXY(i, u * su / tile, v * sv / tile); } }
  return g;
}
/** Hip roof with proper UVs (tile = metres per texture repeat). Origin at eaves centre, y up. */
export function hipRoofGeo(W: number, D: number, h: number, over = 0.5, tile = 1.6) {
  const w = W / 2 + over, d = D / 2 + over, rr = Math.max(0, (W - D) / 2), pos: number[] = [], uvs: number[] = [];
  const tri = (a: number[], b: number[], c: number[], ua: number[], ub: number[], uc: number[]) => { pos.push(...a, ...b, ...c); uvs.push(...ua, ...ub, ...uc); };
  const slF = Math.hypot(d, h) / tile, slS = Math.hypot(w - rr, h) / tile;
  const A = [-w, 0, d], B = [w, 0, d], Cc = [rr, h, 0], Dd = [-rr, h, 0];   // front
  tri(A, B, Cc, [-w / tile, 0], [w / tile, 0], [rr / tile, slF]); tri(A, Cc, Dd, [-w / tile, 0], [rr / tile, slF], [-rr / tile, slF]);
  const A2 = [w, 0, -d], B2 = [-w, 0, -d];                                            // back
  tri(A2, B2, Dd, [-w / tile, 0], [w / tile, 0], [-rr / tile, slF]); tri(A2, Dd, Cc, [-w / tile, 0], [-rr / tile, slF], [rr / tile, slF]);
  tri([w, 0, d], [w, 0, -d], Cc, [-d / tile, 0], [d / tile, 0], [0, slS]);          // right
  tri([-w, 0, -d], [-w, 0, d], Dd, [-d / tile, 0], [d / tile, 0], [0, slS]);        // left
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals(); return g;
}
export function cyl(r: number, h: number, seg = 10, baseline = true) { const g = new THREE.CylinderGeometry(r, r, h, seg); if (baseline) g.translate(0, h / 2, 0); return g; }

/** Humanoid part geometries, pivots at joints (hip, knee, shoulder, elbow, ankle), real proportions (~1.75 m). */
/** Merge indexed BufferGeometries that have position/normal/uv (small helper; no examples import). */
function mergeGeos(list: any[]) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = []; let off = 0;
  for (const g0 of list) { const g = g0.index ? g0 : g0; const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); else for (let i = 0; i < p.count; i++) idx.push(i + off); off += p.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx); return out;
}
/** Lathe from (radius, y) pairs, closed at the ends by the profile itself. */
const lathe = (pts: number[][], seg = 8) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); g.computeVertexNormals(); return g; };
/** Rounder, anatomically shaped body parts; same pivots as the simple set, so animation is unchanged. */
function personGeosReal() {
  const torso = lathe([[0, 0.83], [0.15, 0.84], [0.158, 0.95], [0.168, 1.08], [0.188, 1.22], [0.2, 1.31], [0.19, 1.37], [0.15, 1.42], [0.06, 1.45], [0, 1.455]], 10); torso.scale(1, 1, 0.62);
  const pelvis = lathe([[0, 0.76], [0.12, 0.77], [0.165, 0.83], [0.17, 0.9], [0.155, 0.96], [0, 0.965]], 10); pelvis.scale(1, 1, 0.66);
  const head = new THREE.SphereGeometry(0.108, 12, 10); { const p = head.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), yn = y / 0.108;
      const chin = 1 - 0.28 * Math.max(0, -yn) ** 1.5, nose = z > 0.07 && Math.abs(x) < 0.025 && yn > -0.35 && yn < 0.15 ? 1.08 : 1; p.setXYZ(i, x * chin * 0.9, y * 1.12, z * chin * (z > 0 ? 1.04 : 0.96) * nose); } head.computeVertexNormals(); head.translate(0, 1.6, 0); }
  const hair = new THREE.SphereGeometry(0.116, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.6); { const p = hair.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); if (z < 0) p.setY(i, y - 0.03 * Math.min(1, -z / 0.1)); } hair.scale(0.92, 1.1, 1.04); hair.computeVertexNormals(); hair.translate(0, 1.615, -0.004); }
  const hat = new THREE.SphereGeometry(0.128, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.5); hat.translate(0, 1.64, 0);
  const thigh = lathe([[0, 0.02], [0.07, 0.0], [0.088, -0.08], [0.082, -0.24], [0.068, -0.4], [0.06, -0.45], [0, -0.46]], 8);
  const shin = lathe([[0, 0.01], [0.06, 0.0], [0.068, -0.1], [0.062, -0.2], [0.048, -0.34], [0.042, -0.42], [0, -0.43]], 8);
  const shoe = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55); shoe.scale(0.055, 0.075, 0.135); shoe.translate(0, -0.07, 0.055);
  { const p = shoe.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.07) p.setY(i, -0.075); shoe.computeVertexNormals(); }
  const upper = lathe([[0, 0.02], [0.05, 0.01], [0.058, -0.06], [0.052, -0.2], [0.045, -0.3], [0, -0.31]], 8);
  const foreArm = lathe([[0, 0.01], [0.045, 0.0], [0.047, -0.08], [0.036, -0.24], [0, -0.25]], 8);
  const hand = new THREE.SphereGeometry(1, 8, 6); hand.scale(0.035, 0.06, 0.022); hand.translate(0, -0.29, 0.005);
  const fore = mergeGeos([foreArm, hand]);
  const neck = lathe([[0, 1.42], [0.045, 1.42], [0.04, 1.5], [0, 1.52]], 8);
  return { torso, pelvis, head, hair, hat, thigh, shin, shoe, upper, fore, neck };
}
export function personGeos() {
  if (carReal) return personGeosReal();
  const torso = new THREE.CylinderGeometry(0.2, 0.17, 0.6, 8); torso.scale(1, 1, 0.58); torso.translate(0, 1.13, 0);
  const pelvis = new THREE.BoxGeometry(0.34, 0.2, 0.2); pelvis.translate(0, 0.86, 0);
  const head = new THREE.SphereGeometry(0.108, 8, 6); head.scale(0.9, 1.12, 1); head.translate(0, 1.6, 0);
  const hair = new THREE.SphereGeometry(0.114, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.55); hair.scale(0.9, 1.1, 1.02); hair.translate(0, 1.62, 0);
  const hat = new THREE.SphereGeometry(0.125, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.5); hat.translate(0, 1.64, 0);
  const thigh = new THREE.CylinderGeometry(0.082, 0.064, 0.44, 6); thigh.translate(0, -0.22, 0);      // pivot at hip
  const shin = new THREE.CylinderGeometry(0.062, 0.046, 0.42, 6); shin.translate(0, -0.21, 0);        // pivot at knee
  const shoe = new THREE.BoxGeometry(0.1, 0.07, 0.25); shoe.translate(0, -0.035, 0.06);             // pivot at ankle
  const upper = new THREE.CylinderGeometry(0.055, 0.047, 0.3, 6); upper.translate(0, -0.15, 0);      // pivot at shoulder
  const fore = new THREE.CylinderGeometry(0.046, 0.036, 0.3, 6); fore.translate(0, -0.15, 0);        // pivot at elbow (incl. hand)
  const neck = new THREE.CylinderGeometry(0.04, 0.045, 0.1, 6); neck.translate(0, 1.47, 0);
  return { torso, pelvis, head, hair, hat, thigh, shin, shoe, upper, fore, neck };
}
export const SWAY: { o: any; p: number; a: number }[] = [];
/** Leaf-cluster sprite: hundreds of small leaves, alpha-cut, shaded dark underneath (photo-like lacy foliage instead of a smooth blob). */
export function clusterCanvas(): HTMLCanvasElement {
  const c = cv(256), x = c.getContext("2d")!, r = rng(321); x.clearRect(0, 0, 256, 256);
  const pal = ["#2c4a1f", "#35592a", "#44692c", "#557a33", "#668a3a", "#3a5a23", "#7a9a45"];
  for (let i = 0; i < 1400; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 112, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d * 0.9, lit = 0.35 + 0.65 * ((128 - py) / 256 + 0.5);
    x.save(); x.translate(px, py); x.rotate(r() * 6.283); x.fillStyle = pal[Math.min(6, Math.floor(r() * 5 * lit + r() * 2.5))]; x.globalAlpha = 0.92;
    x.beginPath(); x.ellipse(0, 0, 4 + r() * 6, 2 + r() * 3, 0, 0, 7); x.fill(); x.restore();
  }
  return c;
}
/** Coconut-palm frond: midrib + paired thin leaflets, drooping tip. */
export function frondCanvas(): HTMLCanvasElement {
  const c = cv(256, 96), x = c.getContext("2d")!, r = rng(654); x.clearRect(0, 0, 256, 96);
  for (let i = 0; i < 58; i++) {
    const t = i / 58, px = 6 + t * 240, py = 48 + Math.sin(t * 2.2) * 9 + t * t * 8, L = (1 - t * 0.75) * 40 + 6;
    for (const s of [-1, 1]) { x.strokeStyle = ["#2f5a22", "#3e6c2a", "#4f7d33", "#6a9040"][Math.floor(r() * 4)]; x.lineWidth = 1.6; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 5, py + s * L * 0.5, px + 12 + r() * 6, py + s * L + t * 10); x.stroke(); }
  }
  x.strokeStyle = "#5a7a2e"; x.lineWidth = 2.5; x.beginPath(); x.moveTo(2, 48); x.quadraticCurveTo(120, 42, 250, 62); x.stroke();
  return c;
}
export function treeObj(s: number, seed: number, M: any) {
  const r = rng(seed), g = new THREE.Group();
  const trunk = new THREE.Mesh(cyl(0.2 * s, 3.6 * s, 8), M.bark); trunk.castShadow = true; g.add(trunk);
  const crown = new THREE.Group(); crown.position.y = 4.2 * s; g.add(crown);
  for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry((1.6 + r() * 0.5) * s, 1), M.leafB); b.position.set((r() - 0.5) * 1.4 * s, (r() - 0.3) * 1.2 * s, (r() - 0.5) * 1.4 * s); b.castShadow = true; crown.add(b); }
  for (let i = 0; i < 16; i++) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(4.2 * s, 3.6 * s), M.leafCard); const a = r() * 6.283, d = (0.6 + r() * 1.5) * s;
    q.position.set(Math.cos(a) * d, (r() - 0.35) * 2.4 * s, Math.sin(a) * d); q.rotation.set((r() - 0.5) * 0.9, r() * 6.283, (r() - 0.5) * 0.6); crown.add(q);
  }
  SWAY.push({ o: crown, p: r() * 6.28, a: 0.012 });
  return g;
}
export function palmObj(s: number, seed: number, M: any) {
  if (carReal) { const p = realPalm(s, seed, M); SWAY.push({ o: p.top, p: (seed % 628) / 100, a: 0.02 }); return p.g; }
  const r = rng(seed), g = new THREE.Group(), lean = (r() - 0.5) * 0.5, ld = r() * 6.28;
  let px = 0, pz = 0;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry((0.2 - i * 0.02) * s, (0.24 - i * 0.02) * s, 1.5 * s, 7), M.bark); seg.position.set(px, (0.75 + i * 1.45) * s, pz); seg.rotation.z = -Math.cos(ld) * lean * 0.5; seg.rotation.x = Math.sin(ld) * lean * 0.5; seg.castShadow = true; g.add(seg);
    px += Math.cos(ld) * lean * 1.45 * s * 0.5; pz += Math.sin(ld) * lean * 1.45 * s * 0.5;
  }
  const top = new THREE.Group(); top.position.set(px, 8.8 * s, pz); g.add(top);
  const n = 12; for (let i = 0; i < n; i++) {
    const fr = new THREE.Group(); fr.rotation.y = (i / n) * 6.28 + r() * 0.3; top.add(fr);
    const len = (4.2 + r() * 1.2) * s, geo = new THREE.PlaneGeometry(len, len * 0.38); geo.translate(len / 2, 0, 0);
    const f = new THREE.Mesh(geo, M.frond); f.rotation.x = -Math.PI / 2 + 0.0; f.rotation.z = 0.0; f.rotation.y = 0; const tilt = new THREE.Group(); tilt.rotation.z = -0.25 - r() * 0.35; tilt.add(f); fr.add(tilt);
  }
  const nut = new THREE.Mesh(new THREE.SphereGeometry(0.45 * s, 6, 5), M.bark); nut.position.y = -0.2 * s; top.add(nut);
  SWAY.push({ o: top, p: r() * 6.28, a: 0.02 });
  return g;
}
export const CAR_LIGHTS = { head: new THREE.MeshStandardMaterial({ color: 0xf4f0e0, emissive: 0xffe9a8, emissiveIntensity: 0.1, roughness: 0.2 }), tail: new THREE.MeshStandardMaterial({ color: 0x8a0f0f, emissive: 0xff1a1a, emissiveIntensity: 0.15, roughness: 0.3 }) };
let carShared: any = null;
function carParts() {
  if (carShared) return carShared;
  const ex = (pts: number[][], w: number) => { const sh = new THREE.Shape(); pts.forEach((p, i) => i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])); const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, steps: 1 }); g.translate(0, 0, -w / 2); g.rotateY(-Math.PI / 2); return g; };
  carShared = {
    lower: ex([[-2.05, 0.3], [-2.08, 0.85], [-1.2, 0.95], [1.1, 0.95], [2.0, 0.78], [2.08, 0.5], [2.0, 0.3]], 1.66),
    cabin: ex([[-1.3, 0.97], [-0.9, 1.5], [0.5, 1.5], [1.15, 0.97]], 1.5),
    glass: new THREE.MeshStandardMaterial({ color: lin(0x25323c), roughness: 0.05, metalness: 0.85 }),
    rim: mat(0xbfc5ca, { metalness: 0.9, roughness: 0.3 }), dark: mat(0x1a1c1e, { roughness: 0.6 }),
    wheel: (() => { const g = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18); g.rotateZ(Math.PI / 2); return g; })(),
    rimG: (() => { const g = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 12); g.rotateZ(Math.PI / 2); return g; })(),
  };
  return carShared;
}
let carReal = true, carN = 0;
/** Realistic loft-built cars (car3d.ts) unless turned off for low-end devices. */
export function setCarReal(v: boolean) { carReal = v; }
/** Sedan, forward = +z. Shares geometry between cars (cheap); paint colour per car. */
export function carObj(color: number, M: any) {
  if (carReal) { const k = [0, 1, 0, 2, 1][carN++ % 5] as BodyKind; return realCar(color, k, CAR_LIGHTS); }
  const P = carParts(), g = new THREE.Group(), paint = mat(color, { roughness: 0.28, metalness: 0.55 });
  const body = new THREE.Mesh(P.lower, paint); body.castShadow = true; g.add(body);
  const cab = new THREE.Mesh(P.cabin, P.glass); cab.castShadow = true; g.add(cab);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.05, 1.28), paint); roof.position.set(0, 1.53, -0.2); g.add(roof);
  const bump = (z: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 0.14), P.dark); b.position.set(0, 0.36, z); g.add(b); };
  bump(2.1); bump(-2.1);
  for (const x of [-0.58, 0.58]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.06), CAR_LIGHTS.head); h.position.set(x, 0.68, 2.1); g.add(h); const t = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.06), CAR_LIGHTS.tail); t.position.set(x, 0.72, -2.1); g.add(t); const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.1), paint); m.position.set(Math.sign(x) * 0.94, 1.02, 0.85); g.add(m); }
  for (const [x, z] of [[-0.88, 1.28], [0.88, 1.28], [-0.88, -1.28], [0.88, -1.28]]) { const w = new THREE.Mesh(P.wheel, M.tyre); w.position.set(x, 0.34, z); w.castShadow = true; g.add(w); const r = new THREE.Mesh(P.rimG, P.rim); r.position.set(x + Math.sign(x) * 0.02, 0.34, z); g.add(r); }
  return g;
}

/** Gable (pitched) roof prism, ridge along X. */
export function gableGeo(W: number, D: number, h: number, over = 0.6) {
  const w = W + over * 2, d = D + over * 2, s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.25);
  return g;
}

// ---- building detail textures (alpha-tested, so a whole grille/fence is one quad: cheap on phones)
/** Malaysian decorative window grille: square frame, vertical bars and a diamond/curl band. Transparent background. */
export function grilleCanvas(): HTMLCanvasElement {
  const c = cv(256), x = c.getContext("2d")!; x.clearRect(0, 0, 256, 256); x.strokeStyle = "#fff"; x.lineCap = "round";
  x.lineWidth = 10; x.strokeRect(5, 5, 246, 246);
  x.lineWidth = 6; for (let i = 1; i < 6; i++) { const px = i * 256 / 6; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, 256); x.stroke(); }
  x.beginPath(); x.moveTo(0, 96); x.lineTo(256, 96); x.moveTo(0, 160); x.lineTo(256, 160); x.stroke();
  x.lineWidth = 4; for (let i = 0; i < 6; i++) { const cx = (i + 0.5) * 256 / 6; x.beginPath(); x.moveTo(cx, 100); x.lineTo(cx + 19, 128); x.lineTo(cx, 156); x.lineTo(cx - 19, 128); x.closePath(); x.stroke();
    x.beginPath(); x.arc(cx, 52, 12, 0.3, Math.PI * 1.7); x.stroke(); x.beginPath(); x.arc(cx, 204, 12, Math.PI * 1.3, Math.PI * 0.7 + Math.PI * 2); x.stroke(); }
  return c;
}
/** Steel railing (pagar besi) with top/bottom rails and spear tips. Repeats horizontally every 2 m. */
export function railCanvas(): HTMLCanvasElement {
  const c = cv(256, 128), x = c.getContext("2d")!; x.clearRect(0, 0, 256, 128); x.fillStyle = "#fff";
  x.fillRect(0, 22, 256, 7); x.fillRect(0, 112, 256, 8); x.fillRect(0, 62, 256, 4);
  for (let i = 0; i < 16; i++) { const px = i * 16 + 6; x.fillRect(px, 14, 4, 106); x.beginPath(); x.moveTo(px - 3, 15); x.lineTo(px + 2, 3); x.lineTo(px + 7, 15); x.fill(); }
  for (let i = 0; i < 8; i++) { x.strokeStyle = "#fff"; x.lineWidth = 3; x.beginPath(); x.arc(i * 32 + 16, 64, 10, Math.PI, 0); x.stroke(); }
  return c;
}
/** Roller shutter (pintu gulung): horizontal ribs, faint grime toward the bottom. */
export function shutterCanvas(): HTMLCanvasElement {
  const c = cv(128), x = c.getContext("2d")!, r = rng(5); x.fillStyle = "#b9bec2"; x.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) { const g = x.createLinearGradient(0, y, 0, y + 8); g.addColorStop(0, "#d6dadd"); g.addColorStop(0.6, "#a8aeb3"); g.addColorStop(1, "#7c8287"); x.fillStyle = g; x.fillRect(0, y, 128, 8); }
  noise(x, 128, 128, r, 900, 60, 160, 0.15); return c;
}
/** Lit shop signboard (lightbox): gradient face, logo roundel, name and a small second line. */
export function shopSignCanvas(name: string, sub: string, bg: string, accent: string, aspect = 5.3): HTMLCanvasElement {
  const W = Math.min(2048, Math.round(192 * aspect)), c = cv(W, 192), x = c.getContext("2d")!; const g = x.createLinearGradient(0, 0, 0, 192); g.addColorStop(0, bg); g.addColorStop(1, "#0a0f18"); x.fillStyle = g; x.fillRect(0, 0, W, 192);
  x.fillStyle = "rgba(255,255,255,.08)"; x.fillRect(0, 0, W, 70);
  x.strokeStyle = "#e9edf1"; x.lineWidth = 10; x.strokeRect(5, 5, W - 10, 182);
  x.fillStyle = accent; x.beginPath(); x.arc(110, 96, 62, 0, 7); x.fill(); x.fillStyle = "#fff"; x.font = "bold 70px system-ui,Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(name[0], 110, 100);
  x.textAlign = "left"; x.fillStyle = "#fff"; x.font = "bold 84px system-ui,Arial"; x.fillText(name, 200, 76, W - 240);
  x.fillStyle = accent; x.fillRect(200, 124, W - 240, 4); x.fillStyle = "#e6ebf0"; x.font = "36px system-ui,Arial"; x.fillText(sub, 200, 158, W - 240);
  return c;
}

// ---- road surface details (all drawn with InstancedMesh: a handful of draw calls for the whole town)
/** Zebra crossing: white bars across the canvas width, with paint wear. Transparent background. */
export function zebraCanvas(): HTMLCanvasElement {
  const c = cv(256, 128), x = c.getContext("2d")!, r = rng(13); x.clearRect(0, 0, 256, 128);
  for (let i = 0; i < 7; i++) { x.fillStyle = "rgba(240,240,232,.95)"; x.fillRect(i * 256 / 7 + 6, 0, 256 / 7 - 12, 128); }
  x.globalCompositeOperation = "destination-out"; for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.35})`; x.fillRect(r() * 256, r() * 128, 1 + r() * 2, 1 + r() * 2); }
  x.globalCompositeOperation = "source-over"; return c;
}
/** Painted kerb: alternating black/white 1 m blocks (canvas = 2 m). */
export function kerbCanvas(): HTMLCanvasElement {
  const c = cv(128, 32), x = c.getContext("2d")!, r = rng(17); x.fillStyle = "#1d1e20"; x.fillRect(0, 0, 64, 32); x.fillStyle = "#e9e7df"; x.fillRect(64, 0, 64, 32);
  noise(x, 128, 32, r, 500, 40, 200, 0.25); return c;
}
/** Round cast-iron manhole cover (Malaysian IWK/TNB style ring pattern, no logo). */
export function manholeCanvas(): HTMLCanvasElement {
  const c = cv(128), x = c.getContext("2d")!, r = rng(19); x.clearRect(0, 0, 128, 128);
  x.fillStyle = "#3a3a38"; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.strokeStyle = "#565552"; x.lineWidth = 3;
  for (const rad of [56, 44, 30, 16]) { x.beginPath(); x.arc(64, 64, rad, 0, 7); x.stroke(); }
  for (let a = 0; a < 12; a++) { x.beginPath(); x.moveTo(64 + Math.cos(a / 12 * 6.283) * 16, 64 + Math.sin(a / 12 * 6.283) * 16); x.lineTo(64 + Math.cos(a / 12 * 6.283) * 56, 64 + Math.sin(a / 12 * 6.283) * 56); x.stroke(); }
  noise(x, 128, 128, r, 600, 20, 120, 0.3); x.globalCompositeOperation = "destination-in"; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.globalCompositeOperation = "source-over"; return c;
}
/** Roadside drain grate (longkang): steel frame with slots. */
export function grateCanvas(): HTMLCanvasElement {
  const c = cv(64, 128), x = c.getContext("2d")!; x.fillStyle = "#4a4b4c"; x.fillRect(0, 0, 64, 128); x.fillStyle = "#0b0c0d"; for (let i = 0; i < 11; i++) x.fillRect(8, 8 + i * 10.5, 48, 5); return c;
}
