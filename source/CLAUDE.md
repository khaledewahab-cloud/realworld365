# CLAUDE.md — REAL WORLD 365

Baca fail ini dahulu pada setiap sesi. Kemudian baca `ARCHITECTURE.md`, `AGENTS.md`, `ROADMAP.md` dan `PROGRESS.md`.

## Apa projek ini

Simulasi dunia hidup 3D yang berjalan sendiri 24/7. **Bukan game**: tiada misi, level, reward atau menang/kalah. Pemilik memerhati, merancang dan boleh override. Semua aktiviti dijalankan oleh autonomous agent berasaskan kod.

## Peraturan wajib

| ID | Peraturan |
|---|---|
| R01 | Jangan gunakan paid AI API |
| R02 | Jangan gunakan external LLM untuk operasi dunia |
| R03 | Jangan aktifkan perkhidmatan berbayar tanpa kebenaran pemilik |
| R04 | Semua agent mesti berfungsi secara autonomi |
| R05 | Semua perkembangan mesti disimpan |
| R06 | Jangan bina animasi palsu tanpa logik simulasi |
| R07 | Semua aktiviti mesti ada sebab dan hasil (kod sebab direkod) |
| R08 | Semua proses pembinaan mesti boleh dilihat |
| R09 | Sistem mesti modular dan mudah dikembangkan |
| R10 | Jangan rosakkan fungsi sedia ada |
| R11 | Minimumkan penggunaan CPU, RAM dan storage |
| R12 | Dunia mesti boleh dipulihkan selepas server restart |
| R13 | Utamakan kos operasi RM0 |
| R14 | Dokumentasikan semua fungsi dalam CLAUDE.md dan dokumen berkaitan |
| R15 | Setiap fasa mesti diuji sebelum fasa berikutnya |

Claude digunakan **hanya untuk pembangunan**. Sistem yang siap mesti berjalan tanpa Claude, AI API atau token.

## Peraturan kod (teras simulasi)

- `packages/sim-core` ialah TypeScript tulen: **dilarang** `Date.now()`, `Math.random()`, akses fail, rangkaian, atau DOM. Guna jam simulasi dan RNG berbenih daripada `shared`.
- Simulasi mesti **deterministik**: benih dan input sama menghasilkan state sama. Ada ujian untuk ini; jangan lemahkannya.
- Server ialah sumber kebenaran. Client tidak membuat keputusan dunia.
- Tiada alokasi objek dalam gelung tick panas. Guna typed array, object pooling, instancing.
- Tiada kebergantungan baharu tanpa semak: percuma, open-source, aktif, saiz munasabah. Catat dalam `docs/` jika menambah.
- Tiada panggilan ke API AI di mana-mana dalam kod runtime.
- Nama pemboleh ubah dan kod dalam Bahasa Inggeris; komen dan dokumen boleh dalam Bahasa Melayu.

## Aliran kerja setiap sesi

1. Baca `PROGRESS.md` untuk status dan tugas seterusnya.
2. **Semak source code sedia ada** sebelum mengubah apa-apa. Jangan buang atau ubah fungsi yang sudah berfungsi (R10).
3. Kerjakan satu fasa/tugas pada satu masa, mengikut `ROADMAP.md`.
4. Tulis ujian bersama kod. Jalankan semua ujian. Buktikan fungsi benar-benar beroperasi; bukan mockup atau demo palsu.
5. Kemas kini `PROGRESS.md` (status, keputusan, masalah) dan dokumen yang terjejas.
6. Jangan mula fasa baharu sebelum kriteria "Selesai bila" fasa semasa lulus.
7. Jangan deploy atau aktifkan perkhidmatan berbayar tanpa kebenaran pemilik.

## Arahan (isi semasa Fasa 1)

```
install : npm install
test    : npm test            (vitest: determinisme, pembinaan, kewangan, kesucian sim-core)
types   : npm run typecheck
bench   : npm run bench
build   : npm run build:web   (hasil: dist/index.html, satu fail, Three.js dari CDN)
```

## Struktur

Lihat `ARCHITECTURE.md` bahagian 1.1.

## Kos & prestasi

- Sasaran runtime: 0 token, kos RM0 jika boleh.
- Bajet prestasi dalam `ROADMAP.md` bahagian 5. Tick melebihi bajet = pepijat.
- Hosting percuma 24/7 tidak dijamin; catch-up engine mesti sentiasa berfungsi.

## Bila perlu bertanya kepada pemilik

Tanya hanya untuk: kos/bayaran, perubahan skop besar, kehilangan data, atau keputusan terbuka dalam `ROADMAP.md` bahagian 6 yang dibantah. Selainnya, teruskan dan catat keputusan dalam `PROGRESS.md`.
