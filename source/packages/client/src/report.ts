// Fasa 20: "Laporan Harian Bandar" — a read-only daily summary panel.
// It only READS the world (never changes it), so the simulation and its
// determinism hash are unchanged.
import type { World } from "@rw365/sim-core";

type Row = { day: number; pop: number; houses: number; treasury: number; meals: number; rainMin: number };
const snap = (w: World): Row => ({
  day: w.clock.day + 1, pop: w.population, houses: w.houseCount, treasury: w.treasury,
  meals: w.shopList.reduce((s, x) => s + x.sold, 0), rainMin: w.weather.rainMinutes,
});
const rm = (n: number) => (n < 0 ? "−" : "+") + "RM " + Math.abs(Math.round(n)).toLocaleString("ms-MY");
const sign = (n: number) => (n > 0 ? "+" + n : n < 0 ? "−" + Math.abs(n) : "0");

export function initReport(o: { world: () => World; top: HTMLElement | null; catchingUp: () => boolean }) {
  const rows: { r: Row; d: Row; label: string }[] = []; let prev: Row | null = null, prevWorld: World | null = null;
  const panel = document.createElement("div");
  panel.id = "report"; panel.className = "panel";
  panel.style.cssText = "right:10px;bottom:70px;width:min(440px,calc(100% - 20px));display:none;z-index:7;font-size:12px";
  document.body.appendChild(panel);
  const btn = document.createElement("button");
  btn.id = "reportBtn"; btn.textContent = "📊 Laporan"; btn.title = "Laporan harian bandar (7 hari terakhir)";
  btn.onclick = () => { const on = panel.style.display === "none"; panel.style.display = on ? "block" : "none"; btn.classList.toggle("on", on); render(); };
  o.top?.appendChild(btn);

  function render() {
    if (panel.style.display === "none") return;
    const w = o.world(), now = snap(w);
    const body = rows.slice(-7).reverse().map(({ r, d, label }) =>
      `<tr><td>${label}</td><td>${r.pop} <small>(${sign(d.pop)})</small></td><td>${r.houses} <small>(${sign(d.houses)})</small></td><td>${rm(d.treasury)}</td><td>${d.meals}</td><td>${d.rainMin ? Math.round(d.rainMin / 60 * 10) / 10 + " j" : "—"}</td></tr>`).join("");
    panel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b>📊 Laporan Harian Bandar</b><small style="color:var(--mut)">kini: Hari ${now.day} · ${now.pop} penduduk · ${now.houses} rumah</small></div>` +
      (body ? `<table style="width:100%;border-collapse:collapse;text-align:right"><thead style="color:var(--mut)"><tr><th style="text-align:left">Hari</th><th>Penduduk</th><th>Rumah</th><th>Perbendaharaan</th><th>Hidangan</th><th>Hujan</th></tr></thead><tbody>${body}</tbody></table>`
        : `<div style="color:var(--mut)">Laporan pertama muncul selepas hari ini berakhir (06:00 setiap hari).</div>`) +
      `<div style="color:var(--mut);margin-top:6px">Perubahan berbanding hari sebelumnya. Hanya membaca data dunia; tidak mengubah simulasi.</div>`;
  }

  // Record one row each time a new sim day starts (if the world is replaced, e.g. new world / snapshot, start over).
  setInterval(() => {
    const w = o.world();
    // While the page is still catching up, days fly past in big jumps: start counting after.
    if (w !== prevWorld || o.catchingUp()) { prevWorld = w; prev = snap(w); rows.length = 0; render(); return; }
    const cur = snap(w);
    if (prev && cur.day > prev.day) {
      const d: Row = { day: cur.day - prev.day, pop: cur.pop - prev.pop, houses: cur.houses - prev.houses, treasury: cur.treasury - prev.treasury, meals: cur.meals - prev.meals, rainMin: cur.rainMin - prev.rainMin };
      rows.push({ r: cur, d, label: d.day > 1 ? `Hari ${prev.day}–${cur.day - 1}` : `Hari ${prev.day}` }); if (rows.length > 30) rows.shift();
      prev = cur;
    }
    render();
  }, 1000);
}
