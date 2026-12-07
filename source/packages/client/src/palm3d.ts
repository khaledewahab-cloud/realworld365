// Pokok kelapa prosedur yang lebih realistik: batang melengkung dan tirus (dengan gelang),
// pelepah melengkung ke bawah (bukan satah rata), pelepah kering coklat tergantung, dan
// tandan kelapa. Paparan sahaja; deterministik mengikut benih.
declare const THREE: any;

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Tapered tube along a curve (radius r0 at base to r1 at top). */
function taperTube(curve: any, seg: number, radial: number, r0: number, r1: number) {
  const fr = curve.computeFrenetFrames(seg, false), pos: number[] = [], uv: number[] = [], idx: number[] = [], P = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = curve.getPointAt(t), N = fr.normals[i], B = fr.binormals[i], r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) { const a = (j / radial) * Math.PI * 2, ring = 1 + 0.06 * Math.max(0, Math.sin(t * 90));   // growth rings
      P.copy(c).addScaledVector(N, Math.cos(a) * r * ring).addScaledVector(B, Math.sin(a) * r * ring); pos.push(P.x, P.y, P.z); uv.push(j / radial, t * 6); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** Arching frond: a strip bent down along its length and folded into a shallow V across. */
const frondCache = new Map<string, any>();
function frondGeo(len: number, droop: number) {
  const key = len.toFixed(1) + "|" + droop.toFixed(2); let g = frondCache.get(key); if (g) return g;
  g = new THREE.PlaneGeometry(len, len * 0.36, 10, 2); g.translate(len / 2, 0, 0); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), u = x / len; p.setY(i, u * len * 0.35 - droop * len * u * u + Math.abs(z) * 0.45); p.setZ(i, z * (1 - 0.55 * u * u)); }
  g.computeVertexNormals(); frondCache.set(key, g); return g;
}

export interface PalmMats { bark: any; frond: any; dead: any; nut: any }
let mats: PalmMats | null = null;
export function palmMats(M: any): PalmMats {
  if (mats) return mats;
  const dead = M.frond.clone(); dead.color = new THREE.Color(0x8a6a3a).convertSRGBToLinear();
  return mats = { bark: new THREE.MeshStandardMaterial({ color: new THREE.Color(0x77695a).convertSRGBToLinear(), roughness: 1, map: M.bark.map ?? null }), frond: M.frond, dead, nut: new THREE.MeshStandardMaterial({ color: new THREE.Color(0x6b6a2a).convertSRGBToLinear(), roughness: 0.7 }) };
}

/** Coconut palm, base at y = 0. s ~ 1.2-1.7 (height ~ 9-13 m). Returns { g, top } so the caller can sway the crown. */
export function realPalm(s: number, seed: number, M: any) {
  const r = rng(seed), PM = palmMats(M), g = new THREE.Group(), H = (8.2 + r() * 1.6) * s, ld = r() * 6.28, lean = 0.6 + r() * 1.4;
  const dir = new THREE.Vector3(Math.cos(ld), 0, Math.sin(ld));
  const pts = [0, 0.3, 0.6, 1].map(t => new THREE.Vector3(0, t * H, 0).addScaledVector(dir, lean * s * (t * t * 0.9 + Math.sin(t * Math.PI) * 0.25)));
  const curve = new THREE.CatmullRomCurve3(pts);
  const trunk = new THREE.Mesh(taperTube(curve, 18, 8, 0.24 * s, 0.15 * s), PM.bark); trunk.castShadow = true; g.add(trunk);
  const top = new THREE.Group(); top.position.copy(curve.getPointAt(1)); g.add(top);
  const n = 13 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const elev = r(), len = (3.6 + r() * 1.4) * s, droop = 0.5 + elev * 0.5;
    const f = new THREE.Mesh(frondGeo(len, droop), PM.frond); f.castShadow = true;
    const holder = new THREE.Group(); holder.rotation.y = (i / n) * Math.PI * 2 + r() * 0.4; holder.add(f); f.rotation.z = 0.5 - elev * 0.9; top.add(holder);
  }
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(frondGeo(3.2 * s, 0.2), PM.dead); const h = new THREE.Group(); h.rotation.y = r() * 6.28; f.rotation.z = -1.25 - r() * 0.2; f.position.y = -0.35 * s; h.add(f); top.add(h); }
  const nutG = new THREE.SphereGeometry(0.17 * s, 7, 5);
  for (let i = 0; i < 6; i++) { const a = r() * 6.28, nn = new THREE.Mesh(nutG, PM.nut); nn.position.set(Math.cos(a) * 0.28 * s, -0.35 * s - r() * 0.25 * s, Math.sin(a) * 0.28 * s); top.add(nn); }
  return { g, top };
}
