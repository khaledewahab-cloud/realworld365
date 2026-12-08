# TRELLIS.2 untuk aset bangunan: ujian satu rumah kedai (2026-12-08)

## Lesen
| Komponen | Lesen | Kesan kepada kita |
|---|---|---|
| Kod TRELLIS.2 + berat TRELLIS.2-4B (+ dekoder TRELLIS-image-large) | MIT | Bebas, termasuk komersial |
| DINOv3 (pengekod imej, dimuat oleh pipeline) | DINOv3 License (Meta) | Komersial dibenarkan; larangan ketenteraan/ITAR; output milik pengguna |
| BRIA RMBG-2.0 (buang latar, demo panggil Space BRIA) | CC BY-NC 4.0 | **Elak**: hantar PNG yang sudah lutsinar (alpha) supaya langkah ini dilangkau |
| nvdiffrast / nvdiffrec (render dalam pasca-proses) | NVIDIA Source Code License (bukan komersial) | Dijalankan oleh pengendali demo, bukan kita. Kawasan kelabu jika kita pasang sendiri untuk kegunaan komersial |
| Demo HF Space | Terma Hugging Face; imej dipadam selepas sesi | Jangan muat naik gambar peribadi/sulit |
| Gambar input | Ikut sumber | Guna gambar sendiri / CC0 / dijana AI berlesen terbuka (ujian ini: Z-Image-Turbo, Apache-2.0). Elak logo/jenama sebenar |

## Laluan yang dicuba
- Demo rasmi `microsoft/TRELLIS.2`: **ditolak** untuk akaun percuma ("requested GPU duration 360s" > had 5 minit/hari akaun percuma). Perlu HF PRO (berbayar).
- Space komuniti `prithivMLmods/TRELLIS.2-Text-to-3D` (berat MIT yang sama, 120s xlarge, ada MCP): **berjaya**, ~1 kali sehari dengan kuota percuma.
- Tetapan: resolusi 1024, 150k muka, tekstur 2048, seed 365.

## Saiz fail (`source/tools/optimize-model.ts`)
| Versi | Saiz | Segi tiga | Tekstur | Anggaran memori GPU tekstur |
|---|---|---|---|---|
| Mentah dari TRELLIS | 17.8 MB | 145,758 | 2 × PNG 2048 | 42.6 MB |
| Optimum (meshopt + WebP 1024) | 2.3 MB (−87%) | 145,758 | 2 × WebP 1024 | 10.6 MB |
| Optimum telefon (WebP 512) | 2.1 MB (−88%) | 145,758 | 2 × WebP 512 | 2.7 MB |

Kurangkan segi tiga (simplify) ke 20k/6k: fail jadi 0.6/0.2 MB tetapi **tekstur rosak** (bintik hitam), kerana atlas UV TRELLIS terdiri daripada pulau kecil. Cara betul: tetapkan "Decimation/Target Faces" rendah di penjana (ia bake tekstur selepas decimate), atau bake semula dalam Blender.

## Prestasi dalam scene sebenar (Chrome PC, Intel UHD, paparan "Pekan & kedai", 4 salinan, 1 kelihatan)
| Keadaan | FPS purata | p95 frame | Draw call | Masa muat |
|---|---|---|---|---|
| Asal (tiada model) | 14.5–16.4 | 87–90 ms | 289 | – |
| + GLB optimum 1024 | 13.7–14.8 | 98–109 ms | 290 | 1.1 s |
| + GLB mentah | 9.1 (sentak semasa muat), 14.5 stabil | 259 ms (sentak) | 290 | 3.0 s |

Playwright Pixel 7 (SwiftShader, FPS tidak bermakna): draw call 188 → 189, segi tiga +145k per bangunan kelihatan.

## Simulasi
Tiada fail `sim-core` diubah. Hash `World(20261206,150,400)` pada tick 58456 = `518a50b3` (sama dengan live). Model belum dimasukkan ke `models/manifest.json`, jadi laman live tidak berubah.
