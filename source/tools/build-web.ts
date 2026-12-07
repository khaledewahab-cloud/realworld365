import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const r = await build({
  entryPoints: [path.join(root, "packages/client/src/main.ts")], bundle: true, minify: true, format: "iife", target: "es2020", write: false,
  plugins: [{ name: "three-global", setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(root, "packages/client/src/three-shim.cjs") })); } }],
  alias: { "@rw365/shared": path.join(root, "packages/shared/src/index.ts"), "@rw365/sim-core": path.join(root, "packages/sim-core/src/index.ts") },
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const html = fs.readFileSync(path.join(root, "packages/client/index.template.html"), "utf8").replace("/*__BUNDLE__*/", () => js);
fs.mkdirSync(path.join(root, "dist"), { recursive: true });
fs.writeFileSync(path.join(root, "dist/index.html"), html);
console.log("dist/index.html", (html.length / 1024).toFixed(0) + " KB");
