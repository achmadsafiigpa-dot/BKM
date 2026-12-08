// Halaman Daily Activity Report (DAR): catatan aktivitas harian, satu DAR per pengguna per tanggal.
import { store } from "./store.js";
import { h, toast, todayISO, fmtDate, fmtDateShort, num, BULAN } from "./util.js";
import { UOM } from "./config.js";
import { bkmId } from "./model.js";
import { exportDarCsv } from "./export.js";

const CUACA = ["Cerah", "Berawan", "Gerimis", "Hujan Ringan", "Hujan Lebat"];
const KATEGORI = ["Operasional", "Inspeksi / Pengawasan", "Koordinasi / Meeting", "Perawatan Unit", "Administrasi", "Lainnya"];
const STATUS = ["Selesai", "Berjalan", "Tertunda"];
const ROLE_LABEL = { mandor: "Mandor", asisten: "Asisten", manager: "Manager", admin: "Admin" };

const emptyAct = () => ({ mulai: "", selesai: "", kategori: "", aktivitas: "", lokasi: "", hasil: "", uom: "", status: "", ket: "" });
const blankRow = (r) => Object.values(r).every((v) => v === "" || v == null);
export const darId = (nik, tanggal) => `${nik}_${tanggal}`;

function newDar(user, tanggal, master) {
  const m = (master?.mandors || []).find((x) => x.nik === user.nik);
  return {
    id: darId(user.nik, tanggal), tanggal, nik: user.nik, nama: user.nama, role: user.role,
    divisi: user.divisi || "", front: user.front || m?.front || "",
    cuaca: "", acts: [emptyAct()], ringkasan: "", kendala: "", rencana: "",
  };
}

const state = { month: todayISO().slice(0, 7), divisi: "" };
let curDar = null;

/** Titik masuk: id kosong = daftar, id terisi = form isian. ctx = { user, master, go, setDirty, render } */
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
  const rows = await store.listDar(q);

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
    h("span", { class: "muted", style: "font-size:13px" }, "Satu DAR per pengguna per tanggal. Catat semua aktivitas hari itu beserta kendala dan rencana besok."));

  const exportBtn = h("button", { class: "btn", onclick: () => {
    if (!rows.length) return toast("Tidak ada data untuk diunduh.", "err");
    const c = exportDarCsv(rows, `dar-${state.month}.csv`);
    toast(`DAR diunduh (${c} baris).`);
  } }, "Download DAR");

  main.append(
    h("div", { class: "row sb", style: "margin-bottom:12px" },
      h("div", {}, h("h1", {}, "Daily Activity Report"), h("span", { class: "muted" }, `${BULAN[+state.month.slice(5) - 1]} ${state.month.slice(0, 4)} · ${rows.length} laporan`)),
      h("div", { class: "row" }, divSel, month, exportBtn)),
    create,
    rows.length ? h("table", { class: "list" },
      h("thead", {}, h("tr", {}, ["Tanggal", "Pelapor", "Divisi", "Front", "Aktivitas", "Ringkasan"].map((t, i) => h("th", { class: (i === 2 || i === 3 || i === 5 ? "hm " : "") + (i === 4 ? "r" : "") }, t)))),
      h("tbody", {}, rows.map((d) => h("tr", { class: "click", onclick: () => go(`#/dar/${encodeURIComponent(d.id)}`) },
        h("td", {}, fmtDateShort(d.tanggal)),
        h("td", {}, d.nama, h("div", { class: "muted", style: "font-size:12px" }, ROLE_LABEL[d.role] || d.role || "")),
        h("td", { class: "hm" }, d.divisi), h("td", { class: "hm" }, d.front),
        h("td", { class: "r" }, String((d.acts || []).filter((a) => !blankRow(a)).length)),
        h("td", { class: "hm", style: "max-width:380px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" }, d.ringkasan || "")))))
      : h("div", { class: "card empty" }, "Belum ada DAR pada filter ini."));
}

// ------------------------------------------------------------------ form isian
async function darEditor(main, id, ctx) {
  const { user, master, go, setDirty } = ctx;
  if (!curDar || curDar.id !== id) { curDar = await store.getDar(id); setDirty(false); }
  const d = curDar;
  if (!d) { main.append(h("div", { class: "banner bad" }, "DAR tidak ditemukan.")); return; }
  const edit = user.role === "admin" || d.nik === user.nik;
  const stat = h("span", { class: "st" }, "");
  const mark = () => { setDirty(true); stat.textContent = "Ada perubahan belum disimpan"; };

  const m = master || {};
  const dl = (id, items) => h("datalist", { id }, items.map(([v, l]) => h("option", { value: v }, l)));
  const lists = h("div", {},
    dl("dl-dpad", (m.paddocks || []).map((p) => [p[0], `${p[1]} · ${p[2]} ha`])),
    dl("dl-duom", UOM.map((u) => [u, ""])));

  const cols = [
    ["mulai", "Mulai", { type: "time", minw: "112px" }],
    ["selesai", "Selesai", { type: "time", minw: "112px" }],
    ["kategori", "Kategori", { select: KATEGORI, minw: "150px" }],
    ["aktivitas", "Aktivitas", { w2: 1 }],
    ["lokasi", "Lokasi / Paddock", { list: "dl-dpad" }],
    ["hasil", "Hasil", { type: "number" }],
    ["uom", "UoM", { list: "dl-duom" }],
    ["status", "Status", { select: STATUS, minw: "100px" }],
    ["ket", "Keterangan", { w2: 1 }],
  ];

  const cell = (r, [k, label, o]) => {
    let el;
    if (o.select) {
      el = h("select", { "data-k": k, disabled: !edit }, h("option", { value: "" }, ""), o.select.map((v) => h("option", { value: v }, v)));
      el.value = r[k] ?? "";
    } else {
      el = h("input", { "data-k": k, type: o.type || "text", step: o.type === "number" ? "any" : null, inputmode: o.type === "number" ? "decimal" : null, list: o.list, value: r[k] ?? "", readonly: !edit, autocomplete: "off" });
    }
    el.addEventListener(o.select ? "change" : "input", () => { r[k] = o.type === "number" ? (el.value === "" ? "" : num(el.value)) : el.value; mark(); });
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
  const table = h("div", { class: "ed-wrap" }, h("table", { class: "ed", style: "min-width:1100px" },
    h("thead", {}, h("tr", {}, h("th", {}, "No"), cols.map((c) => h("th", {}, c[1])), h("th", {}, ""))), tb));
  const addRow = () => { d.acts.push(emptyAct()); mark(); draw(); tb.lastChild.querySelector("input,select")?.focus(); };

  const field = (label, val, set, o = {}) => h("label", { class: "f" }, label,
    h("input", { value: val ?? "", readonly: !set || !edit, list: o.list, oninput: set ? (e) => { set(e.target.value); mark(); } : null }));
  const cuaca = h("select", { disabled: !edit, onchange: (e) => { d.cuaca = e.target.value; mark(); } }, h("option", { value: "" }, ""), CUACA.map((c) => h("option", { value: c }, c)));
  cuaca.value = d.cuaca || "";
  const area = (label, key, ph) => h("label", { class: "f", style: "margin-top:12px" }, label,
    h("textarea", { rows: 3, readonly: !edit, placeholder: ph, style: "font-size:15px;font-weight:400;color:var(--ink);resize:vertical", oninput: (e) => { d[key] = e.target.value; mark(); } }, d[key] || ""));

  const clean = () => ({ ...JSON.parse(JSON.stringify(d)), acts: d.acts.filter((r) => !blankRow(r)).map((r) => ({ ...r })) });
  const persist = async () => {
    const c = clean();
    const bad = c.acts.findIndex((r) => !String(r.aktivitas || "").trim());
    if (bad >= 0) throw new Error(`Baris ${bad + 1}: kolom Aktivitas wajib diisi.`);
    const saved = await store.saveDar(c);
    Object.assign(d, saved); if (!d.acts.length) d.acts.push(emptyAct());
    setDirty(false);
  };

  // Tarik pekerjaan dari BKM tanggal yang sama (hanya bila pemilik DAR punya BKM hari itu)
  const pullBkm = async () => {
    const b = await store.getBkm(bkmId(d.nik, d.tanggal));
    const ops = (b?.ops || []).filter((o) => o.code || o.desc);
    if (!ops.length) return toast("Tidak ada pekerjaan di BKM tanggal ini.", "err");
    if (d.acts.length === 1 && blankRow(d.acts[0])) d.acts.length = 0;
    ops.forEach((o) => d.acts.push({ ...emptyAct(), kategori: "Operasional", aktivitas: o.desc || o.code, lokasi: o.paddock || "", hasil: o.output ?? "", uom: o.uom || "", status: "Selesai", ket: o.ket || "" }));
    mark(); draw(); toast(`${ops.length} pekerjaan dari BKM ${b.noBkm || fmtDateShort(b.tanggal)} ditambahkan.`);
  };

  const bar = h("div", { class: "bar" }, stat,
    edit ? h("button", { class: "btn", onclick: async () => { try { await persist(); toast("Tersimpan."); ctx.render(); } catch (e) { toast(e.message, "err"); } } }, "Simpan") : null,
    edit ? h("button", { class: "btn", onclick: () => exportDarCsv([clean()], `dar-${d.nik}-${d.tanggal}.csv`) }, "Download") : null,
    edit && d.updatedAt ? h("button", { class: "btn bad", onclick: async () => { if (confirm("Hapus DAR ini?")) { await store.deleteDar(d.id); setDirty(false); curDar = null; go("#/dar"); } } }, "Hapus") : null);

  main.append(lists,
    h("div", { class: "row sb", style: "margin-bottom:10px" },
      h("div", {}, h("h1", {}, "DAR · " + fmtDate(d.tanggal)), h("a", { href: "#/dar", class: "muted" }, "← Daftar DAR")),
      h("span", { class: "muted", style: "font-size:13px" }, d.updatedAt ? "Terakhir disimpan " + new Date(d.updatedAt).toLocaleString("id-ID") : "Belum disimpan")),
    h("div", { class: "card hdr-grid" },
      field("Pelapor", `${d.nik} - ${d.nama}`), field("Divisi", d.divisi), field("Tanggal", fmtDate(d.tanggal)),
      field("Front", d.front, (v) => (d.front = v)), h("label", { class: "f" }, "Cuaca", cuaca)),
    h("div", { class: "sec-h" }, h("h2", {}, "Aktivitas"),
      edit ? h("div", { class: "row", style: "gap:6px" },
        d.role === "mandor" ? h("button", { class: "btn sm", onclick: pullBkm }, "Tarik dari BKM") : null,
        h("button", { class: "btn sm", onclick: addRow }, "+ Baris")) : null),
    table,
    area("Ringkasan hari ini", "ringkasan", "Gambaran singkat pekerjaan hari ini"),
    area("Kendala / masalah di lapangan", "kendala", "Cuaca, unit rusak, material, akses jalan, dsb."),
    area("Rencana besok", "rencana", "Pekerjaan yang direncanakan esok hari"),
    bar);
}
