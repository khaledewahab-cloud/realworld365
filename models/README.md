# Model 3D realistik (.glb)

Fail di sini dihidangkan oleh server di `/models/<nama>.glb`. `manifest.json` menyenaraikan model yang digunakan; jika kosong atau model gagal dimuat, bandar guna model prosedur biasa. Simulasi (hash) tidak terjejas, ini paparan sahaja.

## Aliran kerja
1. Dapatkan model `.glb` berlesen **CC0** atau **CC-BY** (contoh: Sketchfab, tapis "Downloadable").
2. Optimumkan (kurangkan poligon, tekstur WebP, mampatan meshopt):
   ```
   cd source
   npx tsx tools/optimize-model.ts /path/model.glb kereta_sedan --tris 20000 --tex 1024
   ```
   Output: `models/kereta_sedan.glb`.
3. Tambah entri dalam `manifest.json`:
   ```json
   { "id": "sedan1", "kind": "car", "file": "kereta_sedan.glb", "scale": 1, "rotY": 0,
     "credit": "Nama Pencipta", "license": "CC-BY-4.0", "url": "https://..." }
   ```
   `fileLite` (pilihan): fail lebih ringan untuk telefon/GPU lemah.
   `kind`: house, shop, car, bus, truck, tree, palm, bush, person, prop.
4. Model CC-BY wajib ada `credit`; ia dipaparkan di penjuru kiri bawah skrin.

Had cadangan: kereta/rumah < 20k segi tiga selepas optimum, pokok/orang < 5k, setiap fail < 1 MB.

## Aset semasa
| id | Sumber | Lesen |
|---|---|---|
| trellis_rumah_kedai (kind shop, ganti 4 kedai; telefon guna `fileLite` 512) | Dijana dengan Microsoft TRELLIS.2 daripada imej Z-Image-Turbo, lihat `docs/trellis/` | MIT / Apache-2.0 |
| trash_can, planter_box, barrel, cardboard_box, street_bench, wooden_bench, fire_hydrant, road_barrier, covered_car | Poly Haven (polyhaven.com) | CC0 |

Prop diletakkan oleh `client/src/props.ts` (InstancedMesh, kedudukan daripada susun atur statik + RNG sendiri). Simulasi tidak disentuh.
