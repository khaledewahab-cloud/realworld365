// Realistic 3D models (glTF/.glb) supplied by the owner, served from /models/.
// models/manifest.json lists what is available; anything missing or failing
// silently falls back to the built-in procedural models. Rendering only: the
// simulation and its determinism hash are never touched.
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { isLowEnd } from "./realism";
declare const THREE: any;

export type ModelKind = "house" | "shop" | "car" | "bus" | "truck" | "tree" | "palm" | "bush" | "person" | "prop";
export interface ModelEntry { id: string; kind: ModelKind; file: string; fileLite?: string; scale?: number; rotY?: number; y?: number; credit?: string; license?: string; url?: string }

let manifest: ModelEntry[] | null = null;
const cache = new Map<string, Promise<any | null>>();
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);

export async function loadManifest(): Promise<ModelEntry[]> {
  if (manifest) return manifest;
  try {
    const r = await fetch("/models/manifest.json", { cache: "no-cache" });
    const j = r.ok ? await r.json() : null;
    const ok = (f: any) => typeof f === "string" && /^[a-z0-9_-]+\.glb$/.test(f);
    manifest = Array.isArray(j?.models) ? j.models.filter((m: any) => m && typeof m.id === "string" && ok(m.file) && (m.fileLite === undefined || ok(m.fileLite))) : [];
  } catch { manifest = []; }
  return manifest!;
}

export const modelsOf = (kind: ModelKind) => (manifest ?? []).filter(m => m.kind === kind);

/** Load a model once; returns a template Object3D (clone it before adding to the scene), or null. */
export function loadModel(e: ModelEntry): Promise<any | null> {
  let p = cache.get(e.id);
  if (!p) {
    // phones / low-end GPUs get the lighter file (smaller textures) when the manifest offers one
    const file = isLowEnd && e.fileLite ? e.fileLite : e.file;
    p = new Promise(res => loader.load(`/models/${file}`, (g: any) => {
      const root = g.scene; root.scale.setScalar(e.scale ?? 1); root.rotation.y = e.rotY ?? 0; root.position.y = e.y ?? 0;
      root.traverse((o: any) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      // Normalise so the model stands on y = 0 and is centred on x/z.
      const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3());
      const wrap = new THREE.Group(); root.position.x -= c.x; root.position.z -= c.z; root.position.y -= box.min.y; wrap.add(root);
      res(wrap);
    }, undefined, (err: any) => { console.warn(`[models] ${file} failed`, err); res(null); }));
    cache.set(e.id, p);
  }
  return p;
}

/** Credits line for CC-BY models (shown in the footer). */
export function creditsText(): string {
  const c = (manifest ?? []).filter(m => m.credit).map(m => `${m.credit}${m.license ? " (" + m.license + ")" : ""}`);
  return c.length ? "Model 3D: " + [...new Set(c)].join(", ") : "";
}
