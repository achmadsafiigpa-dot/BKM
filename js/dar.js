// Daily Activity Report (DAR) - mengikuti template Excel "Daily Activity Report - Warehouse / Fuelman":
// Identitas petugas, A. Log aktivitas harian, B. Monitoring, C. Temuan / improvement / rencana.
// Satu DAR per pengguna per tanggal. Pilihan dropdown dari Master Data > Opsi DAR.
import { store } from "./store.js";
import { h, esc, toast, todayISO, fmtDate, fmtDateShort, fmtNum, num, BULAN } from "./util.js";
import { DEFAULT_DAR_OPTIONS, DAR_MONITOR, DAR_JENIS, DAR_HASIL, COMPANY } from "./config.js";
import { bkmId } from "./model.js";
import { exportDarCsv } from "./export.js";

const ROLE_LABEL = { mandor: "Mandor", asisten: "Asisten", manager: "Manager", admin: "Admin" };
const emptyAct = () => ({ waktu: "", pekerjaan: "", uraian: "", qty: "", satuan: "", status: "", kendala: "", tindak: "", pic: "", ket: "" });
const blankRow = (r) => Object.values(r).every((v) => v === "" || v == null);
export const darId = (nik, tanggal) => `${nik}_${tanggal}`;

/** Pilihan dropdown: dari master.options bila ada, selain itu bawaan template. */
export function darOptions(master) {
  const o = master?.options || {};
  return Object.fromEntries(Object.entries(DEFAULT_DAR_OPTIONS).map(([k, v]) => [k, Array.isArray(o[k]) && o[k].length ? o[k] : v]));
}
export const activityList = (opt, jenis) => opt[jenis === "Fuelman" ? "Aktivitas_Fuelman" : "Aktivitas_Warehouse"] || [];
const monitorRows = (jenis) => (DAR_MONITOR[jenis] || DAR_MONITOR.Warehouse).map((param) => ({ param, hasil: "", ket: "" }));

function newDar(user, tanggal, master) {
  const m = (master?.mandors || []).find((x) => x.nik === user.nik);
  return {
    id: darId(user.nik, tanggal), tanggal, nik: user.nik, nama: user.nama, role: user.role,
    divisi: user.divisi || "", front: user.front || m?.front || "",
    jenis: /fuel/i.test(`${user.divisi} ${user.front}`) ? "Fuelman" : "Warehouse",
    shift: "", lokasi: "", koordinator: "",
    acts: [emptyAct()], monitor: monitorRows("Warehouse"),
    temuanJenis: "", temuanUraian: "", temuanTindak: "", rencana: "",
  };
}

/** Lengkapi field yang belum ada & migrasi DAR versi lama (aktivitas/mulai/selesai/hasil/uom). */
export function normDar(d) {
  if (!d) return d;
  d.jenis ||= "Warehouse";
  d.acts = (d.acts || []).map((a) => ("aktivitas" in a || "mulai" in a || "hasil" in a)
    ? { ...emptyAct(), waktu: [a.mulai, a.selesai].filter(Boolean).join("–"), uraian: a.aktivitas || "", qty: a.hasil ?? "", satuan: a.uom || "", status: a.status || "", ket: a.ket || "" }
    : { ...emptyAct(), ...a });
  if (!d.acts.length) d.acts.push(emptyAct());
  if (!d.monitor?.length) d.monitor = monitorRows(d.jenis);
  d.temuanJenis ||= ""; d.temuanTindak ||= ""; d.rencana ||= "";
  d.temuanUraian ||= [d.kendala, d.ringkasan].filter(Boolean).join("\n");
  d.shift ||= ""; d.lokasi ||= ""; d.koordinator ||= "";
  return d;
}

const state = { month: todayISO().slice(0, 7), divisi: "" };
let curDar = null;

/** id kosong = daftar, id terisi = form. ctx = { user, master, go, setDirty, render } */
export async function darView(main, id, ctx) {
  if (id) return darEditor(main, id, ctx);
  curDar = null; ctx.setDirty(false);
  return darList(main, ctx);
}

// ------------------------------------------------------------------ daftar
async function darList(main, ctx) {
  const { user, master, go, render } = ctx;
  const isAdmin = user.role === "admin";
  const q = { month: state.month };
  if (user.role === "mandor") q.nik = user.nik;
  else if (!isAdmin) q.divisi = user.divisi;
  else if (state.divisi) q.divisi = state.divisi;
  const rows = (await store.listDar(q)).map(normDar);

  const month = h("input", { type: "month", value: state.month, onchange: (e) => { state.month = e.target.value; render(); } });
  const divs = [...new Set((master?.mandors || []).map((m) => m.divisi).filter(Boolean))];
  const divSel = isAdmin ? h("select", { onchange: (e) => { state.divisi = e.target.value; render(); } },
    h("option", { value: "" }, "Semua divisi"), divs.map((d) => h("option", { value: d }, d))) : null;
  if (divSel) divSel.value = state.divisi;

  const date = h("input", { type: "date", value: todayISO() });
  const create = h("div", { class: "card row" },
    h("strong", {}, "Isi DAR"), date,
    h("button", { class: "btn pri", onclick: async () => {
      if (!date.value) return;
      const id = darId(user.nik, date.value);
      if (!(await store.getDar(id))) curDar = newDar(user, date.value, master);
      go(`#/dar/${encodeURIComponent(id)}`);
    } }, "Buka / Buat DAR"),
    h("span", { class: "muted", style: "font-size:13px" }, "Satu DAR per petugas per tanggal. Isi satu baris untuk setiap aktivitas."));

  const exportBtn = h("button", { class: "btn", onclick: () => {
    if (!rows.length) return toast("Tidak ada data untuk diunduh.", "err");
    toast(`DAR diunduh (${exportDarCsv(rows, `dar-${state.month}.csv`)} baris).`);
  } }, "Download DAR");

  const done = (d) => d.acts.filter((a) => !blankRow(a) && a.status === "Selesai").length;
  const cnt = (d) => d.acts.filter((a) => !blankRow(a)).length;
  main.append(
    h("div", { class: "row sb", style: "margin-bottom:12px" },
      h("div", {}, h("h1", {}, "Daily Activity Report"), h("span", { class: "muted" }, `${BULAN[+state.month.slice(5) - 1]} ${state.month.slice(0, 4)} · ${rows.length} laporan`)),
      h("div", { class: "row" }, divSel, month, exportBtn)),
    create,
    rows.length ? h("table", { class: "list" },
      h("thead", {}, h("tr", {}, ["Tanggal", "Petugas", "Jenis", "Shift", "Lokasi", "Aktivitas", "Selesai"].map((t, i) => h("th", { class: (i >= 2 && i <= 4 ? "hm " : "") + (i >= 5 ? "r" : "") }, t)))),
      h("tbody", {}, rows.map((d) => h("tr", { class: "click", onclick: () => go(`#/dar/${encodeURIComponent(d.id)}`) },
        h("td", {}, fmtDateShort(d.tanggal)),
        h("td", {}, d.nama, h("div", { class: "muted", style: "font-size:12px" }, [ROLE_LABEL[d.role] || d.role, d.divisi].filter(Boolean).join(" · "))),
        h("td", { class: "hm" }, d.jenis), h("td", { class: "hm" }, d.shift), h("td", { class: "hm" }, d.lokasi),
        h("td", { class: "r" }, String(cnt(d))), h("td", { class: "r" }, cnt(d) ? `${done(d)} (${Math.round((done(d) / cnt(d)) * 100)}%)` : "—")))))
      : h("div", { class: "card empty" }, "Belum ada DAR pada filter ini."));
}

// ------------------------------------------------------------------ form isian
async function darEditor(main, id, ctx) {
  const { user, master, go, setDirty } = ctx;
  if (!curDar || curDar.id !== id) { curDar = await store.getDar(id); setDirty(false); }
  const d = normDar(curDar);
  if (!d) { main.append(h("div", { class: "banner bad" }, "DAR tidak ditemukan.")); return; }
  const edit = user.role === "admin" || d.nik === user.nik;
  const opt = darOptions(master);
  const stat = h("span", { class: "st" }, "");
  const mark = () => { setDirty(true); stat.textContent = "Ada perubahan belum disimpan"; };

  // select dari daftar pilihan; nilai lama yang tidak ada di daftar tetap ditampilkan
  const sel = (items, value, onchange, extra = {}) => {
    const list = value && !items.includes(value) ? [...items, value] : items;
    const el = h("select", { disabled: !edit, ...extra }, h("option", { value: "" }, ""), list.map((v) => h("option", { value: v }, v)));
    el.value = value ?? ""; el.addEventListener("change", () => onchange(el.value)); return el;
  };

  const cols = [
    ["waktu", "Waktu", { ph: "07:00–09:00", minw: "110px" }],
    ["pekerjaan", "Pilihan Pekerjaan", { select: () => activityList(opt, d.jenis), minw: "210px" }],
    ["uraian", "Uraian / Detail Pekerjaan", { w2: 1, minw: "200px" }],
    ["qty", "Qty", { type: "number", minw: "80px" }],
    ["satuan", "Satuan", { select: () => opt.Satuan, minw: "95px" }],
    ["status", "Status", { select: () => opt.Status, minw: "130px" }],
    ["kendala", "Kendala", { w2: 1, minw: "150px" }],
    ["tindak", "Tindak Lanjut", { w2: 1, minw: "150px" }],
    ["pic", "PIC / Pihak Terkait", { minw: "140px" }],
    ["ket", "Catatan", { w2: 1, minw: "140px" }],
  ];
  const cell = (r, [k, label, o]) => {
    let el;
    if (o.select) el = sel(o.select(), r[k], (v) => { r[k] = v; mark(); }, { "data-k": k });
    else {
      el = h("input", { "data-k": k, type: o.type || "text", step: o.type === "number" ? "any" : null, inputmode: o.type === "number" ? "decimal" : null, placeholder: o.ph, value: r[k] ?? "", readonly: !edit, autocomplete: "off" });
      el.addEventListener("input", () => { r[k] = o.type === "number" ? (el.value === "" ? "" : num(el.value)) : el.value; mark(); });
    }
    return h("td", { "data-l": label, class: o.w2 ? "w2" : "", style: o.minw ? `min-width:${o.minw}` : null }, el);
  };

  const tb = h("tbody");
  const draw = () => tb.replaceChildren(...d.acts.map((r, i) => {
    const tr = h("tr");
    tr.append(h("td", { class: "n" }, String(i + 1)), ...cols.map((c) => cell(r, c)),
      h("td", { class: "x" }, edit ? h("button", { title: "Hapus baris", onclick: () => { d.acts.splice(i, 1); if (!d.acts.length) d.acts.push(emptyAct()); mark(); draw(); } }, "✕") : null));
    return tr;
  }));
  draw();
  const table = h("div", { class: "ed-wrap" }, h("table", { class: "ed", style: "min-width:1500px" },
    h("thead", {}, h("tr", { class: "teal" }, h("th", {}, "No"), cols.map((c) => h("th", {}, c[1])), h("th", {}, ""))), tb));
  const addRow = () => { d.acts.push(emptyAct()); mark(); draw(); tb.lastChild.querySelector("input,select")?.focus(); };

  // ---- bagian B: monitoring
  const monTb = h("tbody");
  const drawMon = () => monTb.replaceChildren(...d.monitor.map((r) => h("tr", {},
    h("td", { "data-l": "Parameter", style: "padding:7px 10px;font-weight:600" }, r.param),
    h("td", { "data-l": "Hasil / Status" }, h("input", { list: "dl-hasil", value: r.hasil, readonly: !edit, autocomplete: "off", oninput: (e) => { r.hasil = e.target.value; mark(); } })),
    h("td", { "data-l": "Keterangan", class: "w2" }, h("input", { value: r.ket, readonly: !edit, autocomplete: "off", oninput: (e) => { r.ket = e.target.value; mark(); } })))));
  drawMon();
  const monTable = h("div", { class: "ed-wrap" }, h("table", { class: "ed", style: "min-width:0" },
    h("thead", {}, h("tr", { class: "teal" }, h("th", {}, "Parameter"), h("th", {}, "Hasil / Status"), h("th", {}, "Keterangan"))), monTb));

  const field = (label, ctrl) => h("label", { class: "f" }, label, ctrl);
  const ro = (v) => h("input", { value: v ?? "", readonly: true });
  const jenisSel = sel(DAR_JENIS, d.jenis, (v) => {
    if (v === d.jenis) return;
    const touched = d.monitor.some((m) => m.hasil || m.ket);
    if (touched && !confirm("Ganti jenis laporan? Parameter monitoring akan diganti sesuai jenis baru (isian monitoring dikosongkan).")) { jenisSel.value = d.jenis; return; }
    d.jenis = v; d.monitor = monitorRows(v); mark(); ctx.render();
  });
  jenisSel.querySelector('option[value=""]')?.remove();
  const area = (label, key, ph) => h("label", { class: "f", style: "margin-top:10px" }, label,
    h("textarea", { rows: 3, readonly: !edit, placeholder: ph, style: "font-size:15px;font-weight:400;color:var(--ink);resize:vertical", oninput: (e) => { d[key] = e.target.value; mark(); } }, d[key] || ""));
  const band = (t) => h("div", { class: "sec-h" }, h("h2", {}, t));

  const clean = () => {
    const c = JSON.parse(JSON.stringify(d));
    c.acts = c.acts.filter((r) => !blankRow(r));
    return c;
  };
  const persist = async () => {
    const c = clean();
    const bad = c.acts.findIndex((r) => !String(r.pekerjaan || "").trim() && !String(r.uraian || "").trim());
    if (bad >= 0) throw new Error(`Baris ${bad + 1}: isi Pilihan Pekerjaan atau Uraian.`);
    const saved = await store.saveDar(c);
    Object.assign(d, saved); normDar(d); setDirty(false);
  };

  // Tarik pekerjaan dari BKM tanggal yang sama (mandor)
  const pullBkm = async () => {
    const b = await store.getBkm(bkmId(d.nik, d.tanggal));
    const ops = (b?.ops || []).filter((o) => o.code || o.desc);
    if (!ops.length) return toast("Tidak ada pekerjaan di BKM tanggal ini.", "err");
    if (d.acts.length === 1 && blankRow(d.acts[0])) d.acts.length = 0;
    const lain = activityList(opt, d.jenis).find((x) => /^lain/i.test(x)) || "";
    ops.forEach((o) => d.acts.push({ ...emptyAct(), pekerjaan: lain, uraian: [o.desc || o.code, o.paddock].filter(Boolean).join(" – "), qty: o.output ?? "", satuan: opt.Satuan.includes(o.uom) ? o.uom : "", status: "Selesai", ket: o.ket || "" }));
    mark(); draw(); toast(`${ops.length} pekerjaan dari BKM ${b.noBkm || fmtDateShort(b.tanggal)} ditambahkan.`);
  };

  const bar = h("div", { class: "bar" }, stat,
    h("button", { class: "btn", onclick: () => darPreview(clean()) }, "Pratinjau / Cetak"),
    edit ? h("button", { class: "btn", onclick: async () => { try { await persist(); toast("Tersimpan."); ctx.render(); } catch (e) { toast(e.message, "err"); } } }, "Simpan") : null,
    h("button", { class: "btn", onclick: () => exportDarCsv([clean()], `dar-${d.nik}-${d.tanggal}.csv`) }, "Download"),
    edit && d.updatedAt ? h("button", { class: "btn bad", onclick: async () => { if (confirm("Hapus DAR ini?")) { await store.deleteDar(d.id); setDirty(false); curDar = null; go("#/dar"); } } }, "Hapus") : null);

  main.append(
    h("datalist", { id: "dl-hasil" }, DAR_HASIL.map((v) => h("option", { value: v }))),
    h("div", { class: "row sb", style: "margin-bottom:10px" },
      h("div", {}, h("h1", {}, `DAR ${d.jenis} · ${fmtDate(d.tanggal)}`), h("a", { href: "#/dar", class: "muted" }, "← Daftar DAR")),
      h("span", { class: "muted", style: "font-size:13px" }, d.updatedAt ? "Terakhir disimpan " + new Date(d.updatedAt).toLocaleString("id-ID") : "Belum disimpan")),
    band("Identitas Petugas"),
    h("div", { class: "card hdr-grid" },
      field("Tanggal", ro(fmtDate(d.tanggal))), field("Nama Petugas", ro(`${d.nik} - ${d.nama}`)),
      field("Jenis Laporan", jenisSel),
      field("Shift", sel(opt.Shift, d.shift, (v) => { d.shift = v; mark(); })),
      field(d.jenis === "Fuelman" ? "Lokasi" : "Lokasi Gudang", sel(opt.Lokasi, d.lokasi, (v) => { d.lokasi = v; mark(); })),
      field("Koordinator", h("input", { value: d.koordinator, readonly: !edit, autocomplete: "off", oninput: (e) => { d.koordinator = e.target.value; mark(); } }))),
    h("div", { class: "sec-h" }, h("h2", {}, "A. Log Aktivitas Harian"),
      edit ? h("div", { class: "row", style: "gap:6px" },
        d.role === "mandor" ? h("button", { class: "btn sm", onclick: pullBkm }, "Tarik dari BKM") : null,
        h("button", { class: "btn sm", onclick: addRow }, "+ Baris")) : null),
    table,
    band(`B. Monitoring & Temuan ${d.jenis === "Fuelman" ? "Fuel Station" : "Gudang"}`), monTable,
    band("C. Temuan, Improvement & Rencana"),
    h("div", { class: "card" },
      h("div", { class: "hdr-grid", style: "grid-template-columns:minmax(200px,320px)" }, field("Jenis Temuan", sel(opt.Jenis_Temuan, d.temuanJenis, (v) => { d.temuanJenis = v; mark(); }))),
      area("Uraian Temuan / Improvement", "temuanUraian", "Temuan di lapangan atau ide perbaikan"),
      area("Tindak Lanjut", "temuanTindak", "Langkah penanganan & penanggung jawab"),
      area("Rencana Pekerjaan Berikutnya", "rencana", "Pekerjaan yang direncanakan berikutnya")),
    bar);
}

// ------------------------------------------------------------------ lembar cetak (tata letak = template Excel)
export function renderDarSheet(d) {
  d = normDar(JSON.parse(JSON.stringify(d)));
  const acts = d.acts.filter((r) => !blankRow(r));
  const n = Math.max(12, acts.length);
  const rows = Array.from({ length: n }, (_, i) => {
    const a = acts[i] || emptyAct();
    return `<tr><td>${a.pekerjaan || a.uraian ? i + 1 : ""}</td><td>${esc(a.waktu)}</td><td class="l">${esc(a.pekerjaan)}</td><td class="l">${esc(a.uraian)}</td><td>${esc(fmtNum(a.qty))}</td><td>${esc(a.satuan)}</td><td>${esc(a.status)}</td><td class="l">${esc(a.kendala)}</td><td class="l">${esc(a.tindak)}</td><td class="l">${esc(a.pic)}</td><td class="l">${esc(a.ket)}</td></tr>`;
  }).join("");
  const mon = d.monitor.map((m) => `<tr><td class="l">${esc(m.param)}</td><td>${esc(m.hasil)}</td><td class="l" colspan="2">${esc(m.ket)}</td></tr>`).join("");
  const kv = (l, v) => `<tr><th>${l}</th><td>${esc(v)}</td></tr>`;
  return `<div class="dar-page"><div class="dar-title">DAILY ACTIVITY REPORT – ${esc(d.jenis.toUpperCase())}</div>
<div class="dar-co">${esc(COMPANY)}${d.divisi ? " · " + esc(d.divisi) : ""}</div>
<div class="dar-band">IDENTITAS PETUGAS</div>
<div class="dar-id"><table>${kv("Tanggal", fmtDate(d.tanggal))}${kv("Shift", d.shift)}${kv("Koordinator", d.koordinator)}</table>
<table>${kv("Nama Petugas", `${d.nik} - ${d.nama}`)}${kv(d.jenis === "Fuelman" ? "Lokasi" : "Lokasi Gudang", d.lokasi)}${kv("Front", d.front)}</table></div>
<div class="dar-band">A. LOG AKTIVITAS HARIAN</div>
<table class="dar-t"><colgroup><col style="width:3%"><col style="width:7%"><col style="width:15%"><col style="width:19%"><col style="width:5%"><col style="width:6%"><col style="width:8%"><col style="width:12%"><col style="width:10%"><col style="width:8%"><col style="width:7%"></colgroup>
<thead><tr><th>No</th><th>Waktu</th><th>Pilihan Pekerjaan</th><th>Uraian / Detail Pekerjaan</th><th>Qty</th><th>Satuan</th><th>Status</th><th>Kendala</th><th>Tindak Lanjut</th><th>PIC / Pihak Terkait</th><th>Catatan</th></tr></thead><tbody>${rows}</tbody></table>
<div class="dar-band">B. MONITORING &amp; TEMUAN ${d.jenis === "Fuelman" ? "FUEL STATION" : "GUDANG"}</div>
<table class="dar-t dar-m"><thead><tr><th style="width:30%">Parameter</th><th style="width:20%">Hasil / Status</th><th colspan="2">Keterangan</th></tr></thead><tbody>${mon}</tbody></table>
<div class="dar-band">C. TEMUAN, IMPROVEMENT &amp; RENCANA</div>
<table class="dar-t dar-c"><tbody><tr><th>Jenis Temuan</th><td>${esc(d.temuanJenis)}</td></tr><tr><th>Uraian Temuan / Improvement</th><td class="l pre">${esc(d.temuanUraian)}</td></tr><tr><th>Tindak Lanjut</th><td class="l pre">${esc(d.temuanTindak)}</td></tr><tr><th>Rencana Pekerjaan Berikutnya</th><td class="l pre">${esc(d.rencana)}</td></tr></tbody></table>
<div class="dar-sign"><div>Petugas ${esc(d.jenis === "Fuelman" ? "Fuelman" : "Gudang")}:<div class="ln">${esc(d.nama)}</div></div><div>Koordinator:<div class="ln">${esc(d.koordinator)}</div></div></div></div>`;
}

function darPreview(d) {
  const holder = h("div", { class: "preview-scroll" });
  holder.innerHTML = renderDarSheet(d);
  const bg = h("div", { class: "modal-bg" }, h("div", { class: "modal" },
    h("div", { class: "modal-h" }, h("strong", {}, "Pratinjau DAR · A4 Landscape"), h("span", { class: "muted", style: "font-size:13px" }, "Cetak → pilih “Simpan sebagai PDF” untuk unduh PDF"), h("div", { class: "sp" }),
      h("button", { class: "btn pri", onclick: () => { document.querySelector("#print-root").innerHTML = renderDarSheet(d); setTimeout(() => window.print(), 50); } }, "Cetak / PDF"),
      h("button", { class: "btn", onclick: () => bg.remove() }, "Tutup")), holder));
  document.body.append(bg);
  const page = holder.querySelector(".dar-page");
  const fit = () => { page.style.zoom = Math.min(1, (holder.clientWidth - 28) / page.offsetWidth); };
  requestAnimationFrame(fit);
  bg.addEventListener("click", (e) => { if (e.target === bg) bg.remove(); });
}
