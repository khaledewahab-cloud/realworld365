# REAL WORLD 365 — Agent Architecture (AGENTS.md)

Semua agent berfungsi **tanpa AI API dan tanpa token**. Kecerdasan = logik dalaman yang boleh diramal, diuji dan diulang.

---

## 1. Dua peringkat agent

| Peringkat | Contoh | Bilangan | Ada lokasi fizikal? | Kekerapan fikir |
|---|---|---|---|---|
| **Institutional** (perancang) | Architect, Economy, Government, Supplier, Contractor (peringkat perancangan) | Sedikit | Tidak (kecuali muncul melalui wakil di tapak) | Pada peristiwa atau jadual (contoh harian) |
| **Embodied** (berjasad) | Citizen, Employee, Construction Worker, Engineer, Logistics (pemandu/operator), Business Owner, Maintenance | Ratusan hingga ribuan | Ya | Setiap beberapa tick, ikut Logic-LOD |

Pembahagian ini penting untuk prestasi: hanya embodied agent perlu bergerak dan dianimasi.

## 2. Senarai agent dan tanggungjawab

| Agent | Peringkat | Input | Keputusan | Output |
|---|---|---|---|---|
| Government | Institutional | Populasi, perumahan, belanjawan, permintaan | Zon, lulus/tolak projek, jalan baharu | Kelulusan, zon, projek awam |
| Economy | Institutional | Lejar, harga, pengangguran, inventori | Keperluan pembangunan, cadangan dasar | Isyarat permintaan, kadar |
| Architect | Institutional | Permintaan bangunan, lot, peraturan | Reka bentuk dan BOM | Pelan + Work Package DAG |
| Contractor | Institutional + wakil | Pelan, bajet, pekerja ada | Jadual, pengambilan pekerja, tempahan bahan | Projek pembinaan berjadual |
| Supplier | Institutional | Pesanan bahan, stok | Harga, masa hantar | Stok dan pesanan penghantaran |
| Logistics | Embodied | Pesanan hantar, peta jalan | Laluan, pemuatan | Bahan sampai di tapak |
| Construction Worker | Embodied | Tugas daripada pakej kerja | Pergi tapak, buat kerja, rehat | Jam-pekerja ke pakej kerja |
| Engineer | Embodied | Pakej struktur/M&E | Semak kualiti, pilih kaedah | Kelulusan teknikal, isu |
| Inspector | Embodied | Pakej siap | Lulus atau tolak | Sijil siap / kerja semula |
| Business Owner | Embodied | Stok, kewangan, pelanggan | Beli stok, harga, ambil pekerja | Perniagaan beroperasi |
| Employee | Embodied | Jadual kerja | Hadir, buat tugas | Pendapatan |
| Citizen | Embodied | Keperluan, pendapatan | Tinggal, kerja, beli, rehat | Rutin harian |
| Maintenance | Embodied | Keadaan bangunan | Jadual pembaikan | Bangunan dipulihkan |

> Inspector ditambah kerana contoh aliran rumah dalam roadmap menyebutnya.

## 3. Rekod wajib setiap agent

`id`, `type`, `status`, `lokasi`, `jadual`, `tugas semasa`, `keperluan`, `sejarah aktiviti` (event log), `memori`. Semua disimpan dalam database (lihat ARCHITECTURE.md bahagian 3).

## 4. Gelung kognitif (tanpa token)

Peta kepada kitaran Observe → Remember → Think → Decide → Plan → Execute → Evaluate → Save:

| Langkah | Pelaksanaan |
|---|---|
| Observe | Baca state tempatan (persekitaran, kedekatan, mesej, cuaca) daripada ECS/spatial grid |
| Remember | Baca memori jangka pendek (ring buffer) dan jangka panjang (DB, salience mereput) |
| Think | **Utility AI**: setiap pilihan diberi skor daripada keperluan, keutamaan, jarak, kos, risiko, kekangan |
| Decide | Pilih skor tertinggi (dengan sedikit hingar berbenih supaya tidak semua agent seragam) |
| Plan | **GOAP-lite/HTN** ringkas: pecahkan matlamat kepada langkah (pergi, ambil, buat, pulang) |
| Execute | **FSM** setiap tindakan (Idle → Moving → Working → Waiting → Done/Failed). Pergerakan melalui A* pada graf jalan |
| Evaluate | Bandingkan hasil dengan jangkaan; kemas kini keperluan, kepuasan, kepercayaan |
| Save | Tulis peristiwa dan memori bersalience tinggi; selebihnya mereput |

Setiap keputusan merekod **kod sebab** (R07) supaya Agent Activity Monitor boleh menjelaskan "kenapa".

## 5. Keperluan dan jadual (Citizen/Employee)

- Keperluan: lapar, tenaga/tidur, kebersihan, sosial, wang, kesihatan. Meningkat atau menurun mengikut masa; skor Utility naik apabila hampir ambang.
- Jadual: templat harian (tidur, kerja, makan, rehat) disesuaikan oleh keperluan dan peristiwa (hujan, tapak ditutup, sakit).
- Gangguan mengatasi jadual hanya jika skor melebihi ambang (contoh lapar teruk).

## 6. Komunikasi antara agent

- **Event bus** (publish/subscribe) dan **blackboard** setiap projek/perniagaan.
- Mesej tidak membawa teks bebas; hanya jenis berstruktur (`MaterialRequest`, `JobOffer`, `PermitApproved`, `InspectionFailed`, ...).
- Semua mesej bermakna ada pengirim, penerima, sebab, dan masa tamat.

## 7. Logic-LOD

| Tahap | Bila | Apa yang dikira |
|---|---|---|
| L0 | Dekat kamera | Logik penuh + animasi + pergerakan halus |
| L1 | Aktif dalam dunia | Logik penuh, tanpa animasi, pergerakan pada graf |
| L2 | Jauh / tidak bermakna | Peringkat tugas: "sampai selepas X minit" melalui jadual peristiwa |
| L3 | Offline catch-up | Makro: jadual + keperluan + tempoh tugas, tanpa pathfinding |

Peraturan: LOD hanya mengubah **ketepatan**, bukan **hasil**. Agent L2 tetap menyelesaikan kerja, mendapat gaji dan makan.

## 8. Contoh aliran: membina sebuah rumah

1. Citizen/Economy: kekurangan perumahan dikesan → `HousingDemand`.
2. Government: semak zon dan lot kosong → luluskan.
3. Architect: hasilkan pelan + Work Package DAG + BOM.
4. Economy: semak modal. Jika tidak cukup, projek menunggu (sebab: `NO_FUNDS`).
5. Contractor: jadual, ambil pekerja, tempah bahan daripada Supplier.
6. Logistics: lori sebenar bergerak dari depot ke tapak.
7. Worker: kerja pada pakej mengikut DAG; hujan lebat menangguhkan tuangan konkrit (`WEATHER_RAIN`); bahan habis menangguhkan (`MATERIAL_SHORTAGE`).
8. Inspector: lulus atau tolak (`INSPECTION_FAILED` → kerja semula).
9. Bangunan siap → Citizen berpindah masuk.
10. Maintenance: jaga bangunan mengikut kehausan.

Kod sebab standard: `NO_FUNDS`, `MATERIAL_SHORTAGE`, `NO_WORKERS`, `WEATHER_RAIN`, `WEATHER_HEAT`, `CURING`, `EQUIPMENT_BUSY`, `INSPECTION_FAILED`, `PERMIT_PENDING`, `ROAD_BLOCKED`.

## 9. Peraturan pembangunan agent

- Tiada `Math.random()`; guna RNG berbenih bersama.
- Tiada panggilan rangkaian dalam logik agent.
- Setiap agent baharu mesti: ada rekod DB, ujian unit untuk keputusan utama, kod sebab, dan didaftar dalam jadual agent di atas.
- Menambah jenis agent tidak boleh memerlukan mengubah sistem sedia ada (daftar melalui registry modul).
