# REAL WORLD 365

Autonomous 3D life simulation. Zero AI tokens at runtime.

## Kod sumber (asal, bukan minified)
Folder `source/` mengandungi projek penuh (monorepo TypeScript): `packages/sim-core` (simulasi deterministik), `packages/client` (Three.js, studio, cerita), `server/` (API 24/7), `tools/build-web.ts` (esbuild → satu fail HTML).
Bina: `cd source && npm install && npm run typecheck && npm run build:web` → `dist/index.html` (salin ke `index.html` di akar untuk deploy). Ujian: `npm test`.
