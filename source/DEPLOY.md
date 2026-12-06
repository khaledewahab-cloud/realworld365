# Hidupkan REAL WORLD 365 secara 24/7 (RM0)

Server = 1 proses Node tanpa dependency tambahan. Ia memegang jam dunia (seed + epoch di `data/state.json`), menjalankan simulasi headless, dan menghidangkan paparan 3D. Setiap pelayar yang buka akan ikut jam server yang sama.

## Cara A — PC / Raspberry Pi sendiri (paling mudah, RM0)
1. Pasang Node 22. `npm install && npm run build:web && npm start`
2. Buka http://localhost:8080
3. Akses dari luar: pasang Cloudflare Tunnel (akaun Cloudflare percuma): `cloudflared tunnel --url http://localhost:8080`

## Cara B — Host awan percuma (perlu anda daftar)
Mana-mana host yang boleh jalankan Docker + volume kekal: guna `Dockerfile` (port 8080, simpan `/data`). Syarat tier percuma berubah-ubah — semak sendiri sebelum daftar; pastikan TIDAK minta kad kredit/ auto-upgrade.

## API
`/api/state` (seed, tick, rate) · `/api/stats` (penduduk, rumah, perbendaharaan, hash determinisme, kos RM0, token AI 0) · `/healthz`

Env: `PORT`, `DATA_DIR`, `TICKS_PER_SEC` (lalai 1 = 1 hari simulasi / 24 min).
Reset dunia: padam `data/state.json`.
