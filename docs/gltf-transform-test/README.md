# Ujian glTF Transform: trellis_rumah_kedai.glb (2026-12-09)

Ujian sahaja. Fail asal `models/trellis_rumah_kedai.glb` dan `models/manifest.json` TIDAK diubah. Sim/hash tidak disentuh.

## Sokongan loader (client/src/models.ts, Three r128)

| Format | Sokong sekarang? | Nota |
|---|---|---|
| Meshopt (EXT_meshopt_compression) | Ya | `MeshoptDecoder` dibundel dalam index.html (WASM inline), tiada CDN, tiada CSP header |
| WebP (EXT_texture_webp) | Ya | Fail asal sudah guna WebP |
| KHR_mesh_quantization | Ya | Sudah dipakai |
| Draco | Tidak | Perlu `DRACOLoader` + fail decoder (~300 KB) dan laluan server baru (route `/models` hanya terima .glb/.json) |
| KTX2 / Basis | Tidak | Perlu `KTX2Loader` + `basis_transcoder.js/.wasm` + laluan server baru |

Penemuan: fail asal SUDAH dimampat meshopt (level medium) + WebP 1024. Jadi ruang jimat datang dari meshopt level high dan kurangkan segitiga.

## Versi yang diuji (semua dari salinan)

| Versi | Arahan | Saiz | gzip | Segitiga |
|---|---|---|---|---|
| Asal | - | 2.32 MB | 2.05 MB | 145,758 |
| A | `meshopt --level high` | 1.76 MB (-24%) | 1.48 MB | 145,758 |
| v2 | simplify ratio 0.35 err 0.001 + meshopt high | 1.38 MB | 1.20 MB | 89,344 |
| B | simplify ratio 0.17 err 0.002 + meshopt high | 1.11 MB (-52%) | 0.99 MB | 58,970 |
| C | simplify ratio 0.15 err 0.01 + meshopt high | 0.96 MB (-59%) | 0.86 MB | 44,394 |
| Draco | `draco` (edgebreaker) | 1.12 MB | 1.11 MB | 145,732 |

## Ukuran (Playwright headless, SwiftShader CPU renderer)

Masa load telefon = Pixel 7 profile, rangkaian 1.6 Mbps + 150 ms (median 3 kali). FPS = 4 salinan model (macam 4 kedai dalam game), 6 saat.

| Versi | Load telefon | Parse | FPS desktop | FPS telefon | Rupa vs asal (PSNR) |
|---|---|---|---|---|---|
| Asal | 11.8 s | 32 ms | 2.1 | 0.5 | - |
| A | 9.0 s | 36 ms | 2.1 | 0.6 | 60 dB (sama) |
| B | 5.8 s | 30 ms | 3.6 | 0.7 | 28.5 dB (dinding sisi sedikit "berombak") |
| C | 4.9 s | 31 ms | 4.1 | 0.8 | 25.2 dB (tompok merah, ROSAK) |
| Draco | 5.8 s | 1,973 ms | 1.9 | 0.5 | 89 dB (sama) |

Had: FPS di sini dari CPU (SwiftShader), jadi angka mutlak rendah; yang bermakna ialah nisbah antara versi. Masa load desktop (10 Mbps) tidak berubah ikut saiz (~1.8-1.9 s) jadi throttle desktop tak dipercayai, tidak dilaporkan. KTX2 tidak diuji: menjalankan `toktx` (KTX-Software) disekat dalam sandbox.

Gambar: `banding-front.jpg`. Skrip: `harness/`.
