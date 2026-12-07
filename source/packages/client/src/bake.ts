/* eslint-disable @typescript-eslint/no-explicit-any */
// Static-geometry baking: merges many small meshes that share a material into a few large meshes (spatially chunked so
// frustum culling still works). Cuts draw calls by 10–30× with identical visuals. Pure rendering, no simulation state.
declare const THREE: any;

/** Merge all static descendant meshes of `root` (children from index `from`) into per-material, per-area chunks stored in root-local space.
 *  Objects with userData.keep (and everything under them), invisible objects, instanced meshes, lines, points, sprites and lights are left untouched. */
export type Warp = (x: number, z: number) => [number, number, number];
export function bakeInto(root: any, from = 0, cell = 200, warp?: Warp) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), buckets = new Map<string, any[]>(), victims: any[] = [];
  const rel = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3();
  const bb = new THREE.Box3(), tp = new THREE.Vector3(); let top: any = null;
  // with a warp: long or loose ground-flat meshes bend per vertex; everything else moves rigidly with its top-level group (houses stay square)
  const anchorOf = (o: any) => { if (!warp) return null; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    const ex = bb.max.x - bb.min.x, ey = bb.max.y - bb.min.y, ez = bb.max.z - bb.min.z; if (Math.max(ex, ez) > 25 || (top === o && ey < 0.05)) return null;
    top.getWorldPosition(tp); return [tp.x, tp.z]; };
  const visit = (o: any) => {
    if (o.userData && o.userData.keep) return; if (!o.visible) return;
    if (o.isInstancedMesh || o.isPoints || o.isLine || o.isSprite || o.isLight || o.isCamera) return;
    if (o.isMesh && o.geometry && o.material && !Array.isArray(o.material) && o.geometry.attributes.position) {
      const wp = v.setFromMatrixPosition(o.matrixWorld), key = `${o.material.uuid}|${o.renderOrder}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${Math.floor((wp.x + 1e5) / cell)},${Math.floor((wp.z + 1e5) / cell)}`;
      let b = buckets.get(key); if (!b) buckets.set(key, b = []); b.push(o); victims.push(o); o.userData._anc = anchorOf(o);
    }
    for (const c of o.children.slice()) visit(c);
  };
  for (const c of root.children.slice(from)) { top = c; visit(c); }
  let made = 0;
  buckets.forEach(list => {
    const mat0 = list[0].material, ro = list[0].renderOrder, cs = list[0].castShadow, rs = list[0].receiveShadow;
    let batch: any[] = [], vc = 0;
    const flush = () => {
      if (!batch.length) return; let tv = 0, ti = 0;
      for (const m of batch) { const g = m.geometry; tv += g.attributes.position.count; ti += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(tv * 3), nor = new Float32Array(tv * 3), uv = new Float32Array(tv * 2), idx = new Uint32Array(ti); let vo = 0, io = 0;
      for (const m of batch) {
        const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; rel.multiplyMatrices(inv, m.matrixWorld); nm.getNormalMatrix(rel); const flip = rel.determinant() < 0;
        const anc = m.userData._anc, ao = anc && warp ? warp(anc[0], anc[1]) : null;
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(rel);
          if (warp) { if (ao) { v.x += ao[0] - anc[0]; v.y += ao[1]; v.z += ao[2] - anc[1]; } else { const w = warp(v.x, v.z); v.set(w[0], v.y + w[1], w[2]); } }
          pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
          if (N) { n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[(vo + i) * 3] = n.x; nor[(vo + i) * 3 + 1] = n.y; nor[(vo + i) * 3 + 2] = n.z; } else nor[(vo + i) * 3 + 1] = 1;
          if (U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); } }
        const cnt = g.index ? g.index.count : P.count;
        for (let i = 0; i < cnt; i += 3) { const a = g.index ? g.index.getX(i) : i, b = g.index ? g.index.getX(i + 1) : i + 1, c = g.index ? g.index.getX(i + 2) : i + 2; idx[io++] = vo + a; idx[io++] = vo + (flip ? c : b); idx[io++] = vo + (flip ? b : c); }
        vo += P.count;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat0); mesh.renderOrder = ro; mesh.castShadow = cs; mesh.receiveShadow = rs; mesh.matrixAutoUpdate = false; if (warp) mesh.userData.warped = true; root.add(mesh); made++; batch = []; vc = 0;
    };
    for (const m of list) { const c = m.geometry.attributes.position.count; if (vc + c > 60000) flush(); batch.push(m); vc += c; } flush();
  });
  for (const m of victims) { if (m.parent) m.parent.remove(m); }
  return { merged: victims.length, chunks: made };
}
