# REAL WORLD 365

Autonomous 3D life simulation. Zero AI tokens at runtime.

Simulasi bandar 3D yang berjalan sendiri: penduduk, kedai, ekonomi, cuaca dan
projek pembinaan rumah. Simulasi ini **deterministik**: seed + masa yang sama
sentiasa memberi keadaan yang sama, jadi server dan pelayar boleh "replay"
dunia yang sama tanpa pangkalan data.

## Fail

| Fail | Fungsi |
|---|---|
| `source/` | **Kod sumber asal** (monorepo TypeScript), lihat di bawah |
| `index.html` | Hasil build `source/` (paparan 3D, Three.js r128 dari CDN) |
| `server.mjs` | Hasil build `source/server` (simulasi, API, snapshot) |
| `Dockerfile` | Imej untuk deploy (buat snapshot semasa build) |
| `render.yaml` | Konfigurasi Render (pelan percuma) |
| `.github/workflows/ci.yml` | Ujian automatik setiap push / PR |
| `.github/workflows/keepalive.yml` | Ping `/healthz` setiap 5 minit |
| `renders/` | Gambar rujukan |

> Jangan sunting `index.html` atau `server.mjs` di akar secara terus: kedua-duanya
> dijana daripada `source/`. CI akan gagal jika ia tidak sepadan dengan hasil build.

## Kod sumber (`source/`)

Monorepo TypeScript: `packages/sim-core` (simulasi deterministik + ujian),
`packages/client` (Three.js, Studio Cerita), `packages/shared` (RNG),
`server/` (API 24/7 + snapshot), `tools/` (skrip build esbuild).

```bash
cd source
npm ci                  # pasang dependency (ikut package-lock.json)
npm run typecheck       # semak jenis TypeScript
npm test                # ujian vitest
npm run build           # dist/index.html + dist/server.mjs
npm run release         # build, kemudian salin kedua-dua fail ke akar repo
npm start               # jalankan server terus dari sumber (tsx)
```

Aliran kerja untuk perubahan: sunting dalam `source/` → `npm run release` →
commit `source/` **dan** `index.html` + `server.mjs` di akar bersama-sama.

## Jalankan secara lokal

Perlu Node.js 22 atau lebih baru. Tiada `npm install`.

```bash
node server.mjs            # buka http://localhost:8080
```

## Konfigurasi (environment variables)

| Nama | Lalai | Maksud |
|---|---|---|
| `PORT` | `8080` | Port HTTP |
| `SEED` | `20261206` | Seed dunia |
| `EPOCH_MS` | (tiada) | Masa mula dunia (ms). Jika tiada, disimpan dalam `data/state.json` |
| `TICKS_PER_SEC` | `1` | Kelajuan: 1 tick = 1 minit dalam simulasi |
| `DATA_DIR` | `./data` | Folder untuk `state.json` dan `snapshot.bin` |
| `SNAPSHOT_FILE` | `$DATA_DIR/snapshot.bin` | Lokasi snapshot |
| `SNAPSHOT_EVERY_TICKS` | `3600` | Simpan snapshot setiap N tick (~1 jam) |

## Snapshot keadaan

Tanpa snapshot, setiap kali server mula ia perlu ulang **semua** tick sejak
`EPOCH_MS` (86,400 tick sehari), jadi masa boot makin lama setiap hari.

Sekarang:

1. Server simpan keadaan penuh ke `snapshot.bin` setiap ~1 jam dan semasa
   ditutup (SIGTERM/SIGINT). Tulisan adalah atomik (fail sementara + rename).
2. Semasa boot, server muat snapshot dan hanya ulang tick selepasnya.
3. Snapshot disemak (versi, seed, epoch, kadar, hash). Jika tidak sepadan
   atau rosak, ia diabaikan dan server replay dari tick 0, jadi hasilnya
   tetap betul.
4. `Dockerfile` buat snapshot semasa build, supaya container di Render
   (yang tiada disk kekal pada pelan percuma) boot dengan pantas.

Kod snapshot: `source/server/snapshot.ts`, diuji dalam
`source/server/snapshot.test.ts` (snapshot + sambung == replay penuh).

```bash
node server.mjs --snapshot-only   # replay hingga sekarang, tulis snapshot, keluar
```

## Endpoint

| Laluan | Keterangan |
|---|---|
| `/` | Aplikasi 3D |
| `/api/state` | Seed, tick semasa, kadar (untuk pelayar) |
| `/api/stats` | Statistik dunia + hash determinisme |
| `/healthz` | Health check (`ok`) |

## Deploy

Render membaca `render.yaml` dan membina `Dockerfile`. Nilai `SEED`,
`EPOCH_MS` dan `TICKS_PER_SEC` dalam `render.yaml` mesti sama dengan nilai
`ARG` dalam `Dockerfile` supaya snapshot dari build digunakan.

## CI

`.github/workflows/ci.yml` menjalankan setiap push / PR:

1. Dalam `source/`: `npm ci`, `typecheck`, `test`, `build`, dan semak bahawa
   `index.html` + `server.mjs` di akar sama dengan hasil build.
2. Ujian asap `server.mjs` di akar (snapshot + endpoint HTTP).
3. `docker build` imej deploy.
