// Make a 3D model web-ready for REAL WORLD 365:
//   npx tsx tools/optimize-model.ts <input.glb|.gltf> <name> [--tris 20000] [--tex 1024]
// -> ../models/<name>.glb  (simplified mesh, WebP textures, meshopt-compressed)
// Then add an entry to ../models/manifest.json (kind, file, credit, licence).
// AI image-to-3D meshes (e.g. TRELLIS.2) come with a baked UV atlas of many small islands: simplifying
// them here smears the texture (dark spots). Pick the face count in the generator instead (its
// decimation target bakes the texture after decimating) and use --tris 999999 to keep the mesh.
import path from "node:path";
import fs from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, weld, simplify, textureCompress, reorder, quantize, meshopt, getSceneVertexCount, VertexCountMethod } from "@gltf-transform/functions";
import { MeshoptSimplifier, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const [input, name, ...rest] = process.argv.slice(2);
if (!input || !name || !/^[a-z0-9_-]+$/.test(name)) { console.error("usage: optimize-model.ts <input> <name: a-z0-9_-> [--tris N] [--tex N]"); process.exit(1); }
const opt = (k: string, d: number) => { const i = rest.indexOf(k); return i >= 0 ? Number(rest[i + 1]) : d; };
const maxTris = opt("--tris", 20000), tex = opt("--tex", 1024);

await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(input);
const tris = () => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((t, p) => t + ((p.getIndices()?.getCount() ?? p.getAttribute("POSITION")?.getCount() ?? 0) / 3), 0), 0);
const before = Math.round(tris());
await doc.transform(dedup(), prune(), weld());
if (before > maxTris) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: maxTris / before, error: 0.02 }));
// Opaque materials: drop the alpha channel first, so the WebP encoder keeps the colour stored
// under alpha = 0 (the padding around UV islands) instead of turning it black.
for (const t of doc.getRoot().listTextures()) {
  const blended = doc.getRoot().listMaterials().some(m => m.getAlphaMode() !== "OPAQUE" && m.getBaseColorTexture() === t);
  const img = t.getImage(); if (!img || blended) continue;
  t.setImage(new Uint8Array(await sharp(img).removeAlpha().png().toBuffer())).setMimeType("image/png");
}
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: "webp", resize: [tex, tex] }),
  reorder({ encoder: MeshoptEncoder }), quantize({ quantizeTexcoord: 16 }), meshopt({ encoder: MeshoptEncoder, level: "medium" }), prune(),
);
const out = path.resolve(import.meta.dirname, "../../models", `${name}.glb`);
fs.mkdirSync(path.dirname(out), { recursive: true });
await io.write(out, doc);
console.log(`${name}: ${before} -> ${Math.round(tris())} triangles, ${(fs.statSync(out).size / 1024).toFixed(0)} KB -> ${path.relative(process.cwd(), out)}`);
void getSceneVertexCount; void VertexCountMethod;
