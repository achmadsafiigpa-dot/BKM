// Daily Activity Report (DAR) - mengikuti template Excel "Daily Activity Report - Warehouse / Fuelman":
// Identitas petugas, A. Log aktivitas harian, B. Monitoring, C. Temuan / improvement / rencana.
// Satu DAR per pengguna per tanggal. Pilihan dropdown dari Master Data > Opsi DAR.
import { store } from "./store.js";
import { h, esc, toast, todayISO, fmtDate, fmtDateShort, fmtNum, num, BULAN } from "./util.js";
import { DEFAULT_DAR_OPTIONS, DAR_MONITOR, DAR_JENIS, DAR_HASIL, COMPANY, OWN_ONLY, PETUGAS_ROLES, PHOTO } from "./config.js";
import { compressImage } from "./photo.js";
import { bkmId } from "./model.js";
import { exportDarCsv } from "./export.js";

const emptyAct = () => ({ mulai: "", selesai: "", pekerjaan: "", uraian: "", qty: "", satuan: "", status: "", kendala: "", tindak: "", ket: "", fotos: [] });
// Baris dianggap kosong bila selain jam (jam bisa terisi otomatis dari baris sebelumnya) tidak ada isinya.
const blankRow = (r) => Object.entries(r).every(([k, v]) => k === "mulai" || k === "selesai" || v === "" || v == null || (Array.isArray(v) && !v.length));
export const darId = (nik, tanggal) => `${nik}_${tanggal}`;

/** Pilihan dropdown: dari master.options bila ada, selain itu bawaan template. */
const LEGACY_SHIFT = "Pagi|Siang|Malam|Non-Shift";   // daftar shift lama yang mungkin masih tersimpan di Opsi DAR
export function darOptions(master) {
  const o = master?.options || {};
  const out = Object.fromEntries(Object.entries(DEFAULT_DAR_OPTIONS).map(([k, v]) => [k, Array.isArray(o[k]) && o[k].length ? o[k] : v]));
  if (out.Shift.join("|") === LEGACY_SHIFT) out.Shift = DEFAULT_DAR_OPTIONS.Shift;
  return out;
}
export const activityList = (opt, jenis) => opt[`Aktivitas_${jenis}`] || opt.Aktivitas_Warehouse || [];
// Label per jenis laporan
const JL = {
  Warehouse: { lok: "Lokasi Gudang", bagB: "Gudang", bagBU: "GUDANG", sign: "Gudang" },
  Fuelman: { lok: "Lokasi", bagB: "Fuel Station", bagBU: "FUEL STATION", sign: "Fuelman" },
  Admin: { lok: "Lokasi", bagB: "Administrasi", bagBU: "ADMINISTRASI", sign: "Admin" },
};
const jl = (j) => JL[j] || JL.Warehouse;
// Foto yang sedang dibuka di editor: id -> data URL (belum tentu sudah tersimpan)
let bank = { owner: null, data: new Map(), saved: new Set(), loading: Promise.resolve() };
const newPid = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const viewPhoto = (src) => {
  const bg = h("div", { class: "modal-bg" }, h("img", { src, style: "max-width:92vw;max-height:90vh;border-radius:8px;background:#fff" }));
  bg.addEventListener("click", () => bg.remove()); document.body.append(bg);
};
const monitorRows = (jenis) => (DAR_MONITOR[jenis] || DAR_MONITOR.Warehouse).map((param) => ({ param, hasil: "", ket: "" }));

function newDar(user, tanggal, master) {
  const m = (master?.mandors || []).find((x) => x.nik === user.nik);
  const jenis = user.role === "fuelman" ? "Fuelman" : user.role === "gudang" ? "Warehouse" : user.role === "admin" ? "Admin"
    : /fuel/i.test(`${user.divisi} ${user.front}`) ? "Fuelman" : "Warehouse";
  return {
    // nik/nama = pembuat laporan; petugasNik/petugasNama = petugas yang dilaporkan (id dokumen mengikuti petugas)
    id: darId(user.nik, tanggal), tanggal, nik: user.nik, nama: user.nama, role: user.role,
    petugasNik: user.nik, petugasNama: user.nama,
    divisi: user.divisi || "", front: user.front || m?.front || "",
    jenis,
    shift: "", lokasi: "", koordinator: "",
    acts: [emptyAct()], monitor: monitorRows(jenis),
    temuanJenis: "", temuanUraian: "", temuanTindak: "", rencana: "",
  };
}

const toHm = (s) => { const m = String(s || "").trim().match(/^(\d{1,2})[:.](\d{2})$/); return m ? `${m[1].padStart(2, "0")}:${m[2]}` : ""; };
const splitWaktu = (w) => { const p = String(w || "").split(/\s*[–—-]\s*/); return [toHm(p[0]), toHm(p[1])]; };

/** Lengkapi field yang belum ada & migrasi DAR versi lama (aktivitas/hasil/uom; kolom Waktu -> Jam Mulai & Jam Selesai; kolom PIC dibuang). */
export function normDar(d) {
  if (!d) return d;
  d.jenis ||= "Warehouse";
  d.petugasNik ||= d.nik; d.petugasNama ||= d.nama;
  d.acts = (d.acts || []).map((a) => {
    if ("aktivitas" in a || "hasil" in a)
      return { ...emptyAct(), mulai: toHm(a.mulai), selesai: toHm(a.selesai), uraian: a.aktivitas || "", qty: a.hasil ?? "", satuan: a.uom || "", status: a.status || "", ket: a.ket || "" };
    const x = { ...emptyAct(), ...a };
    if (a.waktu && !a.mulai && !a.selesai) [x.mulai, x.selesai] = splitWaktu(a.waktu);
    delete x.waktu; delete x.pic;
    return x;
  });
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
  if (OWN_ONLY.includes(user.role)) q.nik = user.nik;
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
        h("td", {}, d.petugasNama, h("div", { class: "muted", style: "font-size:12px" }, [d.divisi, d.nik !== d.petugasNik ? `diinput ${d.nama}` : ""].filter(Boolean).join(" · "))),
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
  const edit = user.role === "admin" || d.nik === user.nik || d.petugasNik === user.nik;
  if (bank.owner !== curDar) {   // DAR baru dibuka: muat foto tersimpan (per id, di latar belakang)
    const ids = d.acts.flatMap((a) => a.fotos || []);
    bank = { owner: curDar, data: new Map(), saved: new Set(), loading: null };
    bank.loading = Promise.all(ids.map(async (id) => {
      try { const p = await store.getPhoto(id); if (p?.data) { bank.data.set(id, p.data); bank.saved.add(id); } } catch { /* foto hilang / tak terbaca */ }
    }));
  }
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
    ["mulai", "Jam Mulai", { type: "time", minw: "105px" }],
    ["selesai", "Jam Selesai", { type: "time", minw: "105px" }],
    ["pekerjaan", "Pilihan Pekerjaan", { select: () => activityList(opt, d.jenis), minw: "210px" }],
    ["uraian", "Uraian / Detail Pekerjaan", { w2: 1, minw: "200px" }],
    ["qty", "Qty", { type: "number", minw: "80px" }],
    ["satuan", "Satuan", { select: () => opt.Satuan, minw: "95px" }],
    ["status", "Status", { select: () => opt.Status, minw: "130px" }],
    ["kendala", "Kendala", { w2: 1, minw: "150px" }],
    ["tindak", "Tindak Lanjut", { w2: 1, minw: "150px" }],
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

  const fotoCell = (r) => {
    const box = h("div", { style: "display:flex;gap:6px;align-items:center;flex-wrap:wrap" });
    (r.fotos ||= []).forEach((pid) => {
      const src = bank.data.get(pid);
      const img = h("img", { src: src || "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==", alt: "foto", title: "Klik untuk memperbesar", style: "width:44px;height:44px;object-fit:cover;border-radius:6px;border:1px solid #c9ccd6;cursor:pointer;background:#e8eaf0" });
      img.addEventListener("click", () => src && viewPhoto(src));
      box.append(h("span", { style: "position:relative;display:inline-block" }, img,
        edit ? h("button", { type: "button", title: "Hapus foto", style: "position:absolute;top:-7px;right:-7px;width:18px;height:18px;border-radius:50%;border:0;background:#c0392b;color:#fff;font-size:11px;line-height:18px;padding:0;cursor:pointer", onclick: () => { r.fotos = r.fotos.filter((x) => x !== pid); mark(); draw(); } }, "✕") : null));
    });
    if (edit && r.fotos.length < PHOTO.maxPerAct) {
      const inp = h("input", { type: "file", accept: "image/*", style: "display:none" });
      inp.addEventListener("change", async () => {
        const f = inp.files?.[0]; if (!f) return;
        try { const url = await compressImage(f); const pid = newPid(); bank.data.set(pid, url); r.fotos.push(pid); mark(); draw(); }
        catch (e) { toast(`Foto gagal diproses: ${e.message}`, "err"); }
      });
      box.append(inp, h("button", { type: "button", class: "btn sm", title: `Tambah foto (maks. ${PHOTO.maxPerAct} per aktivitas)`, onclick: () => inp.click() }, "📷"));
    }
    return h("td", { "data-l": "Foto", style: "min-width:150px" }, box);
  };

  const tb = h("tbody");
  const draw = () => tb.replaceChildren(...d.acts.map((r, i) => {
    const tr = h("tr");
    tr.append(h("td", { class: "n" }, String(i + 1)), ...cols.map((c) => cell(r, c)), fotoCell(r),
      h("td", { class: "x" }, edit ? h("button", { title: "Hapus baris", onclick: () => { d.acts.splice(i, 1); if (!d.acts.length) d.acts.push(emptyAct()); mark(); draw(); } }, "✕") : null));
    return tr;
  }));
  draw();
  bank.loading.then(() => draw());   // gambar ulang setelah foto tersimpan selesai dimuat
  const table = h("div", { class: "ed-wrap" }, h("table", { class: "ed", style: "min-width:1580px" },
    h("thead", {}, h("tr", { class: "teal" }, h("th", {}, "No"), cols.map((c) => h("th", {}, c[1])), h("th", {}, "Foto"), h("th", {}, ""))), tb));
  const addRow = () => {
    const r = emptyAct(), last = d.acts[d.acts.length - 1];
    if (last?.selesai) r.mulai = last.selesai;          // jam mulai baris baru = jam selesai baris sebelumnya
    d.acts.push(r); mark(); draw(); tb.lastChild.querySelector('[data-k="pekerjaan"]')?.focus();
  };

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

  // ---- Nama Petugas: pilih dari Daftar Karyawan (ketik NIK / nama untuk mencari).
  // Terkunci bila DAR sudah tersimpan (id dokumen mengikuti petugas) atau pengguna Fuelman / Petugas Gudang (selalu dirinya sendiri).
  const labelOf = (nik, nama) => `${nik} - ${nama}`;
  const byLabel = new Map((master?.employees || []).map((e) => [labelOf(e[0], e[1]), e]));
  if (!byLabel.has(labelOf(user.nik, user.nama))) byLabel.set(labelOf(user.nik, user.nama), [user.nik, user.nama, "", user.divisi || ""]);
  const lockPetugas = !edit || !!d.updatedAt || PETUGAS_ROLES.includes(user.role);
  let petugasCtl;
  if (lockPetugas) petugasCtl = ro(labelOf(d.petugasNik, d.petugasNama));
  else {
    petugasCtl = h("input", { list: "dl-petugas", value: labelOf(d.petugasNik, d.petugasNama), placeholder: "Ketik NIK / nama petugas", autocomplete: "off" });
    petugasCtl.addEventListener("focus", () => petugasCtl.select());
    petugasCtl.addEventListener("change", async () => {
      const back = () => { petugasCtl.value = labelOf(d.petugasNik, d.petugasNama); };
      const e = byLabel.get(petugasCtl.value.trim());
      if (!e) { toast("Pilih petugas dari Daftar Karyawan.", "err"); return back(); }
      if (e[0] === d.petugasNik) return back();
      const id = darId(e[0], d.tanggal);
      let ex = null;
      try { ex = await store.getDar(id); } catch { toast("DAR petugas ini pada tanggal tersebut sudah dibuat pengguna lain.", "err"); return back(); }
      if (ex) {
        if (!confirm("DAR petugas ini pada tanggal tersebut sudah ada. Buka DAR itu? (isian yang belum disimpan di halaman ini akan hilang)")) return back();
        curDar = ex; setDirty(false); return go(`#/dar/${encodeURIComponent(id)}`);
      }
      const mand = (master?.mandors || []).find((x) => x.nik === e[0]);
      Object.assign(d, { id, petugasNik: e[0], petugasNama: e[1], front: e[0] === user.nik ? (user.front || mand?.front || "") : (mand?.front || "") });
      if (user.role === "admin") d.divisi = e[3] || d.divisi;   // admin: DAR ikut divisi petugas agar terlihat oleh Asisten/Manager divisi itu
      mark(); go(`#/dar/${encodeURIComponent(id)}`);
    });
  }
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
    const half = c.acts.findIndex((r) => !!r.mulai !== !!r.selesai);
    if (half >= 0) throw new Error(`Baris ${half + 1}: isi Jam Mulai dan Jam Selesai (keduanya).`);
    if (!d.updatedAt) {   // DAR baru: pastikan petugas + tanggal ini belum punya DAR
      let ex = null;
      try { ex = await store.getDar(d.id); } catch { ex = true; }
      if (ex) throw new Error("DAR untuk petugas ini pada tanggal tersebut sudah ada.");
    }
    // Foto: unggah yang baru lebih dulu (kecil, tersimpan di Firestore), baru simpan DAR; foto yang dilepas dihapus.
    c.acts.forEach((a) => { a.fotos = (a.fotos || []).filter((p) => bank.data.has(p) || bank.saved.has(p)); });
    const refs = new Set(c.acts.flatMap((a) => a.fotos));
    for (const pid of refs) {
      if (bank.saved.has(pid)) continue;
      await store.savePhoto({ id: pid, darId: c.id, nik: user.nik, darNik: d.nik, petugasNik: d.petugasNik, divisi: d.divisi || "", data: bank.data.get(pid) });
      bank.saved.add(pid);
    }
    const saved = await store.saveDar(c);
    for (const pid of [...bank.saved]) if (!refs.has(pid)) { try { await store.deletePhoto(pid); } catch { /* abaikan */ } bank.saved.delete(pid); bank.data.delete(pid); }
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
    h("button", { class: "btn", onclick: () => darPreview(clean(), bank.data) }, "Pratinjau / Cetak"),
    edit ? h("button", { class: "btn", onclick: async () => { try { await persist(); toast("Tersimpan."); ctx.render(); } catch (e) { toast(e.message, "err"); } } }, "Simpan") : null,
    h("button", { class: "btn", onclick: () => exportDarCsv([clean()], `dar-${d.nik}-${d.tanggal}.csv`) }, "Download"),
    edit && d.updatedAt ? h("button", { class: "btn bad", onclick: async () => { if (confirm("Hapus DAR ini?")) { for (const pid of d.acts.flatMap((a) => a.fotos || [])) { try { await store.deletePhoto(pid); } catch { /* abaikan */ } } await store.deleteDar(d.id); setDirty(false); curDar = null; go("#/dar"); } } }, "Hapus") : null);

  main.append(
    h("datalist", { id: "dl-hasil" }, DAR_HASIL.map((v) => h("option", { value: v }))),
    lockPetugas ? null : h("datalist", { id: "dl-petugas" }, [...byLabel.keys()].map((v) => h("option", { value: v }))),
    h("div", { class: "row sb", style: "margin-bottom:10px" },
      h("div", {}, h("h1", {}, `DAR ${d.jenis} · ${fmtDate(d.tanggal)}`), h("a", { href: "#/dar", class: "muted" }, "← Daftar DAR")),
      h("span", { class: "muted", style: "font-size:13px" }, d.updatedAt ? "Terakhir disimpan " + new Date(d.updatedAt).toLocaleString("id-ID") : "Belum disimpan")),
    band("Identitas Petugas"),
    h("div", { class: "card hdr-grid" },
      field("Tanggal", ro(fmtDate(d.tanggal))), field("Nama Petugas", petugasCtl),
      field("Jenis Laporan", jenisSel),
      field("Shift", sel(opt.Shift, d.shift, (v) => { d.shift = v; mark(); })),
      field(jl(d.jenis).lok, sel(opt.Lokasi, d.lokasi, (v) => { d.lokasi = v; mark(); })),
      field("Koordinator", h("input", { value: d.koordinator, readonly: !edit, autocomplete: "off", oninput: (e) => { d.koordinator = e.target.value; mark(); } }))),
    h("div", { class: "sec-h" }, h("h2", {}, "A. Log Aktivitas Harian"),
      edit ? h("div", { class: "row", style: "gap:6px" },
        d.role === "mandor" ? h("button", { class: "btn sm", onclick: pullBkm }, "Tarik dari BKM") : null,
        h("button", { class: "btn sm", onclick: addRow }, "+ Baris")) : null),
    table,
    band(`B. Monitoring & Temuan ${jl(d.jenis).bagB}`), monTable,
    band("C. Temuan, Improvement & Rencana"),
    h("div", { class: "card" },
      h("div", { class: "hdr-grid", style: "grid-template-columns:minmax(200px,320px)" }, field("Jenis Temuan", sel(opt.Jenis_Temuan, d.temuanJenis, (v) => { d.temuanJenis = v; mark(); }))),
      area("Uraian Temuan / Improvement", "temuanUraian", "Temuan di lapangan atau ide perbaikan"),
      area("Tindak Lanjut", "temuanTindak", "Langkah penanganan & penanggung jawab"),
      area("Rencana Pekerjaan Berikutnya", "rencana", "Pekerjaan yang direncanakan berikutnya")),
    bar);
}

// ------------------------------------------------------------------ lembar cetak (tata letak = template Excel)
export function renderDarSheet(d, photos) {
  d = normDar(JSON.parse(JSON.stringify(d)));
  const acts = d.acts.filter((r) => !blankRow(r));
  const n = Math.max(12, acts.length);
  const rows = Array.from({ length: n }, (_, i) => {
    const a = acts[i] || emptyAct();
    return `<tr><td>${a.pekerjaan || a.uraian ? i + 1 : ""}</td><td>${esc([a.mulai, a.selesai].filter(Boolean).join(" – "))}</td><td class="l">${esc(a.pekerjaan)}</td><td class="l">${esc(a.uraian)}</td><td>${esc(fmtNum(a.qty))}</td><td>${esc(a.satuan)}</td><td>${esc(a.status)}</td><td class="l">${esc(a.kendala)}</td><td class="l">${esc(a.tindak)}</td><td class="l">${esc(a.ket)}</td></tr>`;
  }).join("");
  const mon = d.monitor.map((m) => `<tr><td class="l">${esc(m.param)}</td><td>${esc(m.hasil)}</td><td class="l" colspan="2">${esc(m.ket)}</td></tr>`).join("");
  const kv = (l, v) => `<tr><th>${l}</th><td>${esc(v)}</td></tr>`;
  return `<div class="dar-page"><div class="dar-title">DAILY ACTIVITY REPORT – ${esc(d.jenis.toUpperCase())}</div>
<div class="dar-co">${esc(COMPANY)}${d.divisi ? " · " + esc(d.divisi) : ""}</div>
<div class="dar-band">IDENTITAS PETUGAS</div>
<div class="dar-id"><table>${kv("Tanggal", fmtDate(d.tanggal))}${kv("Shift", d.shift)}${kv("Koordinator", d.koordinator)}</table>
<table>${kv("Nama Petugas", `${d.petugasNik} - ${d.petugasNama}`)}${kv(jl(d.jenis).lok, d.lokasi)}${kv("Front", d.front)}</table></div>
<div class="dar-band">A. LOG AKTIVITAS HARIAN</div>
<table class="dar-t"><colgroup><col style="width:3%"><col style="width:8%"><col style="width:16%"><col style="width:22%"><col style="width:5%"><col style="width:6%"><col style="width:9%"><col style="width:13%"><col style="width:11%"><col style="width:7%"></colgroup>
<thead><tr><th>No</th><th>Waktu</th><th>Pilihan Pekerjaan</th><th>Uraian / Detail Pekerjaan</th><th>Qty</th><th>Satuan</th><th>Status</th><th>Kendala</th><th>Tindak Lanjut</th><th>Catatan</th></tr></thead><tbody>${rows}</tbody></table>
<div class="dar-band">B. MONITORING &amp; TEMUAN ${jl(d.jenis).bagBU}</div>
<table class="dar-t dar-m"><thead><tr><th style="width:30%">Parameter</th><th style="width:20%">Hasil / Status</th><th colspan="2">Keterangan</th></tr></thead><tbody>${mon}</tbody></table>
<div class="dar-band">C. TEMUAN, IMPROVEMENT &amp; RENCANA</div>
<table class="dar-t dar-c"><tbody><tr><th>Jenis Temuan</th><td>${esc(d.temuanJenis)}</td></tr><tr><th>Uraian Temuan / Improvement</th><td class="l pre">${esc(d.temuanUraian)}</td></tr><tr><th>Tindak Lanjut</th><td class="l pre">${esc(d.temuanTindak)}</td></tr><tr><th>Rencana Pekerjaan Berikutnya</th><td class="l pre">${esc(d.rencana)}</td></tr></tbody></table>
<div class="dar-sign"><div>Petugas ${esc(jl(d.jenis).sign)}:<div class="ln">${esc(d.petugasNama)}</div></div><div>Koordinator:<div class="ln">${esc(d.koordinator)}</div></div></div></div>${fotoSheet(d, acts, photos)}`;
}

// Halaman lampiran foto (hanya bila ada foto yang sudah termuat)
function fotoSheet(d, acts, photos) {
  const items = [];
  acts.forEach((a, i) => (a.fotos || []).forEach((pid) => { const src = photos?.get(pid); if (typeof src === "string" && src.startsWith("data:image/")) items.push(`<figure style="margin:0;break-inside:avoid"><img src="${src}" style="width:100%;height:58mm;object-fit:contain;border:1px solid #999;background:#fafafa"><figcaption style="font-size:7.6pt;margin-top:1mm">No. ${i + 1} – ${esc(a.pekerjaan || a.uraian)}</figcaption></figure>`); }));
  if (!items.length) return "";
  return `<div class="dar-page"><div class="dar-title">LAMPIRAN FOTO – ${esc(d.jenis.toUpperCase())}</div><div class="dar-co">${esc(fmtDate(d.tanggal))} · ${esc(d.petugasNama)}</div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4mm;margin-top:4mm">${items.join("")}</div></div>`;
}

function darPreview(d, photos) {
  const holder = h("div", { class: "preview-scroll" });
  holder.innerHTML = renderDarSheet(d, photos);
  const bg = h("div", { class: "modal-bg" }, h("div", { class: "modal" },
    h("div", { class: "modal-h" }, h("strong", {}, "Pratinjau DAR · A4 Landscape"), h("span", { class: "muted", style: "font-size:13px" }, "Cetak → pilih “Simpan sebagai PDF” untuk unduh PDF"), h("div", { class: "sp" }),
      h("button", { class: "btn pri", onclick: () => { document.querySelector("#print-root").innerHTML = renderDarSheet(d, photos); setTimeout(() => window.print(), 50); } }, "Cetak / PDF"),
      h("button", { class: "btn", onclick: () => bg.remove() }, "Tutup")), holder));
  document.body.append(bg);
  const page = holder.querySelector(".dar-page");
  const fit = () => { page.style.zoom = Math.min(1, (holder.clientWidth - 28) / page.offsetWidth); };
  requestAnimationFrame(fit);
  bg.addEventListener("click", (e) => { if (e.target === bg) bg.remove(); });
}
