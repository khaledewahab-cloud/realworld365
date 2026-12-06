# REAL WORLD 365 — Master Development Plan (ROADMAP.md)

Status dokumen: **Draf untuk semakan pemilik.** Tiada source code ditulis lagi.

---

## 1. Kefahaman projek

REAL WORLD 365 ialah **simulasi dunia hidup 3D yang berjalan sendiri 24/7**, bukan game. Pemilik hanya memerhati, merancang dan boleh override. Tiada misi, level, reward, menang/kalah.

Tiga prinsip yang menentukan semua keputusan teknikal:

1. **Zero token semasa runtime.** Agent = kod (Utility AI + FSM + planner). Claude hanya membantu *membangunkan*.
2. **Server ialah sumber kebenaran (server-authoritative).** Pelayar hanya paparan. Jika simulasi berjalan di pelayar, dunia berhenti apabila tab ditutup, jadi ia bertentangan dengan keperluan "dunia terus berkembang".
3. **Setiap aktiviti ada sebab dan hasil (R07).** Tiada animasi palsu. Visual dijana daripada state simulasi, bukan sebaliknya.

## 2. Kelemahan, risiko dan penambahbaikan

| # | Isu dalam roadmap asal | Risiko | Penambahbaikan |
|---|---|---|---|
| 1 | Persistence di Fasa 10 | Sistem dibina tanpa save/recovery, kemudian terpaksa tulis semula | Persistence + offline catch-up dipindahkan ke **Fasa 2** |
| 2 | Hosting 24/7 percuma "tidak dijamin" | Server tidur, dunia terhenti | Reka **catch-up simulation** dari awal; uji pilihan hosting di Fasa 1 |
| 3 | XState untuk setiap agent | Berat bila ribuan agent | XState hanya untuk kitaran hayat peringkat tinggi (projek, perniagaan). Agent guna Utility AI + FSM ringan (typed array) |
| 4 | Recast Navigation + Rapier | Kompleks, kurang perlu untuk bandar grid/jalan | Pathfinding **A\* pada graf jalan + grid**. Rapier ditangguh, kenderaan bergerak kinematik sepanjang spline |
| 5 | Yuka | Kurang aktif diselenggara, bertindih dengan logik sendiri | Pilihan, client-side steering sahaja. Bukan teras simulasi |
| 6 | PostgreSQL/Supabase | Free tier ada had/jeda; lebih kos operasi | Lalai **SQLite (WAL)** pada VM sendiri; Postgres pilihan jika perlu skala |
| 7 | Skop terlalu besar | Tiada apa-apa siap | **Vertical slice "Satu Rumah"** dahulu: tanah kosong → rumah siap → keluarga masuk |
| 8 | Aset 3D Blender | Memakan masa | Mula dengan low-poly prosedural + aset CC0 (Kenney, Quaternius). Blender kemudian |
| 9 | Ekonomi simulasi | Inflasi/keruntuhan tak terkawal | Alat tuning headless (jalankan 10 tahun simulasi dalam saat) + ujian keseimbangan |
| 10 | Time-lapse | Storan membesar | Simpan keyframe per peringkat pembinaan, bukan setiap tick; polisi retention |
| 11 | Manual Override | Titik serangan | Auth, rate-limit, audit log pada semua endpoint kawalan |
| 12 | Tiada bajet prestasi | CPU/RAM VM percuma sangat terhad | Bajet ditetapkan awal (lihat bahagian 5) |

## 3. Fasa pembangunan (disusun semula)

Pemetaan ke 10 fasa asal: Fasa asal 1+2 → baharu 3; asal 3 → 5; asal 4 → 6; asal 5+6 → 7; asal 7 → 8; asal 8 → 9; asal 9 → 4 dan 10; asal 10 → 1, 2 dan 10.

### Fasa 1 — Foundation & Feasibility
- Monorepo, TypeScript strict, lint, Vitest, CI percuma.
- Spike: uji hosting backend percuma (24/7, tidur, had RAM/CPU), uji 2,000 entiti dalam satu tick, uji Three.js instancing 5,000 objek.
- Tetapkan bajet prestasi dan kos. Sahkan terma free tier semasa (ia berubah).
- **Selesai bila:** keputusan hosting didokumenkan, benchmark lulus bajet, `CLAUDE.md` diisi arahan build/test sebenar.

### Fasa 2 — Simulation Core & Persistence (headless)
- Jam simulasi, tick tetap, RNG berbenih, event queue berjadual.
- Simpan: log peristiwa append-only + snapshot berkala; auto-save; recovery selepas restart.
- **Catch-up engine:** kira perkembangan dunia untuk masa offline.
- Deploy kerangka awal (health check + paparan masa dunia) untuk memastikan jalur deploy sentiasa hidup.
- **Selesai bila:** bunuh proses, mula semula, dunia sambung tanpa data hilang atau tugas berulang; ujian determinisme (benih sama → hasil sama).

### Fasa 3 — World & Environment
- Terrain, lot tanah, graf jalan, sumber semula jadi.
- Kalendar (hari/minggu/bulan/tahun), siang/malam, cuaca berbenih (panas, mendung, hujan) dengan kesan pada simulasi.
- **Selesai bila:** dunia kosong berjalan bertahun-tahun secara headless dengan cuaca konsisten dan boleh dipulihkan.

### Fasa 4 — Viewer (3D Client)
- Three.js membaca state server melalui WebSocket (snapshot + delta, interpolasi).
- Kamera: Live, Drone, zoom. Kawalan Pause/Resume/Speed. Kitaran siang-malam visual.
- **Selesai bila:** buka website, nampak dunia semasa; tutup dan buka semula, keadaan sama dengan server.

### Fasa 5 — Agent Engine
- Identiti, keperluan, jadual, memori, Utility AI, FSM pelaksanaan, pathfinding graf jalan.
- Tiga tahap Logic-LOD (L0 dekat kamera, L1 aktif, L2 abstrak).
- Agent Activity Monitor.
- **Selesai bila:** 2,000 agent berjalan dalam bajet tick; penjejak aktiviti menunjukkan sebab setiap keputusan.

### Fasa 6 — Construction Engine (Vertical Slice: Satu Rumah)
- Projek pembinaan sebagai graf kebergantungan kerja (WBS DAG) dengan BOM bahan, jam-pekerja, peralatan, kekangan cuaca.
- Visual berperingkat: tanah → gali → asas → struktur → dinding → bumbung → M&E → siap.
- Penangguhan logik dengan kod sebab (bahan habis, pekerja tiada, hujan).
- Agent: Architect, Contractor, Construction Worker, Engineer, Inspector.
- **Selesai bila:** rumah dibina dari tanah kosong tanpa campur tangan, dan ujian menunjukkan penangguhan apabila bahan atau pekerja sengaja dikeluarkan.

### Fasa 7 — Human Life & Logistics
- Rumah, tempat kerja, makan/tidur/rehat, tenaga, pendapatan dan perbelanjaan.
- Kenderaan (kereta, lori, excavator, forklift, kren), jalan, trafik ringkas, penghantaran bahan.
- **Selesai bila:** bahan dihantar oleh lori sebenar ke tapak; warga tinggal di rumah siap dengan rutin harian.

### Fasa 8 — Business & Economy
- Perniagaan, stok, beli/jual, gaji, untung rugi, permintaan dan bekalan, lejar (ledger) berganda.
- Alat tuning ekonomi headless.
- **Selesai bila:** ekonomi stabil 10 tahun simulasi tanpa runaway; jumlah wang terpelihara (audit lejar sentiasa seimbang).

### Fasa 9 — Autonomous Development & Government
- Government dan Economy Agent mengesan keperluan (perumahan, kedai, jalan), memilih lokasi, meluluskan projek.
- Maintenance Agent menjaga bangunan.
- **Selesai bila:** bandar berkembang sendiri berperingkat selama bertahun-tahun simulasi tanpa campur tangan.

### Fasa 10 — Observation Suite, Hardening & Launch
- CCTV, First Person, World Timeline, Time-lapse Replay, Manual Override (dengan audit).
- Optimasi (instancing, LOD, object pooling), keselamatan, backup, pemantauan.
- **Selesai bila:** semua senarai semak R01–R15 lulus dan dunia berjalan stabil 7 hari berturut-turut.

## 4. Deployment RM0

| Lapisan | Pilihan | Nota |
|---|---|---|
| Frontend | Netlify atau Cloudflare Pages | Statik, percuma |
| Backend 24/7 (pilihan A) | VM percuma awan (contoh Oracle Cloud Always Free) | Benar-benar 24/7; **sahkan ketersediaan dan terma semasa** |
| Backend (pilihan B) | PaaS percuma yang boleh tidur | Boleh guna kerana catch-up engine; dunia "bergerak" semula ketika bangun |
| Backend (pilihan C) | PC/Raspberry Pi sendiri + Cloudflare Tunnel | Kos hosting RM0, hanya elektrik |
| Database | SQLite pada storan backend | Backup berkala ke storan percuma/GitHub release |

Nota jujur: token AI = RM0 boleh dijamin; hosting 24/7 percuma tidak boleh dijamin tanpa pengesahan. Sebab itu catch-up engine wajib (Fasa 2).

## 5. Bajet prestasi (sasaran awal, disahkan di Fasa 1)

- Sasaran VM: 1 vCPU, 1 GB RAM.
- 2,000 agent bergerak (embodied) dengan kos tick di bawah 20 ms.
- Penulisan DB dibatch (contoh setiap 30 saat nyata); snapshot setiap 1 hari simulasi.
- Client: 60 FPS desktop dengan instancing; LOD untuk objek jauh.

## 6. Keputusan terbuka untuk semakan pemilik

1. **Kelajuan lalai:** cadangan 1 saat nyata = 1 minit simulasi (60×), supaya satu rumah siap dalam beberapa hari nyata dan bukan berbulan-bulan. Kelajuan 1× dan hingga 3600× tersedia.
2. **Had catch-up:** cadangan maksimum 30 hari simulasi per catch-up; selebihnya dikira makro (ekonomi dan pembinaan sahaja).
3. **Skala permulaan:** cadangan peta kecil (sekitar 1 km²) dengan 200–500 warga dahulu, naik kepada 2,000 selepas Fasa 5 lulus.
4. **Persekitaran:** cadangan lokasi fiksyen generik, bukan peta sebenar, untuk elak kerumitan data GIS.

Selagi tiada bantahan, Claude Code berpegang pada cadangan di atas.
