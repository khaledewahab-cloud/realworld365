// Realistic street props (CC0 glTF from Poly Haven, see models/manifest.json).
// Pure decoration: positions are derived from the static town layout with a
// private RNG, so the simulation and the existing procedural scenery are
// untouched. Each model is drawn as InstancedMeshes (one per sub-mesh), so a
// hundred props cost only a few draw calls. Missing/failed models are skipped.
import { loadManifest, loadModel } from "./models";
declare const THREE: any;

export interface PropSpot { id: string; x: number; y: number; z: number; ry: number; s?: number }

export async function placeProps(scene: any, spots: PropSpot[]): Promise<number> {
  const list = await loadManifest(); const byId = new Map(list.map(e => [e.id, e]));
  const groups = new Map<string, PropSpot[]>(); for (const s of spots) if (byId.has(s.id)) (groups.get(s.id) ?? groups.set(s.id, []).get(s.id)!).push(s);
  let placed = 0;
  const tpls = await Promise.all([...groups.keys()].map(id => loadModel(byId.get(id)!)));
  [...groups].forEach(([id, arr], gi) => {
    const tpl = tpls[gi]; if (!tpl) return;
    tpl.updateMatrixWorld(true);
    const parts: { geo: any; mat: any; rel: any; shadow: boolean }[] = [];
    tpl.traverse((o: any) => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, rel: o.matrixWorld.clone(), shadow: true }); });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const p of parts) {
      const im = new THREE.InstancedMesh(p.geo, p.mat, arr.length); im.castShadow = true; im.receiveShadow = true; im.name = `prop:${id}`;
      arr.forEach((s, i) => { q.setFromAxisAngle(up, s.ry); pos.set(s.x, s.y, s.z); sc.setScalar(s.s ?? 1); m.compose(pos, q, sc).multiply(p.rel); im.setMatrixAt(i, m); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere?.(); scene.add(im);
    }
    placed += arr.length;
  });
  return placed;
}
