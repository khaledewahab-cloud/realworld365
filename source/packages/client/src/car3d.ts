// Kereta prosedur realistik: badan licin dibina daripada keratan rentas (loft) superelips,
// lengkung roda, kabin kaca dengan "tumblehome", bumbung bercat, roda dengan tayar bulat dan rim,
// lampu, gril dan plat nombor. Tiga jenis badan biasa di Malaysia: hatchback, sedan, MPV.
// Paparan sahaja: tidak menyentuh simulasi. Geometri dikongsi antara kereta (murah).
declare const THREE: any;

export type BodyKind = 0 | 1 | 2;   // 0 hatchback, 1 sedan, 2 MPV
interface Spec { L: number; W: number; belt: number; roof: number; nose: number; tail: number; wsBase: number; wsLen: number; rwBase: number; rwLen: number; wb: number; hatch: boolean }
const SPECS: Spec[] = [
  { L: 3.9, W: 1.68, belt: 0.98, roof: 1.5, nose: 0.62, tail: 0.86, wsBase: 0.95, wsLen: 0.75, rwBase: -1.72, rwLen: 0.28, wb: 2.5, hatch: true },
  { L: 4.4, W: 1.72, belt: 0.95, roof: 1.45, nose: 0.6, tail: 0.84, wsBase: 0.9, wsLen: 0.85, rwBase: -1.25, rwLen: 0.62, wb: 2.6, hatch: false },
  { L: 4.5, W: 1.74, belt: 1.02, roof: 1.68, nose: 0.66, tail: 0.92, wsBase: 1.2, wsLen: 0.95, rwBase: -2.1, rwLen: 0.18, wb: 2.75, hatch: true },
];
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const se = (c: number, n: number) => Math.sign(c) * Math.pow(Math.abs(c), 2 / n);

/** Loft: rings[i] = array of [x,y] at z[i]; closes ends with a fan. */
function loft(zs: number[], ring: (z: number, j: number, n: number) => number[], n: number, split?: (z: number, j: number) => boolean) {
  const pos: number[] = [], idx: number[] = [], idx2: number[] = [];
  zs.forEach(z => { for (let j = 0; j < n; j++) { const [x, y] = ring(z, j, n); pos.push(x, y, z); } });
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; (split && split((zs[i] + zs[i + 1]) / 2, j) ? idx2 : idx).push(a, c, b, b, c, d); }
  for (const [i, flip] of [[0, true], [zs.length - 1, false]] as [number, boolean][]) {
    // separate cap vertices so the end caps get their own flat normals (no smearing into the sides)
    let cx = 0, cy = 0; const base = pos.length / 3; for (let j = 0; j < n; j++) { const x = pos[(i * n + j) * 3], y = pos[(i * n + j) * 3 + 1]; cx += x; cy += y; pos.push(x, y, zs[i]); }
    const ci = pos.length / 3; pos.push(cx / n, cy / n, zs[i]);
    for (let j = 0; j < n; j++) { const a = base + j, b = base + (j + 1) % n; if (flip) idx.push(ci, a, b); else idx.push(ci, b, a); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex([...idx, ...idx2]); g.computeVertexNormals();
  if (!split) return g;
  // two meshes sharing one vertex buffer: [rest, split part]
  const a = g.clone(); a.setIndex(idx); const b = g.clone(); b.setIndex(idx2); a.userData.other = b; return a;
}

interface Parts { body: any; glass: any; roof: any; L: number; W: number; wb: number; s: Spec }
const partsCache: Parts[] = [];
function parts(k: BodyKind): Parts {
  if (partsCache[k]) return partsCache[k];
  const s = SPECS[k], L = s.L, hl = L / 2, wr = 0.32, ar = 0.43, wz = [s.wb / 2 - 0.05, -s.wb / 2 - 0.05];
  // Lower body ---------------------------------------------------------------
  const zs: number[] = []; for (let i = 0; i <= 26; i++) { const u = i / 26; zs.push(-hl + L * (0.5 - 0.5 * Math.cos(Math.PI * u))); }   // denser at the ends
  const hw = (z: number) => { const e = Math.abs(z) / hl; return s.W / 2 * (1 - 0.1 * Math.pow(e, 6)) * Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, e - 0.9) / 0.1, 2))); };
  const bottom = (z: number) => { let y = 0.3 + 0.12 * smooth(hl - 0.5, hl, Math.abs(z)); for (const c of wz) { const d = Math.abs(z - c); if (d < ar) y = Math.max(y, wr + Math.sqrt(ar * ar - d * d) * 0.92); } return y; };
  const top = (z: number) => {
    if (z > s.wsBase) { const u = (z - s.wsBase) / (hl - s.wsBase); return s.belt - (s.belt - s.nose) * Math.pow(u, 1.7); }          // bonnet slopes to the nose
    if (z < s.rwBase - (s.hatch ? 0 : 0.05)) { const u = (s.rwBase - z) / (s.rwBase + hl); return s.hatch ? s.belt - (s.belt - s.tail) * Math.pow(u, 3) : s.belt + 0.02 - (s.belt - s.tail) * Math.pow(u, 2.2); }
    return s.belt;
  };
  const body = loft(zs, (z, j, n) => { const a = (j / n) * Math.PI * 2, b = bottom(z), t = Math.max(b + 0.05, top(z)), my = (b + t) / 2, hh = (t - b) / 2, w = hw(z);
    return [w * se(Math.cos(a), 5), my + hh * se(Math.sin(a), 4)]; }, 20);
  // Greenhouse (glass) and painted roof skin --------------------------------
  const zf = s.wsBase, zr = s.rwBase, gz: number[] = []; for (let i = 0; i <= 14; i++) gz.push(zr + (zf - zr) * i / 14);
  const gtop = (z: number) => { const f = smooth(zf, zf - s.wsLen, z), r = smooth(zr, zr + s.rwLen, z); return s.belt + (s.roof - s.belt) * Math.min(f, r); };
  const ghw = (z: number) => hw(z) - 0.04;
  const gring = (lift: number, shrink: number) => (z: number, j: number, n: number) => {
    const a = (j / n) * Math.PI * 2, b = s.belt - 0.04, t = Math.max(b + 0.02, gtop(z) + lift), u = 0.5 + 0.5 * se(Math.sin(a), 6), w = ghw(z) - shrink - 0.2 * u * smooth(b, s.roof, t);
    return [w * se(Math.cos(a), 6), b + (t - b) * u];
  };
  const glass = loft(gz, gring(0, 0), 20);
  // painted roof panel: rounded plate over the flat part of the greenhouse
  const r1 = zf - s.wsLen * 0.96, r0 = zr + s.rwLen * 0.96, rl = r1 - r0, rw = (ghw((r0 + r1) / 2) - 0.2) * 2 + 0.02, rr = 0.12, sh = new THREE.Shape();
  sh.moveTo(-rw / 2 + rr, -rl / 2); sh.lineTo(rw / 2 - rr, -rl / 2); sh.quadraticCurveTo(rw / 2, -rl / 2, rw / 2, -rl / 2 + rr); sh.lineTo(rw / 2, rl / 2 - rr); sh.quadraticCurveTo(rw / 2, rl / 2, rw / 2 - rr, rl / 2);
  sh.lineTo(-rw / 2 + rr, rl / 2); sh.quadraticCurveTo(-rw / 2, rl / 2, -rw / 2, rl / 2 - rr); sh.lineTo(-rw / 2, -rl / 2 + rr); sh.quadraticCurveTo(-rw / 2, -rl / 2, -rw / 2 + rr, -rl / 2);
  const roof = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 4 });
  roof.rotateX(-Math.PI / 2); roof.translate(0, s.roof - 0.025, (r0 + r1) / 2);
  return partsCache[k] = { body, glass, roof, L, W: s.W, wb: s.wb, s };
}

let shared: any = null;
function sharedParts() {
  if (shared) return shared;
  const tyreProfile = [[0.2, -0.1], [0.27, -0.105], [0.31, -0.09], [0.325, -0.05], [0.325, 0.05], [0.31, 0.09], [0.27, 0.105], [0.2, 0.1]].map(p => new THREE.Vector2(p[0], p[1]));
  const tyre = new THREE.LatheGeometry(tyreProfile, 14); tyre.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.205, 0.205, 0.06, 16); rim.rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8); hub.rotateZ(Math.PI / 2);
  const spoke = new THREE.BoxGeometry(0.03, 0.36, 0.05);
  shared = {
    tyre, rim, hub, spoke,
    tyreM: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.95 }),
    rimM: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.95, roughness: 0.28 }),
    darkRimM: new THREE.MeshStandardMaterial({ color: 0x2a2c2e, metalness: 0.6, roughness: 0.5 }),
    glassM: new THREE.MeshPhysicalMaterial({ color: 0x05080a, metalness: 0, roughness: 0.08, clearcoat: 0.6, clearcoatRoughness: 0.05, envMapIntensity: 0.3 }),
    trimM: new THREE.MeshStandardMaterial({ color: 0x111213, roughness: 0.55 }),
    plateM: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }),
    plateTxt: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 }),
  };
  return shared;
}
const paintCache = new Map<number, any>();
const paint = (c: number) => { let m = paintCache.get(c); if (!m) { m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), metalness: 0.35, roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.1, envMapIntensity: 0.5 }); paintCache.set(c, m); } return m; };

/** Realistic procedural car, forward = +z, ground at y = 0. */
export function realCar(color: number, kind: BodyKind, lights: { head: any; tail: any }) {
  const p = parts(kind), S = sharedParts(), g = new THREE.Group(), pm = paint(color), s = p.s, hl = p.L / 2;
  const add = (geo: any, m: any, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
  add(p.body, pm); add(p.glass, S.glassM); add(p.roof, pm, 0, 0, 0, false);
  // wheels: tyre + 5-spoke rim
  for (const z of [s.wb / 2 - 0.05, -s.wb / 2 - 0.05]) for (const sx of [-1, 1]) {
    const x = sx * (p.W / 2 - 0.13), wg = new THREE.Group(); wg.position.set(x, 0.325, z); g.add(wg);
    const t = new THREE.Mesh(S.tyre, S.tyreM); t.castShadow = true; wg.add(t);
    const r = new THREE.Mesh(S.rim, S.darkRimM); r.position.x = sx * 0.06; wg.add(r);
    for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(S.spoke, S.rimM); sp.position.x = sx * 0.095; sp.rotation.x = k * Math.PI * 2 / 5; wg.add(sp); }
    const h = new THREE.Mesh(S.hub, S.rimM); h.position.x = sx * 0.1; wg.add(h);
  }
  // lights, grille, plates, mirrors, bumper trim
  const fz = hl - 0.02, ny = s.nose + 0.04;
  for (const sx of [-1, 1]) {
    const hd = add(new THREE.BoxGeometry(0.32, 0.08, 0.16), lights.head, sx * (p.W / 2 - 0.32), ny - 0.02, fz - 0.2, false); hd.rotation.x = -0.35; hd.rotation.y = sx * 0.25;
    const tl = add(new THREE.BoxGeometry(0.34, 0.12, 0.08), lights.tail, sx * (p.W / 2 - 0.26), s.tail - 0.06, -hl + 0.06, false); tl.rotation.y = -sx * 0.2;
    const mi = add(new THREE.BoxGeometry(0.16, 0.1, 0.07), pm, sx * (p.W / 2 + 0.06), s.belt + 0.06, s.wsBase - 0.12, false); mi.rotation.y = sx * 0.15;
  }
  add(new THREE.BoxGeometry(0.7, 0.12, 0.04), S.trimM, 0, ny - 0.12, fz + 0.005, false);                                // grille
  add(new THREE.BoxGeometry(0.48, 0.12, 0.02), S.plateM, 0, 0.46, fz + 0.03, false); add(new THREE.BoxGeometry(0.48, 0.12, 0.02), S.plateM, 0, s.tail - 0.24, -hl - 0.01, false);
  add(new THREE.BoxGeometry(p.W * 0.86, 0.07, 0.06), S.trimM, 0, 0.36, -hl + 0.03, false);                         // rear bumper trim
  return g;
}
