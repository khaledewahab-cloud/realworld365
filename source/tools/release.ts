// Copy the built files to the repo root, where Render's Dockerfile picks them up.
import fs from "node:fs";
import path from "node:path";
const src = path.resolve(import.meta.dirname, ".."), repo = path.resolve(src, "..");
for (const f of ["index.html", "server.mjs"]) { fs.copyFileSync(path.join(src, "dist", f), path.join(repo, f)); console.log(`dist/${f} -> ${f}`); }
