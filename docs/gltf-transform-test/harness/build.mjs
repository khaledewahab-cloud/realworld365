import { build } from "/home/user/realworld365/source/node_modules/esbuild/lib/main.js";
const root = "/home/user/realworld365/source";
await build({ entryPoints: ["/tmp/harness/entry.ts"], bundle: true, format: "iife", outfile: "/tmp/harness/www/app.js", nodePaths: [root + "/node_modules"],
  plugins: [{ name: "g", setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: root + "/packages/client/src/three-shim.cjs" })); } }] });
