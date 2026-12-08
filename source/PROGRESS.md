# PROGRESS.md — REAL WORLD 365

Legenda: 🟢 Siap & lulus ujian · 🟡 Sedang dibuat · 🔴 Terhalang · ⚪ Belum mula

Kemas kini fail ini pada penghujung setiap sesi.

## Ringkasan fasa

| Fasa | Nama | Status | Kriteria "Selesai bila" lulus? |
|---|---|---|---|
| 1 | Foundation & Feasibility | 🟡 (monorepo, ujian, benchmark siap; spike hosting belum) | ☐ |
| 2 | Simulation Core & Persistence | 🟡 (jam, RNG, determinisme, catch-up replay dalam pelayar siap; DB server belum) | ☐ |
| 3 | World & Environment | 🟡 (bandar, jalan, siang/malam, cuaca berbenih siap) | ☐ |
| 4 | Viewer (3D Client) | 🟡 (Three.js, 4 kamera, kelajuan, panel siap; WebSocket belum) | ☐ |
| 5 | Agent Engine | 🟡 (Utility AI+FSM, pathfinding Dijkstra ikut jalan, imigrasi siap; memori DB belum) | ☐ |
| 6 | Construction Engine (Satu Rumah) | 🟢 vertical slice lulus ujian (tanah kosong → rumah → penduduk masuk) | ☑ |
| 7 | Human Life & Logistics | 🟡 (lori, pekerja, jadual siap; kenderaan lain belum) | ☐ |
| 8 | Business & Economy | 🟡 (lejar tertutup, bayaran kemajuan, gaji siap; perniagaan belum) | ☐ |
| 9 | Autonomous Development & Government | 🟢 Kerajaan+Ekonomi: cukai harian, kelulusan projek ikut permintaan, 2 tapak serentak, bandar membesar sendiri (diuji 400 hari) | ☑ |
| 10 | Observation Suite, Hardening & Launch | ⚪ | ☐ |

## Senarai semak peraturan (R01–R15)

| Peraturan | Status | Bukti |
|---|---|---|
| R01–R03 Tiada AI API / bayaran | ⚪ | |
| R04 Agent autonomi | ⚪ | |
| R05, R12 Simpan & pulih | ⚪ | |
| R06–R08 Sebab/hasil, visual sebenar | ⚪ | |
| R09–R10 Modular, tidak rosak | ⚪ | |
| R11, R13 Prestasi & kos | ⚪ | |
| R14 Dokumentasi | ⚪ | |
| R15 Ujian setiap fasa | ⚪ | |

## Keputusan terbuka (menunggu pemilik; lalai digunakan jika tiada bantahan)

| # | Keputusan | Cadangan lalai | Status |
|---|---|---|---|
| 1 | Kelajuan lalai simulasi | 1 saat nyata = 1 minit sim (60×) | ⚪ |
| 2 | Had catch-up | 30 hari sim; selebihnya makro | ⚪ |
| 3 | Skala permulaan | ~1 km², 200–500 warga | ⚪ |
| 4 | Persekitaran | Lokasi fiksyen generik | ⚪ |
| 5 | Pilihan hosting backend | Ditentukan selepas spike Fasa 1 | ⚪ |

## Tugas semasa

- 🟢 Fasa 1: monorepo, ujian (15 lulus), benchmark (2,000 agent = 0.03 ms/tick)
- 🔴 Hosting server 24/7: perlukan pendaftaran akaun oleh pemilik (R03). Tanpa itu dunia hanya dikira semula ketika dibuka
- 🟢 Pathfinding ikut jalan + bandar berkembang sendiri (22 ujian lulus)
- ⚪ Seterusnya: server Node + SQLite + WebSocket 24/7 (menunggu hosting), perniagaan/kedai sebagai agent, kenderaan lain, CCTV berbilang kamera
- 🟢 Arahan dalam CLAUDE.md diisi

## Log keputusan

| Tarikh | Keputusan | Sebab |
|---|---|---|
| 2026-12-07 | Model 3D realistik melalui glTF (models/manifest.json); prop jalan CC0 dari Poly Haven | Pemilik mahu visual tidak kartun; aset percuma tanpa login |
| (isi) | | |

## Log sesi

| Tarikh | Apa dibuat | Apa seterusnya | Isu |
|---|---|---|---|
| 2026-12-07 | 9 prop CC0 (Poly Haven) diletakkan sebagai InstancedMesh: 50 objek di depan kedai, kaki lima, gudang | Kereta, pokok kelapa, orang realistik (Sketchfab CC-BY, perlu login) | Sumber tanpa login hanya ada model low-poly kartun |
| 2026-12-07 | Kereta prosedur realistik (client/src/car3d.ts): badan loft licin, kaca gelap, roda rim, 3 jenis badan; peranti lemah guna kereta lama | Model Sketchfab bila pemilik log masuk | Tiada |
| (isi) | | | |

## Pemantauan kos

| Item | Sasaran | Semasa |
|---|---|---|
| Token AI runtime | 0 | 0 |
| Kos hosting bulanan | RM0 | (isi) |
| Kos tick purata | < 20 ms | (isi) |
| Saiz DB | (isi) | (isi) |

- Phase 9 server: server/index.ts (jam autoritatif, replay deterministik, /api/stats) 🟢 diuji tempatan; hos 24/7 🔴 menunggu pendaftaran pengguna (lihat DEPLOY.md)

## Phase 8 — Ekonomi kedai (siap)
Dompet penduduk (RM100 awal, gaji RM0.15/min bekerja), kedai (stok, harga 8–18 ikut stok, tunai), beli hidangan bila lapar, restock borong harian, cukai kedai ke perbendaharaan, dividen pemilik keluar. Wang tertutup: economyMoney = INITIAL + cukai bukan-kedai + extIn − extOut. 25 ujian lulus. Panel "Ekonomi kedai" di klien.
- Fasa 8b: pandangan udara foto-realistik (latar bukit dari foto, hutan, kelapa, rumah pastel, decal rumput/jalan, bayang sentuh).
- Fasa 8c: bahan foto sebenar (rumput CC0 PBR photoscan, dedaun dari foto rujukan), gred warna kamera, vinyet.
- Fasa 8d: tekstur PBR Poly Haven (bumbung/jalan/dinding/zink/turapan) + langit sebenar distrim masa-jalan dari CDN Poly Haven; mula 09:00.
- Fasa 9: daun/pelepah kelapa beralfa (sprite), goyang angin, pagar/tangki air/AC/carport, tiang elektrik+wayar, kilau lampu malam, kabus subuh.
- Phase 10: person joints (knee/elbow/shoes/lean), sedan cars w/ lights, 22 ambient traffic cars, puddles, splashes, lightning (heavy rain), denser rain by intensity
- Phase 11: house variants (kampung stilts, terrace, semi-D, modern), surau/klinik/sekolah/taman
- Phase 12 (life.ts): ambient pedestrians (school/surau Fri/clinic/park/market), night market, traffic lights, buses+stops, flash flood (visual), festivals (30-day cycle), kampung cluster+chickens, WebAudio sound, economy graphs, phone touch
- Phase 13: performance — bake.ts merges static meshes (4700->~1100 draw calls), memoised mat(), low-poly people, compact instance slots, Ringan default (no CDN textures/filter, dpr<=1.25, shadow 2048), HQ toggle
- Phase 14: azan, weekend pasar pagi, Ramadan bazaar, kenduri tent, LRT viaduct+train, fire truck/ambulance, shop open/closed lamp, click info card, photo mode, terrace/semi-D polish (life2.ts)
- Phase 15: policy panel (shop tax/worker tax/wage via World.policy + deterministic World.sched), event buttons (heavy rain/clear/festival), follow-person camera, city news ticker
- Phase 16: Studio Cerita (studio.ts): script DSL, cast placed at locations, speech bubbles + subtitles + browser TTS, 9:16 frame, tab+audio recording
- Phase 17: auto story generator (story.ts) from real daily sim events in casual Malaysian Malay, title cards, AI prompt export; studio people walk (> Nama jalan ke ...)
- Phase 18: top-down 90° drone view button, 4K photo export, ground blotch decals fade in top-down
- Fasa 19: 📷 Foto muat tekstur fotoscan (HQ) atas permintaan + bayang 4096 semasa tangkap, kekal ringan semasa main
- Fasa 20 (PR 19): landskap organik paparan sahaja (client/src/terrain.ts): jalan grid dibengkokkan jadi lengkung, bukit di luar pekan, lembah sungai, pantai timur berpasir + laut. Simulasi & hash tidak berubah; bend W()/unW() hanya untuk lukisan, klik dipetakan balik dengan unW.
- Fasa 21 (PR 20): mercu tanda paparan (client/src/landmarks.ts): masjid berkubah + menara (tingkap bercahaya waktu malam) di tapak kosong pertama berhampiran pekan, jeti nelayan dengan bot terapung bergoyang, pokok kelapa & pondok di pantai. Sudut kamera baharu: 🕌 Masjid, ⛵ Jeti & pantai.
- Fasa 22 (PR 21): objek tegar (rumah, kedai, kereta, bas, kereta api LRT, tapak bina) juga dipusing mengikut sudut lengkung setempat, jadi kenderaan membelok mengikut jalan melengkung dan rumah menghadap jalan.
- Fasa 23 (paparan sahaja): lancarkan paparan: pokok jauh & renek guna geometri ringan (8.1j -> 5.0j segitiga), peta bayang dilukis setiap 2 frame, Kualiti tinggi kini auto-laras resolusi + bayang 2048, panel teks 2x sesaat, buang backdrop blur. Panel kiri/kanan ikut tinggi bar atas (butang Atas 90°/Bunyi/Cerita tidak lagi tertutup). Simulasi & hash tidak berubah.
