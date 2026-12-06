# REAL WORLD 365 — Architecture (ARCHITECTURE.md)

Mengandungi: System Architecture, Database Architecture, Simulation & Catch-up Design, Struktur repo, Pilihan teknologi.

---

## 1. System Architecture

```
                 ┌───────────────────────────── SERVER (Node.js + TypeScript) ─────────────────────────────┐
                 │                                                                                         │
  Browser        │   sim-core (pure TS, tiada I/O)             persistence                                 │
 ┌─────────┐ WS  │  ┌───────────────────────────────┐        ┌─────────────────────────┐                  │
 │ Three.js│◄───►│  │ Clock → Scheduler → Systems   │        │ Event log (append-only) │                  │
 │ Viewer  │ HTTP│  │ Weather │ Agents │ Construction│◄──────►│ Snapshots               │                  │
 │ + UI    │     │  │ Logistics │ Economy │ Planning │        │ SQLite (WAL)            │                  │
 └─────────┘     │  └───────────────────────────────┘        └─────────────────────────┘                  │
  (pemerhati)    │        ▲ Catch-up engine (offline)               ▲ auto-save / recovery                │
                 └─────────────────────────────────────────────────────────────────────────────────────────┘
```

Prinsip:
- **sim-core** ialah pustaka TypeScript tulen: tiada `Date.now()`, tiada `Math.random()`, tiada I/O. Input: state + dt + RNG berbenih. Output: state baharu + peristiwa. Ini membolehkan ujian, determinisme, replay dan catch-up.
- **server** membungkus sim-core: jam sebenar, WebSocket, persistence, auth.
- **client** hanya memaparkan. Ia menerima snapshot + delta dan menginterpolasi. Client tidak pernah memutuskan apa-apa tentang dunia kecuali permintaan override yang disahkan server.
- Semua kawalan pengguna (pause, speed, override) ialah **arahan ke server**, direkod dalam audit log.

### 1.1 Struktur repo

```
real-world-365/
├─ CLAUDE.md  ROADMAP.md  ARCHITECTURE.md  AGENTS.md  PROGRESS.md
├─ packages/
│  ├─ shared/      jenis (types), konstanta, protokol WebSocket
│  ├─ sim-core/    enjin simulasi tulen (sistem, agent, pembinaan, ekonomi)
│  ├─ server/      Node, ws, persistence, auth, catch-up runner
│  └─ client/      Vite + Three.js + panel UI (React untuk panel sahaja)
├─ tools/          benchmark, tuning ekonomi, penjana peta, skrip backup
└─ docs/           keputusan reka bentuk (ADR) ringkas
```

### 1.2 Sistem dalam sim-core (urutan tick)

1. TimeSystem: majukan jam, hari, musim.
2. WeatherSystem: cuaca berbenih.
3. PlanningSystem: institutional agents (Economy, Government, Architect) menilai keperluan, hanya apabila ada peristiwa atau pada selang jadual.
4. ConstructionSystem: kemas kini projek dan pakej kerja.
5. LogisticsSystem: pesanan, penghantaran, penugasan kenderaan.
6. AgentSystem: embodied agents (keperluan → keputusan → tindakan → gerakan).
7. EconomySystem: transaksi, gaji, harga.
8. MaintenanceSystem: kehausan dan pembaikan.
9. EventEmitter: kumpul delta untuk client dan log.

Corak: **ECS ringan** (cadangan `bitecs` atau tersuai dengan typed array) untuk entiti banyak (agent, kenderaan). Bangunan dan projek (bilangan kecil) boleh guna objek biasa. Tiada kerja berat setiap tick untuk entiti yang tiada perubahan; guna **event scheduling** (priority queue) untuk tugas dengan tempoh.

### 1.3 Protokol client–server

- `snapshot` penuh semasa sambung.
- `delta` berkala (contoh 5–10 Hz) untuk entiti dalam kawasan pandangan (interest management).
- Client meminta kawasan (viewport) supaya server hanya hantar entiti berkaitan.
- Perintah: `pause`, `resume`, `setSpeed`, `override.*` (auth wajib).

## 2. Masa & Catch-up Design

- 1 tick = 1 minit simulasi (boleh diubah dalam konfigurasi). Kelajuan = berapa tick per saat nyata.
- Masa simulasi ialah integer tick; tiada kebergantungan pada jam sistem.
- Setiap simpanan mencatat `sim_tick` dan `real_ts`.

**Algoritma catch-up apabila server bermula:**

1. `elapsed_real = now - last_real_ts`. Tukar kepada tick simulasi mengikut kelajuan terakhir (dihadkan oleh had catch-up).
2. Jika kecil (di bawah ambang): jalankan tick biasa dengan pantas, tanpa render.
3. Jika besar: **mod makro**, langkah kasar (contoh 15 minit atau 1 jam simulasi):
   - Agent diselesaikan peringkat abstrak (jadual + keperluan + tempoh tugas; tiada pathfinding).
   - Pembinaan: kemajuan = jam-pekerja yang tersedia, tertakluk pada bahan dan cuaca.
   - Ekonomi: aliran agregat; lejar tetap seimbang.
   - Cuaca: dijana daripada benih untuk tempoh tersebut.
4. Tulis snapshot, hasilkan **Catch-up Report** (peristiwa ringkasan yang dipaparkan dalam timeline).
5. Idempoten: peristiwa mempunyai ID menaik; tugas ditanda selesai sekali sahaja.

## 3. Database Architecture (SQLite WAL; skema serasi untuk Postgres)

Prinsip: **snapshot + event log**. Snapshot untuk pemulihan pantas; log untuk timeline, audit dan replay.

```sql
-- Meta dunia
CREATE TABLE world_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  seed INTEGER NOT NULL, tick_minutes INTEGER NOT NULL DEFAULT 1,
  sim_tick INTEGER NOT NULL, speed REAL NOT NULL, paused INTEGER NOT NULL,
  last_real_ts INTEGER NOT NULL, schema_version INTEGER NOT NULL
);

-- Pemulihan
CREATE TABLE snapshots (
  id INTEGER PRIMARY KEY, sim_tick INTEGER NOT NULL, real_ts INTEGER NOT NULL,
  blob BLOB NOT NULL              -- state termampat
);
CREATE TABLE events (            -- append-only
  id INTEGER PRIMARY KEY AUTOINCREMENT, sim_tick INTEGER NOT NULL,
  type TEXT NOT NULL, actor_id INTEGER, subject_id INTEGER,
  reason_code TEXT, payload TEXT  -- JSON
);
CREATE INDEX ix_events_tick ON events(sim_tick);
CREATE INDEX ix_events_actor ON events(actor_id, sim_tick);

-- Agent
CREATE TABLE agents (
  id INTEGER PRIMARY KEY, type TEXT NOT NULL, name TEXT,
  status TEXT NOT NULL, x REAL, y REAL, z REAL, home_id INTEGER, work_id INTEGER,
  needs TEXT,        -- JSON: lapar, tenaga, sosial, dll.
  schedule TEXT,     -- JSON
  current_task_id INTEGER, logic_lod INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE agent_tasks (
  id INTEGER PRIMARY KEY, agent_id INTEGER NOT NULL, kind TEXT NOT NULL,
  target_id INTEGER, state TEXT NOT NULL, start_tick INTEGER, due_tick INTEGER,
  priority REAL, blocked_reason TEXT
);
CREATE TABLE agent_memory (
  id INTEGER PRIMARY KEY, agent_id INTEGER NOT NULL, kind TEXT NOT NULL,
  subject_id INTEGER, sim_tick INTEGER, salience REAL, data TEXT
);

-- Dunia fizikal
CREATE TABLE lots (id INTEGER PRIMARY KEY, x REAL, y REAL, w REAL, h REAL, zone TEXT, owner_id INTEGER, building_id INTEGER);
CREATE TABLE road_nodes (id INTEGER PRIMARY KEY, x REAL, y REAL);
CREATE TABLE road_edges (id INTEGER PRIMARY KEY, a INTEGER, b INTEGER, length REAL, lanes INTEGER, speed REAL);
CREATE TABLE buildings (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL, lot_id INTEGER, state TEXT NOT NULL,
  progress REAL NOT NULL DEFAULT 0, condition REAL NOT NULL DEFAULT 1, capacity INTEGER, owner_id INTEGER
);
CREATE TABLE vehicles (id INTEGER PRIMARY KEY, kind TEXT, x REAL, y REAL, driver_id INTEGER, task_id INTEGER, load TEXT);

-- Pembinaan
CREATE TABLE construction_projects (
  id INTEGER PRIMARY KEY, building_id INTEGER NOT NULL, contractor_id INTEGER,
  state TEXT NOT NULL, budget REAL, start_tick INTEGER, end_tick INTEGER
);
CREATE TABLE work_packages (                -- nod DAG
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, kind TEXT NOT NULL,
  labor_hours REAL, done_hours REAL DEFAULT 0, state TEXT NOT NULL,
  weather_rule TEXT, blocked_reason TEXT, curing_until_tick INTEGER
);
CREATE TABLE work_package_deps (package_id INTEGER, depends_on INTEGER, PRIMARY KEY(package_id, depends_on));
CREATE TABLE bom_lines (package_id INTEGER, material TEXT, qty_needed REAL, qty_delivered REAL DEFAULT 0);

-- Ekonomi
CREATE TABLE businesses (id INTEGER PRIMARY KEY, kind TEXT, owner_id INTEGER, building_id INTEGER, cash REAL, state TEXT);
CREATE TABLE inventory (owner_id INTEGER, location_id INTEGER, item TEXT, qty REAL, PRIMARY KEY(owner_id, location_id, item));
CREATE TABLE ledger (                        -- lejar berganda; jumlah debit = jumlah kredit
  id INTEGER PRIMARY KEY AUTOINCREMENT, sim_tick INTEGER, debit_acct INTEGER, credit_acct INTEGER,
  amount REAL NOT NULL, memo TEXT
);
CREATE TABLE prices (item TEXT, sim_tick INTEGER, price REAL, PRIMARY KEY(item, sim_tick));

-- Persekitaran & audit
CREATE TABLE weather_log (sim_tick INTEGER PRIMARY KEY, condition TEXT, temp REAL, rain REAL);
CREATE TABLE audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, real_ts INTEGER, actor TEXT, action TEXT, payload TEXT);
CREATE TABLE timelapse_keyframes (building_id INTEGER, sim_tick INTEGER, stage TEXT, progress REAL, PRIMARY KEY(building_id, sim_tick));
```

Polisi:
- Snapshot: setiap 1 hari simulasi atau 10 minit nyata (mana yang dahulu), simpan N terkini.
- Event log: arkib/mampat peristiwa lama (contoh lebih 1 tahun simulasi) kepada ringkasan.
- Tulisan dibatch dalam transaksi tunggal. Pemulihan = snapshot terkini + main semula peristiwa selepasnya.
- Migrasi skema berversi (`schema_version`).

## 4. Pilihan Teknologi (verdict)

| Komponen | Keputusan | Sebab |
|---|---|---|
| 3D | **Three.js** (terus) | Kawalan penuh instancing/LOD |
| Frontend | Vite + TypeScript; React untuk panel sahaja | Canvas tidak melalui React |
| Backend | **Node.js + TypeScript** | Satu bahasa seluruh repo |
| Realtime | `ws` WebSocket | Ringan |
| ECS/data | `bitecs` atau tersuai | Prestasi entiti banyak |
| DB | **SQLite (better-sqlite3, WAL)** | Percuma, tiada server berasingan; Postgres hanya jika perlu |
| Pathfinding | A* pada graf jalan + grid | Cukup untuk bandar; Recast ditangguh |
| Logik tahap tinggi | XState (projek, perniagaan) | Bukan setiap agent |
| Physics | Ditangguh | Tidak perlu di server |
| Aset | Prosedural low-poly + CC0 | Blender kemudian |
| Ujian | Vitest + ujian determinisme + benchmark | Setiap fasa diuji |

Semua versi pustaka dan terma free tier **mesti disahkan** pada Fasa 1 sebelum dikunci.

## 5. Prestasi & LOD

- **Visual LOD:** model terperinci dekat, instancing untuk jauh, kad bayang dimatikan jauh.
- **Logic LOD:** L0 penuh (dekat kamera, animasi), L1 aktif (logik penuh, tanpa animasi), L2 abstrak (tahap tugas, dikejutkan oleh peristiwa). Agent tidak berhenti; hanya ketepatan berkurang.
- Object pooling untuk mesh dan zarah. Tiada alokasi dalam gelung tick panas.
- Interest management: server hanya hantar delta untuk kawasan pandangan.

## 6. Keselamatan

- Auth pemilik untuk semua perintah override. Rate-limit. Audit log tidak boleh disunting.
- Tiada rahsia dalam repo; guna pemboleh ubah persekitaran.
- Tiada sambungan keluar ke API AI pada runtime (disahkan oleh ujian dan semakan kebergantungan).
