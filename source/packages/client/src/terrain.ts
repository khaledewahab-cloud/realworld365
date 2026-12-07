/* eslint-disable @typescript-eslint/no-explicit-any */
// Display-only landscape: a smooth "bend" of the flat grid world plus a height field (gentle town slopes, forest hills,
// river valley, an east coast). The simulation still lives on its straight grid (history and hash unchanged); only what
// is drawn is moved. Static meshes are bent once (per vertex for long things like roads, rigidly for houses), moving
// things (cars, people, sites) are bent every frame.
declare const THREE: any;

export const RIVER_W = 24;
export const riverZ = (x: number) => 312 + 34 * Math.sin(x / 95) + 14 * Math.sin(x / 37 + 1.3);
export const POND: [number, number, number] = [-252, 98, 15];
/** East coastline (logical x of the water's edge for a given z). */
export const shoreX = (z: number) => 445 + 48 * Math.sin(z / 140 + 0.7) + 18 * Math.sin(z / 47);
export const SEA_Y = -1.2;

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Horizontal bend: straight grid roads become long gentle curves (max slope ~0.35 so nothing folds over). */
export function bend(x: number, z: number): [number, number] {
  return [10 * Math.sin(z / 45 + 0.3) + 3 * Math.sin((x + z) / 20 + 1), 10 * Math.sin(x / 45 + 1.7) + 3 * Math.sin((x - z) / 20 + 2)];
}
/** Ground height at a logical point: town stays gently rolling (houses sit level on their plinths), hills rise outside it. */
export function height(x: number, z: number): number {
  const town = 2.5 + 2.0 * Math.sin(x / 63 + 0.5) * Math.sin(z / 71 + 1.1) + 1.0 * Math.sin((x + z) / 37);
  const r = Math.hypot(x, z), t = ss(230, 390, r);
  let hills = 30 * (0.55 + 0.45 * Math.sin(x / 160 + 1) * Math.sin(z / 140 + 2)) + 12 * Math.sin(x / 61) * Math.sin(z / 83 + 0.4) + 28 * ss(520, 1000, r);
  hills *= ss(RIVER_W / 2 + 6, RIVER_W / 2 + 80, Math.abs(z - riverZ(x))) * ss(POND[2] + 8, POND[2] + 60, Math.hypot(x - POND[0], z - POND[1]));
  const land = town + t * Math.max(0, hills);
  const c = ss(shoreX(z) - 70, shoreX(z) + 10, x);            // beach slopes into the sea
  return land * (1 - c) + (SEA_Y - 3.5) * c;
}
/** Logical (simulation-space) point -> drawn point. */
export function W(x: number, z: number): [number, number, number] { const [dx, dz] = bend(x, z); return [x + dx, height(x, z), z + dz]; }
/** Drawn point -> logical point (fixed-point; the bend is a contraction so a few steps are exact to centimetres). */
export function unW(x: number, z: number): [number, number] { let lx = x, lz = z; for (let i = 0; i < 6; i++) { const [dx, dz] = bend(lx, lz); lx = x - dx; lz = z - dz; } return [lx, lz]; }
export const onLand = (x: number, z: number, m = 0) => x < shoreX(z) - 75 - m;

const v = new THREE.Vector3(), inv = new THREE.Matrix4(), mtx = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
/** Bend every vertex of a mesh (long or ground-hugging things: terrain, roads, ribbons). Geometry is cloned if shared. */
export function warpMeshVertices(o: any, normals = true) {
  o.updateMatrixWorld(true); if (o.geometry.userData.warpShared) o.geometry = o.geometry.clone(); o.geometry.userData.warpShared = true;
  const p = o.geometry.attributes.position; inv.copy(o.matrixWorld).invert();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); const [x, y, z] = W(v.x, v.z); v.set(x, v.y + y, z).applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z); }
  p.needsUpdate = true; if (normals) o.geometry.computeVertexNormals(); o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox?.(); o.userData.warped = true;
}
/** Move each instance of a static InstancedMesh to its bent spot (instances stay rigid and upright). */
export function warpInstances(im: any) {
  im.updateMatrixWorld(true); const pw = im.parent ? im.parent.matrixWorld : new THREE.Matrix4(), pinv = new THREE.Matrix4().copy(pw).invert();
  for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, mtx); mtx.premultiply(pw); mtx.decompose(pos, quat, scl); if (scl.x === 0 && scl.y === 0) continue;
    const [x, y, z] = W(pos.x, pos.z); pos.set(x, pos.y + y, z); mtx.compose(pos, quat, scl).premultiply(pinv); im.setMatrixAt(i, mtx); }
  im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.userData.warped = true;
}
