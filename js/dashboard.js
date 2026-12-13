// Dashboard BKM & Daily Activity: ringkasan bulanan sesuai hak akses (mandor = miliknya, asisten/manager = divisinya, admin = semua).
import { store } from "./store.js";
import { h, esc, todayISO, fmtNum, num, BULAN, STATUS_LABEL } from "./util.js";
import { totals } from "./model.js";
import { ABSENSI_LABEL, OWN_ONLY, PETUGAS_ROLES } from "./config.js";
import { normDar } from "./dar.js";

const state = { month: todayISO().slice(0, 7), divisi: "", skipSun: false };
const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const blank = (r) => Object.values(r).every((v) => v === "" || v == null);

// Warna status (tetap, selalu disertai label + angka): draft netral, diajukan kuning, diperiksa biru, disetujui hijau, dikembalikan merah.
const BKM_COLOR = { draft: "#9c9c9c", submitted: "#fbb315", checked: "#257de0", approved: "#0aac23", returned: "#dc3c3d" };
const DAR_COLOR = { "Selesai": "#0aac23", "Dalam Proses": "#257de0", "Tertunda": "#fbb315", "Tidak Dikerjakan": "#dc3c3d" };

const top = (map, n = 8) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
const inc = (map, k, v = 1) => map.set(k, (map.get(k) || 0) + v);

const kpi = (label, value, sub = "") => `<div class="kpi"><div class="kl">${esc(label)}</div><div class="kv">${value}</div>${sub ? `<div class="ks">${esc(sub)}</div>` : ""}</div>`;
const empty = (t = "Belum ada data pada periode ini.") => `<div class="dempty">${esc(t)}</div>`;
const card = (title, body, sub = "", wide = false) => `<section class="dcard${wide ? " wide" : ""}"><h3>${esc(title)}</h3>${sub ? `<p class="dsub">${esc(sub)}</p>` : ""}${body}</section>`;

function hbars(items) {
  if (!items.length) return empty();
  const max = Math.max(...items.map((i) => i[1]), 1);
  return `<div class="hbars">${items.map(([l, v, t]) => `<div class="hb" data-tip="${esc(t || `${l}: ${fmtNum(v)}`)}"><span class="hl" title="${esc(l)}">${esc(l)}</span><span class="ht"><i style="width:${Math.max(1.5, (v / max) * 100)}%"></i></span><b>${fmtNum(v)}</b></div>`).join("")}</div>`;
}

function stack(items) {
  const total = items.reduce((a, i) => a + i[1], 0);
  if (!total) return empty();
  return `<div class="stack">${items.filter((i) => i[1] > 0).map(([l, v, c]) => `<i style="flex:${v};background:${c}" data-tip="${esc(l)}: ${v} (${Math.round((v / total) * 100)}%)"></i>`).join("")}</div>
<ul class="legend">${items.map(([l, v, c]) => `<li><span class="sw" style="background:${c}"></span>${esc(l)} <b>${v}</b></li>`).join("")}</ul>`;
}

function daily(month, a, b, labA, labB) {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  const A = Array(days).fill(0), B = Array(days).fill(0);
  a.forEach((x) => A[+x.tanggal.slice(8) - 1]++);
  b.forEach((x) => B[+x.tanggal.slice(8) - 1]++);
  const max = Math.max(1, ...A, ...B);
  const cols = A.map((_, i) => `<div class="dc" data-tip="Tgl ${i + 1}: ${labA} ${A[i]} · ${labB} ${B[i]}"><div class="bars"><i class="b1" style="height:${(A[i] / max) * 100}%"></i><i class="b2" style="height:${(B[i] / max) * 100}%"></i></div><span>${i + 1}</span></div>`).join("");
  return `<ul class="legend" style="margin:0 0 6px"><li><span class="sw s1"></span>${labA}</li><li><span class="sw s2"></span>${labB}</li><li class="muted">skala maks. ${max} per hari</li></ul><div class="daily">${cols}</div>`;
}

const table = (head, rows, right = []) => rows.length
  ? `<div class="twrap"><table class="list"><thead><tr>${head.map((t, i) => `<th class="${right.includes(i) ? "r" : ""}">${esc(t)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td class="${right.includes(i) ? "r" : ""}">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
  : empty();

export async function dashboardView(main, ctx) {
  const { user, master, render } = ctx;
  const isAdmin = user.role === "admin";
  const scope = (dar) => {
    const q = { month: state.month };
    if (OWN_ONLY.includes(user.role)) q[dar ? "nik" : "mandorNik"] = user.nik;
    else if (!isAdmin) q.divisi = user.divisi;
    else if (state.divisi) q.divisi = state.divisi;
    return q;
  };
  const isPetugas = PETUGAS_ROLES.includes(user.role);   // Fuelman / Petugas Gudang: tanpa data BKM
  const showMissing = !isPetugas && user.role !== "mandor";
  const isMandor = user.role === "mandor";   // Mandor tidak memakai DAR
  const [rb, rd, ru] = await Promise.allSettled([
    isPetugas ? Promise.resolve([]) : store.listBkm(scope(false)),
    isMandor ? Promise.resolve([]) : store.listDar(scope(true)),
    showMissing ? store.listUsers() : Promise.resolve([]),
  ]);
  const bkm = rb.status === "fulfilled" ? rb.value : [];
  const dar = rd.status === "fulfilled" ? rd.value.map(normDar) : [];
  const errBox = (r, what) => (r.status === "rejected"
    ? `<div class="banner bad"><strong>${what} tidak dapat dimuat:</strong> ${esc(r.reason?.message || r.reason)}${/permission/i.test(String(r.reason?.message)) ? "<br>Terapkan <code>firestore.rules</code> terbaru (Firebase Console → Firestore → Rules → Publish)." : ""}</div>` : "");

  // ---------------- filter
  const month = h("input", { type: "month", value: state.month, onchange: (e) => { if (e.target.value) { state.month = e.target.value; render(); } } });
  const divs = [...new Set((master?.mandors || []).map((m) => m.divisi).filter(Boolean))];
  const divSel = isAdmin ? h("select", { onchange: (e) => { state.divisi = e.target.value; render(); } }, h("option", { value: "" }, "Semua divisi"), divs.map((d) => h("option", { value: d }, d))) : null;
  if (divSel) divSel.value = state.divisi;

  // ---------------- hitung BKM
  const sum = { ops: 0, hk: 0, hm: 0, out: 0 };
  const stat = new Map(), opsHk = new Map(), absen = new Map(), perMandor = new Map();
  for (const b of bkm) {
    const t = totals(b);
    sum.ops += t.opsHk; sum.hk += t.unitHk; sum.hm += t.unitHm; sum.out += t.unitOutput;
    inc(stat, b.status);
    (b.ops || []).filter((r) => !blank(r)).forEach((r) => inc(opsHk, r.desc || r.code || "(tanpa nama)", num(r.hk) || 0));
    (b.units || []).filter((r) => !blank(r) && r.absen).forEach((r) => inc(absen, r.absen));
    const m = perMandor.get(b.mandorNik) || { nama: b.mandorNama, front: b.front, n: 0, days: new Set(), hk: 0, hm: 0, out: 0, ok: 0 };
    m.n++; m.days.add(b.tanggal); m.hk += t.unitHk; m.hm += t.unitHm; m.out += t.unitOutput; if (b.status === "approved") m.ok++;
    perMandor.set(b.mandorNik, m);
  }
  const approved = stat.get("approved") || 0, pending = (stat.get("submitted") || 0) + (stat.get("checked") || 0);

  // ---------------- mandor yang belum input BKM per tanggal (hanya yang belum)
  const divScope = isAdmin ? state.divisi : user.divisi;
  let mandors = ru.status === "fulfilled" ? ru.value.filter((u) => u.role === "mandor" && u.active !== false) : [];
  if (!mandors.length) mandors = (master?.mandors || []).map((m) => ({ nik: m.nik, nama: m.nama, divisi: m.divisi }));   // cadangan: Master Data
  mandors = [...new Map(mandors.filter((m) => !divScope || m.divisi === divScope).map((m) => [m.nik, m])).values()]
    .sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
  const filled = new Map();
  bkm.forEach((b) => { if (!filled.has(b.tanggal)) filled.set(b.tanggal, new Set()); filled.get(b.tanggal).add(b.mandorNik); });
  const missingRows = [];
  if (showMissing) {
    const [yy, mm] = state.month.split("-").map(Number);
    const last = Math.min(new Date(yy, mm, 0).getDate(), state.month < todayISO().slice(0, 7) ? 31 : state.month === todayISO().slice(0, 7) ? +todayISO().slice(8) : 0);
    for (let dd = last; dd >= 1; dd--) {
      const iso = `${state.month}-${String(dd).padStart(2, "0")}`, wd = new Date(yy, mm - 1, dd).getDay();
      if (state.skipSun && wd === 0) continue;
      const done = filled.get(iso) || new Set();
      const miss = mandors.filter((m) => !done.has(m.nik));
      if (miss.length) missingRows.push([`${HARI[wd]}, ${dd} ${BULAN[mm - 1].slice(0, 3)}`, miss.length, miss.map((m) => m.nama).join(", ")]);
    }
  }
  const missingBody = `<label style="font-size:13px;display:inline-flex;gap:6px;align-items:center;margin-bottom:8px"><input type="checkbox" id="skipSun" ${state.skipSun ? "checked" : ""}> Lewati hari Minggu</label>`
    + (mandors.length ? table(["Tanggal", "Belum input", "Nama mandor"], missingRows, [1]) : empty("Belum ada data mandor."))
    + (mandors.length && !missingRows.length ? empty("Semua mandor sudah input BKM pada semua tanggal.") : "");

  // ---------------- hitung DAR
  const dStat = new Map(), dWork = new Map(), dTemuan = new Map(), perPetugas = new Map();
  let nAct = 0, nKendala = 0, nTemuan = 0;
  for (const d of dar) {
    const acts = d.acts.filter((a) => !blank(a));
    const p = perPetugas.get(d.petugasNik) || { nama: d.petugasNama, jenis: d.jenis, lap: 0, act: 0, done: 0, kend: 0, tem: 0 };
    p.lap++;
    for (const a of acts) {
      nAct++; p.act++;
      inc(dStat, a.status || "(belum diisi)");
      inc(dWork, a.pekerjaan || a.uraian || "(tanpa pilihan)");
      if (a.status === "Selesai") p.done++;
      if (String(a.kendala || "").trim()) { nKendala++; p.kend++; }
    }
    if (d.temuanJenis || String(d.temuanUraian || "").trim()) { nTemuan++; p.tem++; inc(dTemuan, d.temuanJenis || "(belum dipilih)"); }
    perPetugas.set(d.petugasNik, p);
  }
  const doneAct = dStat.get("Selesai") || 0;

  const [y, mo] = state.month.split("-");
  const periode = `${BULAN[+mo - 1]} ${y}`;
  const scopeTxt = OWN_ONLY.includes(user.role) ? "BKM & DAR milik Anda" : isAdmin ? (state.divisi || "Semua divisi") : user.divisi;

  const root = h("div", { class: "dash" });
  root.innerHTML = `
${errBox(rb, "Data BKM")}${errBox(rd, "Data Daily Activity")}
${isPetugas ? "" : `<h2 class="dh">Buku Kerja Mandor (BKM)</h2>
<div class="kpis">
${kpi("Total BKM", fmtNum(bkm.length), `${perMandor.size} mandor`)}
${kpi("Disetujui", fmtNum(approved), bkm.length ? `${Math.round((approved / bkm.length) * 100)}% dari BKM` : "")}
${kpi("Menunggu proses", fmtNum(pending), "diajukan / diperiksa")}
${kpi("Total HK unit kerja", fmtNum(sum.hk), `HK operation ${fmtNum(sum.ops)}`)}
${kpi("Total HM/KM", fmtNum(sum.hm))}
${kpi("Total output", fmtNum(sum.out))}
</div>
<div class="dgrid">
${showMissing ? card("Mandor belum input BKM per tanggal", missingBody, "Hanya mandor yang belum membuat BKM pada tanggal tersebut (BKM berstatus draft sudah dihitung input)", true) : ""}
${card("Status BKM", stack(Object.keys(STATUS_LABEL).map((k) => [STATUS_LABEL[k], stat.get(k) || 0, BKM_COLOR[k]])))}
${card("Kehadiran (Kode Absensi)", hbars(top(absen, 6).map(([k, v]) => [`${k} · ${ABSENSI_LABEL[k] || k}`, v])), "Jumlah baris karyawan pada Unit Kerja")}
${card("Pekerjaan terbanyak", hbars(top(opsHk).map(([k, v]) => [k, v])), "Berdasarkan total Jml HK pada tabel Operation")}
${card("Rekap per mandor", table(["Mandor", "Front", "BKM", "Hari terisi", "HK", "HM/KM", "Output", "Disetujui"],
  [...perMandor.values()].sort((a, b) => b.hk - a.hk).slice(0, 40).map((m) => [m.nama, m.front || "", m.n, m.days.size, fmtNum(m.hk), fmtNum(m.hm), fmtNum(m.out), m.ok]), [2, 3, 4, 5, 6, 7]), "", true)}
</div>`}
${isMandor ? "" : `<h2 class="dh">Daily Activity Report (DAR)</h2>
<div class="kpis">
${kpi("Laporan DAR", fmtNum(dar.length), `${perPetugas.size} petugas`)}
${kpi("Total aktivitas", fmtNum(nAct))}
${kpi("Aktivitas selesai", nAct ? `${Math.round((doneAct / nAct) * 100)}%` : "—", `${fmtNum(doneAct)} dari ${fmtNum(nAct)}`)}
${kpi("Aktivitas berkendala", fmtNum(nKendala))}
${kpi("Temuan / improvement", fmtNum(nTemuan), "laporan dengan temuan")}
</div>
<div class="dgrid">
${card("Status aktivitas", stack([...Object.keys(DAR_COLOR).map((k) => [k, dStat.get(k) || 0, DAR_COLOR[k]]), ["Lainnya", [...dStat].filter(([k]) => !(k in DAR_COLOR)).reduce((a, [, v]) => a + v, 0), "#9c9c9c"]]))}
${card("Pekerjaan terbanyak", hbars(top(dWork).map(([k, v]) => [k, v])), "Jumlah aktivitas per Pilihan Pekerjaan")}
${card("Jenis temuan", hbars(top(dTemuan, 6).map(([k, v]) => [k, v])))}
${card("Rekap per petugas", table(["Petugas", "Jenis", "Laporan", "Aktivitas", "Selesai", "Kendala", "Temuan"],
  [...perPetugas.values()].sort((a, b) => b.act - a.act).slice(0, 40).map((p) => [p.nama, p.jenis, p.lap, p.act, p.act ? `${Math.round((p.done / p.act) * 100)}%` : "—", p.kend, p.tem]), [2, 3, 4, 5, 6]), "", true)}
</div>`}
<h2 class="dh">Tren harian</h2>
${card("Dokumen per hari", daily(state.month, bkm, dar, "BKM", "DAR"), "Jumlah BKM dan DAR yang dibuat pada tiap tanggal")}`;

  root.querySelector("#skipSun")?.addEventListener("change", (e) => { state.skipSun = e.target.checked; render(); });

  // tooltip ringan untuk semua elemen [data-tip]
  const tip = h("div", { class: "dtip" });
  root.append(tip);
  root.addEventListener("mouseover", (e) => {
    const t = e.target.closest("[data-tip]");
    if (!t) { tip.style.display = "none"; return; }
    tip.textContent = t.dataset.tip; tip.style.display = "block";
  });
  root.addEventListener("mousemove", (e) => { tip.style.left = `${e.clientX + 12}px`; tip.style.top = `${e.clientY + 14}px`; });
  root.addEventListener("mouseleave", () => { tip.style.display = "none"; });

  main.append(
    h("div", { class: "row sb", style: "margin-bottom:12px" },
      h("div", {}, h("h1", {}, "Dashboard"), h("span", { class: "muted" }, `${periode} · ${scopeTxt}`)),
      h("div", { class: "row" }, divSel, month)),
    root);
}
