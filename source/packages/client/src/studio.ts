/* eslint-disable @typescript-eslint/no-explicit-any */
// Studio Cerita: write a short script, the cast act it out in the town with speech bubbles, subtitles and browser TTS
// voices (zero AI cost). Portrait 9:16 frame for TikTok; records the current tab (with audio) via MediaRecorder.
import { genStory, aiPrompt } from "./story";
declare const THREE: any;

const SAMPLE = `watak: Aminah=perempuan, Ali=lelaki, Pak Hassan=tua, Adik=budak
[masa 07:30 | di taman | kamera sederhana]
Aminah: Weh Ali! Awal gila kau lepak sini hari ni.
Ali: Eh Minah. Aku nak jogging kejap, lepas ni kena masuk kerja.
> Adik lari ke Aminah
Adik: Kak Minah! Tengok langit tu, gelap dah. Nak hujan ni!
Aminah: Alamak, kena cabut cepat ni.
> Aminah jalan ke pasar
[masa 13:00 | di pasar | kamera sederhana | cuaca hujan]
Pak Hassan: Hujan lebat pulak dah. Mari-mari, berteduh sini!
> Aminah jalan ke Pak Hassan
Aminah: Terima kasih Pak Hassan. Fuh, basah habis baju saya.
Ali: Hujan pun orang tetap ramai. Bandar ni memang best lah.
Adik: Pak Hassan, ada kuih tak? Adik lapar.
Pak Hassan: Ada, ada. Nah, ambik satu. Jangan habiskan semua tau.
[masa 19:20 | di surau | kamera jauh | cuaca cerah]
> Ali jalan ke Pak Hassan
Pak Hassan: Ingat ye, rezeki ni datang bila kita tolong orang. Dah, jom balik, nak maghrib dah.
Adik: Okey Pak Hassan! Esok jumpa lagi!`;

export function initStudio(X: any) {
  const { world, P, getLots, SITE, view, setSpeed, resize, canvas, camera, renderer } = X;
  const DEST: Record<string, number[]> = { taman: [372, 200], pasar: [372, 125], surau: [372, 36], klinik: [28, 379], sekolah: [28, 207], padang: [28, 222], tapak: [SITE.x, SITE.y - 16], kenduri: [326, 36] };
  const st: any = { active: false, cast: new Map<number, any>(), playing: false };
  const css = document.createElement("style"); css.textContent = `#studio{position:fixed;inset:0;z-index:20;background:rgba(5,8,14,.94);color:#e8eef8;font:13px system-ui;display:none;padding:16px;overflow:auto}#studio textarea{width:100%;height:46vh;background:#0e1522;color:#e8eef8;border:1px solid #2c3a52;border-radius:8px;padding:10px;font:13px/1.5 ui-monospace,Menlo,monospace}#studio h2{margin:0 0 6px}#studio small{color:#8a96a8}
body.studio .hud,body.studio #cctv{display:none!important}#stitle{position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);z-index:9;display:none;max-width:min(84vw,400px);text-align:center;color:#fff;font:800 28px/1.25 system-ui;text-shadow:0 0 6px #000,0 3px 3px #000;pointer-events:none}#sbub{position:fixed;display:none;z-index:8;max-width:230px;padding:6px 10px;border-radius:12px;background:#fff;color:#111;font:600 13px/1.35 system-ui;pointer-events:none;transform:translate(-50%,-100%);box-shadow:0 3px 10px rgba(0,0,0,.4)}#sbub b{display:block;font-size:11px;color:#2a6fdb}
#ssub{position:fixed;left:50%;bottom:12%;transform:translateX(-50%);z-index:8;display:none;max-width:min(84vw,380px);text-align:center;color:#fff;font:700 20px/1.3 system-ui;text-shadow:0 0 4px #000,0 0 8px #000,0 2px 2px #000;pointer-events:none}`; document.head.appendChild(css);
  const ui = document.createElement("div"); ui.id = "studio"; ui.innerHTML = `<h2>🎬 Studio Cerita</h2><small>Tulis cerita: baris <b>watak:</b> di atas (nama=perempuan/lelaki/tua/budak), kemudian adegan <b>[masa 07:30 | di taman | kamera dekat | cuaca hujan]</b> diikuti dialog <b>Nama: ayat</b> dan gerakan <b>&gt; Ali jalan ke Aminah</b> (jalan/lari ke nama atau lokasi). Tulis macam orang bercakap — aku/kau, lah, kan, tak, dah, weh. Lokasi: taman, pasar, surau, klinik, sekolah, padang, tapak, kenduri, rumah N. Kamera: dekat, sederhana, jauh, atas.</small><textarea id="sscript" spellcheck="false"></textarea>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center"><span>Hari</span><input id="sDay" type="number" min="1" value="1" style="width:64px;background:#0e1522;color:#e8eef8;border:1px solid #2c3a52;border-radius:6px;padding:4px"><button id="sGen">🎲 Cerita auto daripada kejadian hari ni</button><button id="sAI">📋 Salin untuk AI</button><button id="sPlay">▶ Main cerita</button><button id="sRec">⏺ Rakam (tab + suara)</button><button id="sClose">✖ Tutup</button><span id="sMsg" style="color:#ffb020;align-self:center"></span></div>
<textarea id="sprompt" readonly style="display:none;height:120px;margin-top:8px"></textarea><p><small>Cerita auto dijana daripada kejadian sebenar dalam simulasi pada hari itu (rumah siap, hujan, bahan lambat, penduduk baru…), tanpa AI. Mahu skrip lebih kreatif? Tekan <b>Salin untuk AI</b>, tampal ke Claude atau ChatGPT, lalu tampal balik hasilnya di sini.</small></p><p><small>Rakam: Chrome akan tanya — pilih <b>tab ini</b> dan tandakan <b>kongsi audio tab</b> supaya suara watak masuk dalam video (.webm; boleh tukar ke .mp4 dalam CapCut sebelum muat naik ke TikTok). Suara dijana oleh pelayar anda (Bahasa Melayu jika ada), kos RM0. Esc untuk berhenti.</small></p>`; document.body.appendChild(ui);
  const ttl = document.createElement("div"); ttl.id = "stitle"; document.body.appendChild(ttl); const bub = document.createElement("div"); bub.id = "sbub"; document.body.appendChild(bub); const sub = document.createElement("div"); sub.id = "ssub"; document.body.appendChild(sub);
  const ta = ui.querySelector("#sscript") as HTMLTextAreaElement; try { ta.value = localStorage.getItem("rw.story") || SAMPLE; } catch { ta.value = SAMPLE; }
  const $ = (s: string) => ui.querySelector(s) as HTMLElement;
  const btn = document.createElement("button"); btn.id = "studioBtn"; btn.textContent = "🎬 Cerita"; btn.onclick = () => { ui.style.display = "block"; }; document.getElementById("top")?.appendChild(btn);

  interface Line { who: string; text: string; act?: { verb: string; tgt: string } } interface Scene { min: number; loc: number[]; cam: string; wx: string; lines: Line[] }
  function parse(src: string) {
    const cast: { name: string; kind: string }[] = [], scenes: Scene[] = []; let cur: Scene | null = null, title = "";
    for (const raw of src.split("\n")) { const l = raw.trim(); if (!l) continue;
      if (/^tajuk\s*:/i.test(l)) { title = l.replace(/^tajuk\s*:/i, "").trim(); continue; }
      if (/^watak\s*:/i.test(l)) { for (const p of l.replace(/^watak\s*:/i, "").split(",")) { const [n, k] = p.split("="); if (n.trim()) cast.push({ name: n.trim(), kind: (k ?? "lelaki").trim().toLowerCase() }); } continue; }
      if (l.startsWith("[")) { const parts = l.replace(/^\[|\]$/g, "").split("|").map(s => s.trim().toLowerCase()); const sc: Scene = { min: 540, loc: DEST.taman, cam: "sederhana", wx: "", lines: [] };
        for (const p of parts) { let m; if ((m = p.match(/^masa\s+(\d{1,2}):(\d{2})/))) sc.min = +m[1] * 60 + +m[2]; else if ((m = p.match(/^di\s+xy\s+(-?\d+)\s*,\s*(-?\d+)/))) sc.loc = [+m[1], +m[2]]; else if ((m = p.match(/^di\s+(\w+)\s*(\d+)?/))) { if (m[1] === "rumah") { const L = getLots().filter((q: any) => q.kind === "house"); const q = L[((+m[2] || 1) - 1 + L.length) % L.length]; sc.loc = [q.x, q.y + q.d / 2 + 3]; } else if (DEST[m[1]]) sc.loc = DEST[m[1]]; } else if ((m = p.match(/^kamera\s+(\w+)/))) sc.cam = m[1]; else if ((m = p.match(/^cuaca\s+(\w+)/))) sc.wx = m[1]; }
        cur = sc; scenes.push(sc); continue; }
      if (l.startsWith(">") && cur) { const m = l.slice(1).trim().match(/^(.+?)\s+(jalan|lari|pergi|ke)\s+(?:ke\s+)?(.+)$/i); if (m) cur.lines.push({ who: m[1].trim(), text: "", act: { verb: m[2].toLowerCase() === "lari" ? "lari" : "jalan", tgt: m[3].trim() } }); continue; }
      const i = l.indexOf(":"); if (i > 0 && cur) cur.lines.push({ who: l.slice(0, i).trim(), text: l.slice(i + 1).trim() }); }
    return { cast, scenes, title };
  }
  const pitchOf: Record<string, [number, number]> = { perempuan: [1.35, 1.0], lelaki: [0.8, 0.95], tua: [0.55, 0.85], budak: [1.75, 1.1] };
  let voices: any[] = []; const loadV = () => { voices = speechSynthesis.getVoices(); }; if ("speechSynthesis" in window) { loadV(); speechSynthesis.onvoiceschanged = loadV; }
  const pickVoice = () => voices.find(v => /^ms|^id/i.test(v.lang)) || voices.find(v => /^ms/i.test(v.name)) || null;
  const speak = (text: string, kind: string) => new Promise<void>(res => {
    const est = Math.max(1800, text.length * 70 + 600); let done = false; const fin = () => { if (!done) { done = true; res(); } };
    if (!("speechSynthesis" in window)) { setTimeout(fin, est); return; }
    const u = new SpeechSynthesisUtterance(text); const v = pickVoice(); if (v) u.voice = v; u.lang = v?.lang || "ms-MY"; const [p, r] = pitchOf[kind] ?? [1, 1]; u.pitch = p; u.rate = r; u.onend = fin; u.onerror = fin; speechSynthesis.speak(u); setTimeout(fin, est + 6000);
  });
  const byName = (n: string) => [...st.cast.values()].find((c: any) => c.name.toLowerCase() === n.toLowerCase());
  const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
  let anim: any = null, stop = false, screen: { x: number; z: number; y: number } | null = null;
  function setPortrait(on: boolean) { st.active = on; for (const id of ["top", "left", "right", "foot"]) { const e = document.getElementById(id); if (e) e.style.visibility = on ? "hidden" : ""; } document.body.style.background = on ? "#000" : ""; document.body.classList.toggle("studio", on); resize(); }
  function placeCast(cast: any[], loc: number[]) {
    st.cast.clear(); const side = Math.random() < 0.5 ? -1 : 1; cast.forEach((c, k) => { const n = cast.length, ox = (k - (n - 1) / 2) * 2.4, tx = loc[0] + ox, ty = loc[1]; const sx = tx + side * (16 + k * 2), sy = ty + 9 + k; st.cast.set(10 + k, { x: sx, y: sy, h: Math.atan2(ty - sy, tx - sx), name: c.name, kind: c.kind, tx, ty, speed: 2.6, walk: true, sway: Math.random() * 6 }); });
  }
  const castPos = (i: number) => { const c = st.cast.get(i); if (!c) return null; const [x, z] = P(c.x, c.y); return { x, z, h: c.h, walk: !!c.walk }; };
  const turn = (a: number, b: number, k: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
  function stepCast(dt: number, t: number) { for (const c of st.cast.values()) { const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy); if (d > 0.15) { const m = Math.min(d, c.speed * dt); c.x += dx / d * m; c.y += dy / d * m; c.h = turn(c.h, Math.atan2(dy, dx), Math.min(1, dt * 8)); c.walk = true; } else { c.walk = false; if (c.face !== undefined) c.h = turn(c.h, c.face, Math.min(1, dt * 6)); } } void t; }
  const arrived = () => [...st.cast.values()].every((c: any) => !c.walk);
  function frameLoop() {
    if (!st.active) return; const t = performance.now() / 1000, dt = Math.min(0.1, t - (st.lt ?? t)); st.lt = t; stepCast(dt, t); const sc = st.scene; if (sc && st.cast.size) { let ax = 0, ay = 0; for (const c of st.cast.values()) { ax += c.x; ay += c.y; } ax /= st.cast.size; ay /= st.cast.size; sc.cx += (ax - sc.cx) * Math.min(1, dt * 2.5); sc.cy += (ay - sc.cy) * Math.min(1, dt * 2.5); } if (sc) { const [cx, cz] = P(sc.cx, sc.cy), D = { dekat: 11, sederhana: 20, jauh: 46, atas: 70 }[sc.cam as string] ?? 20, PH = sc.cam === "atas" ? 1.1 : 0.22; view(0.6 + (t - sc.t0) * 0.07, PH, D, cx, cz); }
    if (screen && st.speaker) { const c = st.speaker, [x, z] = P(c.x, c.y); const v = new THREE.Vector3(x, 2.4, z).project(camera), r = canvas.getBoundingClientRect(); bub.style.left = r.left + (v.x * 0.5 + 0.5) * r.width + "px"; bub.style.top = r.top + (-v.y * 0.5 + 0.5) * r.height + "px"; }
    anim = requestAnimationFrame(frameLoop);
  }
  async function play(record: boolean) {
    const { cast, scenes, title } = parse(ta.value); try { localStorage.setItem("rw.story", ta.value); } catch { /* ignore */ }
    if (!scenes.length) { $("#sMsg").textContent = "Tiada adegan. Guna [masa 07:30 | di taman | kamera dekat]."; return; }
    let rec: any = null; const chunks: any[] = [];
    if (record) { try { const ms = await (navigator.mediaDevices as any).getDisplayMedia({ video: { displaySurface: "browser" }, audio: true, preferCurrentTab: true, selfBrowserSurface: "include" }); rec = new MediaRecorder(ms, { mimeType: MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus") ? "video/webm;codecs=vp9,opus" : "video/webm" }); rec.ondataavailable = (e: any) => e.data.size && chunks.push(e.data); rec.start(250); } catch { $("#sMsg").textContent = "Rakaman tidak dibenarkan/disokong pelayar ini. Guna rakaman skrin telefon."; return; } }
    ui.style.display = "none"; setSpeed(0); stop = false; st.playing = true; setPortrait(true); screen = { x: 0, z: 0, y: 0 }; sub.style.display = "block"; bub.style.display = "none"; frameLoop(); if (title) { ttl.textContent = title; ttl.style.display = "block"; setTimeout(() => { ttl.style.display = "none"; }, 3200); }
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { stop = true; speechSynthesis.cancel(); } }; addEventListener("keydown", esc); await sleep(record ? 1500 : 600);
    for (const sc of scenes) { if (stop) break; const w = world(); const target = sc.min; let n = target - w.clock.minuteOfDay; if (n < 0) n += 1440; if (n > 0) w.step(n);
      if (sc.wx) { w.weather.cond = sc.wx.startsWith("hujan") ? 3 : sc.wx.startsWith("mendung") ? 1 : 0; w.weather.intensity = w.weather.cond === 3 ? 0.9 : 0; }
      placeCast(cast, sc.loc); st.scene = { cx: sc.loc[0], cy: sc.loc[1], cam: sc.cam, t0: performance.now() / 1000 }; st.lt = performance.now() / 1000; for (let k = 0; k < 80 && !arrived() && !stop; k++) await sleep(100); await sleep(400); let prev: any = null;
      for (const ln of sc.lines) { if (stop) break;
        if (ln.act) { const me: any = byName(ln.who); if (me) { const o: any = byName(ln.act.tgt); let gx: number, gy: number; if (o) { const dx = o.x - me.x, dy = o.y - me.y, d = Math.hypot(dx, dy) || 1; gx = o.x - dx / d * 1.7; gy = o.y - dy / d * 1.7; me.face = Math.atan2(dy, dx); } else { const dd = DEST[ln.act.tgt.toLowerCase().replace(/^(ke|di)\s+/, "")] ?? [me.x, me.y]; gx = dd[0] + (Math.random() - 0.5) * 3; gy = dd[1] + (Math.random() - 0.5) * 3; me.face = undefined; } me.tx = gx; me.ty = gy; me.speed = ln.act.verb === "lari" ? 5.2 : 2.4; me.walk = true; for (let k = 0; k < 100 && me.walk && !stop; k++) await sleep(100); me.speed = 2.4; } continue; }
        const ent = [...st.cast.values()].find((c: any) => c.name.toLowerCase() === ln.who.toLowerCase()); st.speaker = ent ?? null; if (ent) { const lis: any = prev && prev !== ent ? prev : [...st.cast.values()].filter((c: any) => c !== ent).sort((a: any, b: any) => Math.hypot(a.x - ent.x, a.y - ent.y) - Math.hypot(b.x - ent.x, b.y - ent.y))[0]; if (lis) { ent.face = Math.atan2(lis.y - ent.y, lis.x - ent.x); lis.face = Math.atan2(ent.y - lis.y, ent.x - lis.x); } prev = ent; } bub.innerHTML = `<b>${ln.who}</b>${ln.text}`; bub.style.display = ent ? "block" : "none"; sub.textContent = ln.text; await speak(ln.text, ent?.kind ?? "lelaki"); await sleep(350); bub.style.display = "none"; st.speaker = null; sub.textContent = ""; }
    }
    removeEventListener("keydown", esc); sub.style.display = "none"; bub.style.display = "none"; st.cast.clear(); st.scene = null; st.playing = false; cancelAnimationFrame(anim); screen = null; setPortrait(false);
    if (rec) { await sleep(1200); rec.onstop = () => { const b = new Blob(chunks, { type: "video/webm" }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "cerita-real-world-365.webm"; a.click(); }; rec.stop(); rec.stream.getTracks().forEach((t: any) => t.stop()); }
    ui.style.display = "block"; $("#sMsg").textContent = record ? "Siap! Fail video dimuat turun." : "Selesai.";
  }
  const dayIn = $("#sDay") as HTMLInputElement; dayIn.value = String(world().clock.day + 1); btn.addEventListener("click", () => { dayIn.value = String(world().clock.day + 1); });
  $("#sGen").onclick = () => { const d = Math.max(0, (+dayIn.value || 1) - 1); ta.value = genStory(world(), d, X.seed(), getLots); $("#sMsg").textContent = `Cerita hari ke-${d + 1} dijana daripada kejadian sebenar. Boleh edit sebelum main.`; };
  $("#sAI").onclick = () => { const pr = $("#sprompt") as HTMLTextAreaElement, d = Math.max(0, (+dayIn.value || 1) - 1); pr.value = aiPrompt(world(), d); pr.style.display = "block"; pr.select(); try { navigator.clipboard?.writeText(pr.value)?.catch(() => { /* ignore */ }); } catch { /* ignore */ } $("#sMsg").textContent = "Teks disalin (atau salin dari kotak). Tampal ke AI, kemudian tampal jawapan di kotak skrip."; };
  $("#sPlay").onclick = () => play(false); $("#sRec").onclick = () => play(true); $("#sClose").onclick = () => { ui.style.display = "none"; };
  return { castPos, get active() { return st.active; } };
}
