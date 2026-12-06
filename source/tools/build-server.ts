// Bundle server/index.ts (+ sim-core) into one dependency-free file: dist/server.mjs.
// That file is what the repo-root server.mjs is (copy it there with `npm run release`).
import { build } from "esbuild";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
await build({
  entryPoints: [path.join(root, "server/index.ts")], outfile: path.join(root, "dist/server.mjs"),
  bundle: true, minify: true, platform: "node", format: "esm", target: "node22",
  alias: { "@rw365/shared": path.join(root, "packages/shared/src/index.ts"), "@rw365/sim-core": path.join(root, "packages/sim-core/src/index.ts") },
});
console.log("dist/server.mjs built");
