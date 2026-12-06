/* eslint-disable @typescript-eslint/no-explicit-any */
// Auto-story: builds a short episode script (Studio DSL) from what REALLY happened in the sim on a given day.
// Pure templates + seeded RNG: zero AI, zero cost, deterministic per (seed, day). Casual Malaysian Malay on purpose.

const FEM = ["Aminah", "Nurul", "Farah", "Aisyah", "Izzah", "Syafiqah", "Liyana", "Mei Ling", "Priya", "Hanis"];
const MAL = ["Ali", "Hafiz", "Amir", "Zul", "Faiz", "Danish", "Azim", "Ikmal", "Kumar", "Wei Jie", "Arjun", "Haikal"];
const OLD = ["Pak Hassan", "Mak Cik Kiah", "Uncle Tan", "Pak Cik Samad", "Auntie Lim", "Tok Wan"];
const KID = ["Adik", "Aiman", "Irfan", "Mia", "Qila"];

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function dayFacts(world: any, day: number) {
  const f: any = { day, moveIn: [] as number[], pass: [] as number[], fail: [] as number[], rainBlock: 0, short: 0, nofunds: 0, delivered: 0, immig: 0, approved: [] as number[], done: [] as string[], deferred: 0 };
  for (const e of world.events) { if (Math.floor(e.tick / 1440) !== day) continue;
    if (e.type === "MOVE_IN") f.moveIn.push(e.site); else if (e.type === "INSPECTION_PASS") f.pass.push(e.site); else if (e.type === "INSPECTION_FAIL") f.fail.push(e.site);
    else if (e.type === "PKG_BLOCKED") { if (e.reason === "WEATHER_RAIN") f.rainBlock++; else if (e.reason === "MATERIAL_SHORTAGE") f.short++; else if (e.reason === "NO_FUNDS") f.nofunds++; }
    else if (e.type === "DELIVERED") f.delivered++; else if (e.type === "IMMIGRANTS") f.immig += e.n ?? 0; else if (e.type === "PROJECT_APPROVED") f.approved.push(e.site); else if (e.type === "PKG_DONE") f.done.push(e.a); else if (e.type === "PROJECT_DEFERRED") f.deferred++; }
  return f;
}

type L = [string, string]; // [speaker token A/B/C, text]
const MORNING_OK: L[][] = [
  [["A", "Weh {B}, awal kau hari ni. Tak tidur ke?"], ["B", "Tidur la. Mak aku kejut pukul enam, kacau betul."], ["A", "Hahaha padan muka. Jom breakfast, aku lapar gila."]],
  [["A", "Pagi {B}! Dah makan?"], ["B", "Belum lagi. Tengah fikir nak nasi lemak ke roti canai."], ["A", "Nasi lemak la. Tak pernah salah."]],
  [["A", "{B}, cuaca hari ni sedap kan? Tak panas sangat."], ["B", "A'ah. Elok la jalan-jalan kejap sebelum masuk kerja."], ["A", "Jom, aku belanja teh tarik."]],
];
const MORNING_RAIN: L[][] = [
  [["A", "Alamak, hujan lagi. Basah kuyup aku sampai sini."], ["B", "Aku pun. Kereta pun tak sempat parking elok."], ["A", "Nak buat macam mana. Jom lepak kejap sampai reda."]],
  [["A", "{B}, kau bawa payung tak?"], ["B", "Tak. Aku ingat cerah tadi, last-last lencun."], ["A", "Hahaha. Nah, berkongsi la dengan aku."]],
];
const FRIDAY: L[] = [["B", "Hari ni Jumaat kan? Nanti kita solat sekali eh."], ["A", "Boleh. Jangan lambat macam minggu lepas."]];
const FACT: Record<string, L[][]> = {
  movein: [
    [["A", "Weh, rumah baru kat sini dah siap. Ada keluarga pindah masuk hari ni."], ["B", "Cepat gak eh. Rasa baru je hari tu tapak kosong."], ["A", "Itu la. Harap jiran baru ni peramah."], ["B", "Nanti aku bawa kuih sikit, ucap selamat datang."]],
    [["A", "Tengok tu, lori pindah rumah dah sampai."], ["B", "Wah, dah ada orang duduk rupanya. Meriah sikit kawasan kita."], ["A", "Meriah tapi parking makin susah la lepas ni."], ["B", "Hahaha tu betul."]],
  ],
  pass: [
    [["A", "Rumah tu lulus pemeriksaan hari ni, bro. Takde masalah."], ["B", "Alhamdulillah. Penat budak-budak tapak tu kerja."], ["A", "Esok boleh la bagi kunci kat tuan rumah."]],
    [["A", "Pemeriksa dah datang tengok rumah tu. Dia senyum je."], ["B", "Senyum maksudnya lulus la tu."], ["A", "Memang lulus pun. Lega aku."]],
  ],
  fail: [
    [["A", "Alamak, pemeriksa tak lulus rumah tu."], ["B", "Hah? Apa pasal pulak?"], ["A", "Ada benda kena betulkan. Terpaksa buat kerja semula."], ["B", "Sakit hati betul. Mesti bos bising malam ni."]],
    [["A", "Kena reject la rumah tu. Dia suruh baiki balik."], ["B", "Eh, padahal aku dah check dua kali."], ["A", "Takpe la, buat elok-elok kali ni."]],
  ],
  rain: [
    [["A", "Hujan macam ni memang tak boleh sambung kerja la."], ["B", "Aku dah cakap tadi, langit gelap semacam. Simen basah habis rosak."], ["A", "Takpe, rehat dulu. Minum teh tarik jom."]],
    [["A", "Bos suruh stop kerja luar. Bahaya licin."], ["B", "Betul la tu. Nanti ada yang jatuh, lagi susah."], ["A", "Kita lepak bawah khemah je la sampai reda."]],
  ],
  short: [
    [["A", "Simen belum sampai lagi ke? Dah dekat tengah hari ni."], ["B", "Lori tersangkut kot. Aku dah call tiga kali."], ["A", "Macam ni la kalau supplier lambat. Budak tapak duduk melepak je."]],
    [["A", "Stok bahan dah habis, kerja tergendala."], ["B", "Dah order tapi belum masuk lagi. Tunggu je la."], ["A", "Harap petang ni sampai."]],
  ],
  nofunds: [
    [["A", "Bos cakap duit projek tak cukup minggu ni."], ["B", "Serius? Habis gaji kita macam mana?"], ["A", "Tunggu bayaran masuk dulu. Jangan panik, belum lagi."]],
  ],
  delivered: [
    [["A", "Tu lori dah sampai. Akhirnya!"], ["B", "Lega. Boleh sambung kerja petang ni."], ["A", "Cepat unload, jangan buang masa."]],
  ],
  immig: [
    [["A", "Perasan tak, makin ramai muka baru kat kawasan kita?"], ["B", "Perasan! Semalam kedai makan penuh sampai takde tempat duduk."], ["A", "Bagus la, bandar makin hidup. Cuma harap rumah cukup."]],
    [["A", "Jiran baru semua datang dari mana-mana je kan."], ["B", "Ada yang kerja kat tapak, ada yang buka kedai."], ["A", "Asalkan aman, aku okey je."]],
  ],
  approved: [
    [["A", "Aku dengar ada projek rumah baru kat lot hujung sana."], ["B", "Ye ke? Bagus la, kerja pun bertambah."], ["A", "Harap-harap gaji naik sekali, hehe."]],
  ],
  done: [
    [["A", "Peringkat {K} dah siap. Lepas ni sambung bahagian lain pulak."], ["B", "Cepat gak progress. Tapi kena tunggu semua kering dulu."], ["A", "Takpe, janji siap elok."]],
  ],
  defer: [
    [["A", "Kerajaan tangguh projek baru. Katanya dana tak cukup."], ["B", "Aduh. Padahal ramai nak rumah."], ["A", "Sabar la, nanti ada rezeki."]],
  ],
};
const LIFE: L[][] = [
  [["A", "Lunch apa hari ni? Aku dah muak nasi ayam."], ["B", "Jom nasi campur. Ada ikan masin yang aku suka."], ["A", "Boleh. Tapi kau belanja, minggu lepas aku dah belanja."]],
  [["A", "Kau tengok tak game semalam?"], ["B", "Tengok! Gila punya last minute."], ["A", "Tu la, tidur pukul tiga aku."]],
  [["A", "Hujung bulan dah dekat, duit mula nipis."], ["B", "Same la. Kena kurangkan beli kopi mahal."], ["A", "Hahaha kopi kampung pun sedap."]],
];
const FEST: Record<string, L[]> = {
  raya: [["A", "Selamat Hari Raya! Maaf zahir batin eh."], ["B", "Sama-sama. Jom ke rumah Pak Hassan, rendang dia sedap gila."]],
  merdeka: [["A", "Merdeka! Tengok bendera meriah satu bandar."], ["B", "Bangga la. Jom ambil gambar bawah bendera besar tu."]],
  cny: [["A", "Gong xi fa cai! Mana ang pao aku?"], ["B", "Nanti la, belum gaji."]],
};
const END: L[][] = [
  [["A", "Penat hari ni, tapi best. Banyak benda jadi."], ["B", "Betul. Esok tengok pulak apa cerita."]],
  [["A", "Bandar kita ni tak pernah sunyi kan?"], ["B", "Tu la. Ada je cerita. Esok lepak lagi?"]],
  [["A", "Aku balik dulu. Mak dah bising suruh makan."], ["B", "Hahaha pergi la. Jumpa esok."]],
];

export function genStory(world: any, day: number, seed: number, getLots: any): string {
  const R = rng(seed * 7919 + day * 104729 + 13), pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
  const f = dayFacts(world, day), dow = day % 7, dc = day % 30, nAg = Math.max(1, world.agents.active);
  const kinds = ["perempuan", "lelaki", "perempuan", "lelaki", "tua", "budak"], used = new Set<string>(), cast: { name: string; kind: string }[] = [];
  const poolOf: Record<string, string[]> = { perempuan: FEM, lelaki: MAL, tua: OLD, budak: KID };
  for (let k = 0; k < 4; k++) { const kind = k === 0 ? "perempuan" : k === 1 ? "lelaki" : k === 2 ? pick(["lelaki", "perempuan", "tua"]) : pick(["tua", "budak", "perempuan"]); let name = pick(poolOf[kind]); let g = 0; while (used.has(name) && g++ < 20) name = pick(poolOf[kind]); used.add(name); cast.push({ name, kind }); }
  void kinds; void nAg;
  const names = cast.map(c => c.name);
  const siteLoc = (id: number) => { const s = world.sites.find((q: any) => q.id === id); return s ? `xy ${Math.round(s.lot.x)},${Math.round(s.lot.y + 14)}` : "taman"; };
  const say = (lines: L[], A: number, B: number, C: number, extra: Record<string, string> = {}) => lines.flatMap(([w, t], li) => { const mv = li === 1 ? [`> ${names[C]} ${R() < 0.35 ? "lari" : "jalan"} ke ${names[A]}`] : []; return [[w, t] as L, ...mv.map(m => ["", m] as L)]; }).map(([w, t]) => { if (w === "") return t; const who = w === "A" ? names[A] : w === "B" ? names[B] : names[C]; const txt = t.replace("{B}", names[B]).replace("{A}", names[A]).replace(/\{K\}/g, extra.K ?? "asas"); return `${who}: ${txt}`; }).join("\n");
  const PKN: Record<string, string> = { CLEAR: "bersih tanah", EXCAVATE: "korek tanah", FOUNDATION: "asas", STRUCTURE: "struktur", WALLS: "dinding", ROOF: "bumbung", MEP: "paip dan wayar", FINISH: "kemasan" };
  const sc: string[] = []; let title = "Hari Biasa di Bandar";
  const festNow = dc < 3 ? "raya" : dc >= 10 && dc < 12 ? "merdeka" : dc >= 20 && dc < 23 ? "cny" : "";
  const rainy = day === world.clock.day && world.weather.cond >= 2;
  // morning
  { const lines = rainy ? pick(MORNING_RAIN) : pick(MORNING_OK); let txt = say(lines, 0, 1, 2); if (dow === 4) txt += "\n" + say(FRIDAY, 0, 1, 2);
    if (festNow) txt = say(FEST[festNow], 0, 1, 2); sc.push(`[masa 08:00 | di ${dow >= 5 ? "pasar" : "taman"} | kamera dekat${rainy ? " | cuaca hujan" : ""}]\n${txt}`); }
  // fact scenes
  const fs: { w: number; loc: string; cam: string; wx?: string; lines: L[]; title: string; extra?: Record<string, string> }[] = [];
  if (f.fail.length) fs.push({ w: 9, loc: siteLoc(f.fail[0]), cam: "sederhana", lines: pick(FACT.fail), title: `Rumah #${f.fail[0]} Gagal Pemeriksaan` });
  if (f.pass.length) fs.push({ w: 8, loc: siteLoc(f.pass[0]), cam: "sederhana", lines: pick(FACT.pass), title: `Rumah #${f.pass[0]} Lulus` });
  if (f.moveIn.length) fs.push({ w: 9, loc: siteLoc(f.moveIn[0]), cam: "dekat", lines: pick(FACT.movein), title: `Keluarga Baru Pindah Masuk` });
  if (f.rainBlock) fs.push({ w: 7, loc: "tapak", cam: "sederhana", wx: "hujan", lines: pick(FACT.rain), title: "Hujan Tak Mahu Berhenti" });
  if (f.short) fs.push({ w: 6, loc: "tapak", cam: "sederhana", lines: pick(FACT.short), title: "Bahan Lambat Sampai" });
  if (f.nofunds) fs.push({ w: 6, loc: "tapak", cam: "dekat", lines: pick(FACT.nofunds), title: "Duit Projek Tak Cukup" });
  if (f.immig) fs.push({ w: 5, loc: "pasar", cam: "sederhana", lines: pick(FACT.immig), title: "Makin Ramai Muka Baru" });
  if (f.approved.length) fs.push({ w: 5, loc: "surau", cam: "dekat", lines: pick(FACT.approved), title: "Projek Rumah Baru" });
  if (f.done.length) fs.push({ w: 4, loc: "tapak", cam: "dekat", lines: pick(FACT.done), title: `Peringkat ${PKN[f.done[0]] ?? "baru"} Siap`, extra: { K: PKN[f.done[0]] ?? "kerja" } });
  if (f.delivered) fs.push({ w: 3, loc: "tapak", cam: "jauh", lines: pick(FACT.delivered), title: "Lori Bahan Sampai" });
  if (f.deferred) fs.push({ w: 3, loc: "surau", cam: "dekat", lines: pick(FACT.defer), title: "Projek Ditangguh" });
  fs.sort((a, b) => b.w - a.w + (R() - 0.5) * 2); const chosen = fs.slice(0, 3); if (chosen.length) title = chosen[0].title; else if (festNow) title = festNow === "raya" ? "Suasana Raya" : festNow === "merdeka" ? "Hari Kebangsaan" : "Tahun Baru Cina";
  const times = ["10:30", "14:30", "17:30"]; if (!chosen.length) chosen.push({ w: 0, loc: pick(["pasar", "taman", "padang"]), cam: "sederhana", lines: pick(LIFE), title: "" });
  chosen.forEach((c, i) => { const A = i % 2 === 0 ? 0 : 1, B = i % 2 === 0 ? 1 : 2, C = 3; sc.push(`[masa ${times[i]} | di ${c.loc} | kamera ${c.cam}${c.wx ? " | cuaca " + c.wx : ""}]\n${say(c.lines, A, B, C, c.extra)}`); });
  if (chosen.length < 2) { const used1 = chosen[0].lines; const alt = LIFE.filter(x => x !== used1); sc.splice(2, 0, `[masa 15:30 | di ${pick(["taman", "padang"])} | kamera sederhana]\n${say(pick(alt), 2, 3, 0)}`); }
  sc.push(`[masa 20:15 | di ${pick(["surau", "taman"])} | kamera jauh | cuaca cerah]\n${say(pick(END), 1, 0, 2)}`);
  return `tajuk: Episod ${day + 1} — ${title}\nwatak: ${cast.map(c => `${c.name}=${c.kind}`).join(", ")}\n${sc.join("\n")}`;
}

export function aiPrompt(world: any, day: number): string {
  const f = dayFacts(world, day);
  return `Tulis skrip video TikTok pendek (45-60 saat) dalam Bahasa Melayu santai Malaysia (bunyi orang betul bercakap: "weh", "kot", "la", "gila", campur sikit English, ayat pendek, jangan formal/jangan bunyi AI). Berdasarkan fakta bandar simulasi hari ke-${day + 1}:\n${JSON.stringify(f)}\n\nFormat WAJIB (tiada teks lain):\ntajuk: Episod ${day + 1} — <tajuk menarik>\nwatak: Nama=perempuan/lelaki/tua/budak, ... (3-4 watak)\n[masa HH:MM | di taman/pasar/surau/klinik/sekolah/padang/tapak/kenduri | kamera dekat/sederhana/jauh/atas | cuaca hujan/cerah]\nNama: dialog (satu ayat pendek)\n> Nama jalan ke pasar   (baris pilihan: watak berjalan; boleh juga: lari, atau jalan ke Nama lain)\nGunakan 4-6 adegan, setiap satu 3-5 baris dialog, ada konflik kecil dan hujung yang buat orang nak tonton episod seterusnya.`;
}
