// Editor Master Data (Admin): tampilkan, cari, ubah, tambah, hapus. Tiap perubahan langsung disimpan ke database.
import { store } from "./store.js";
import { h, toast, num } from "./util.js";
import { DEFAULT_DAR_OPTIONS } from "./config.js";

const nonEmpty = (v) => String(v ?? "").trim() !== "";
const lines = (t) => [...new Set(String(t || "").split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];

// k = nama field (data berbentuk objek) atau nomor kolom (data berbentuk array). Kolom pertama = kunci unik.
const CATS = [
  { key: "mandors", label: "Mandor", cols: [
      { k: "nik", l: "NIK" }, { k: "nama", l: "Nama" }, { k: "divisi", l: "Divisi" }, { k: "front", l: "Front" }, { k: "jabatan", l: "Jabatan" }],
    blank: () => ({ nik: "", nama: "", divisi: "", front: "", jabatan: "Mandor" }) },
  { key: "employees", label: "Karyawan", cols: [
      { k: 0, l: "NIK" }, { k: 1, l: "Nama" }, { k: 2, l: "Jabatan" }, { k: 3, l: "Divisi" }],
    blank: () => ["", "", "", ""],
    note: "Mengubah NIK di sini tidak otomatis mengubah tab Kemandoran." },
  { key: "crews", label: "Kemandoran", cols: [
      { k: "nik", l: "NIK Mandor" }, { k: "nama", l: "Nama Mandor", ro: true }, { k: "jml", l: "Jml Anggota", ro: true },
      { k: "anggota", l: "Anggota (NIK, pisahkan dengan spasi / koma / baris baru)", area: true, hide: true }],
    blank: () => ({ nik: "", nama: "", jml: 0, anggota: "" }),
    note: "Anggota kemandoran ini yang dimuat otomatis saat mandor membuat BKM baru.",
    load: (m) => Object.entries(m.crews || {}).map(([nik, list]) => ({
      nik, nama: (m.mandors || []).find((x) => x.nik === nik)?.nama || (m.employees || []).find((e) => e[0] === nik)?.[1] || "",
      jml: list.length, anggota: list.join("\n") })),
    store: (rows) => Object.fromEntries(rows.map((r) => [r.nik, lines(r.anggota)])),
    norm: (r) => { r.jml = lines(r.anggota).length; return r; } },
  { key: "operations", label: "Kode Operasi", cols: [
      { k: 0, l: "Opr Code" }, { k: 1, l: "Deskripsi (EN)" }, { k: 2, l: "Deskripsi (ID)" }, { k: 3, l: "Sub Proses" }, { k: 4, l: "Group" }],
    blank: () => ["", "", "", "", ""] },
  { key: "paddocks", label: "Paddock", cols: [
      { k: 0, l: "Kode Paddock" }, { k: 1, l: "Nama" }, { k: 2, l: "Luas (Ha)", num: true }, { k: 3, l: "Jenis / Status" }, { k: 4, l: "Lokasi" }, { k: 5, l: "ID" }],
    blank: () => ["", "", "", "", "", ""] },
  { key: "units", label: "Unit", cols: [
      { k: 0, l: "No Unit" }, { k: 1, l: "Nama / Tipe" }, { k: 2, l: "Keterangan" }],
    blank: () => ["", "", ""] },
  { key: "implements", label: "Implement", cols: [
      { k: 0, l: "No Implement" }, { k: 1, l: "Nama" }],
    blank: () => ["", ""] },
];

const OPT_GROUPS = Object.keys(DEFAULT_DAR_OPTIONS);
CATS.push({ key: "options", label: "Opsi DAR", noUnique: true,
  cols: [{ k: "grup", l: "Kelompok" }, { k: "nilai", l: "Pilihan" }],
  blank: () => ({ grup: "Aktivitas_Warehouse", nilai: "" }),
  note: `Sumber dropdown Daily Activity (setara sheet "Database Option"). Kelompok yang dikenali: ${OPT_GROUPS.join(", ")}.`,
  load: (m) => { const o = { ...DEFAULT_DAR_OPTIONS, ...(m.options || {}) }; return Object.entries(o).flatMap(([grup, list]) => list.map((nilai) => ({ grup, nilai }))); },
  store: (rows) => { const o = {}; rows.forEach((r) => { if (r.grup && r.nilai) (o[r.grup] ||= []).push(r.nilai); }); return o; },
  valid: (r) => (OPT_GROUPS.includes(r.grup) ? "" : `Kelompok harus salah satu dari: ${OPT_GROUPS.join(", ")}.`) });

const LIMIT = 150;
let tab = 0, query = "";

/** ctx = { setMaster(m) } ; master boleh null (belum pernah diimpor). */
export function adminMasterEditor(body, master, ctx) {
  const box = h("div");
  body.append(box);
  let m = master || {};

  const draw = () => {
    const cat = CATS[tab];
    const rows = cat.load ? cat.load(m) : (m[cat.key] ||= []);
    const idCol = cat.cols[0];
    const shownCols = cat.cols.filter((c) => !c.hide);

    const persist = async (next) => {
      await store.saveMasterKey(cat.key, cat.store ? cat.store(next) : next);
      m = (await store.loadMaster()) || m; ctx.setMaster(m);
    };

    const form = (title, row, isNew, onOk) => {
      const vals = cat.cols.map((c) => String(row[c.k] ?? ""));
      const inputs = cat.cols.map((c, i) => {
        const el = c.area ? h("textarea", { rows: 6, style: "font-family:monospace;font-size:13px" }, vals[i])
          : h("input", { value: vals[i], readonly: c.ro || (!isNew && i === 0 && cat.key === "crews"), inputmode: c.num ? "decimal" : null, autocomplete: "off" });
        return [c, el];
      });
      const bg = h("div", { class: "modal-bg" }, h("div", { class: "modal sm", style: "margin-top:6vh" },
        h("h2", {}, title),
        h("div", { style: "display:grid;gap:10px;margin:12px 0" }, inputs.map(([c, el]) => h("label", { class: "f" }, c.l, el))),
        h("div", { class: "row", style: "justify-content:flex-end" },
          h("button", { class: "btn", onclick: () => bg.remove() }, "Batal"),
          h("button", { class: "btn pri", onclick: async (ev) => {
            const next = cat.blank();
            inputs.forEach(([c, el]) => { next[c.k] = c.num ? (el.value.trim() === "" ? "" : num(el.value)) : el.value.trim(); });
            if (cat.key === "crews") { next.anggota = inputs.find(([c]) => c.k === "anggota")[1].value; }
            if (!nonEmpty(next[idCol.k])) return toast(`${idCol.l} wajib diisi.`, "err");
            if (cat.key === "options" && !nonEmpty(next.nilai)) return toast("Pilihan wajib diisi.", "err");
            const bad = cat.valid?.(next); if (bad) return toast(bad, "err");
            const idChanged = !cat.noUnique && (isNew || String(next[idCol.k]) !== String(row[idCol.k]));
            if (idChanged && rows.some((r) => String(r[idCol.k]) === String(next[idCol.k]))) return toast(`${idCol.l} "${next[idCol.k]}" sudah ada.`, "err");
            ev.target.disabled = true;
            try { await onOk(cat.norm ? cat.norm(next) : next); bg.remove(); toast("Tersimpan."); draw(); }
            catch (e) { toast(e.message, "err"); ev.target.disabled = false; }
          } }, "Simpan"))));
      document.body.append(bg);
      inputs[0][1].focus();
    };

    const needle = query.trim().toLowerCase();
    const match = (r) => !needle || cat.cols.some((c) => String(r[c.k] ?? "").toLowerCase().includes(needle));
    const hits = rows.map((r, i) => [r, i]).filter(([r]) => match(r));
    const shown = hits.slice(0, LIMIT);

    const search = h("input", { type: "search", placeholder: "Cari…", value: query, style: "min-width:220px",
      oninput: (e) => { query = e.target.value; const pos = e.target.selectionStart; draw(); const el = box.querySelector("input[type=search]"); el.focus(); el.setSelectionRange(pos, pos); } });

    box.replaceChildren(
      h("div", { class: "tabs", style: "flex-wrap:wrap" }, CATS.map((c, i) => h("button", { class: i === tab ? "on" : "", onclick: () => { tab = i; query = ""; draw(); } },
        c.label, h("span", { class: "muted", style: "font-weight:400;margin-left:6px;font-size:12px" }, String((c.load ? c.load(m) : m[c.key] || []).length))))),
      h("div", { class: "row sb", style: "margin-bottom:10px" },
        h("div", { class: "row" }, search, h("span", { class: "muted", style: "font-size:13px" }, `${hits.length} data${hits.length > LIMIT ? ` · menampilkan ${LIMIT} pertama, gunakan pencarian` : ""}`)),
        h("div", { class: "row" },
          h("button", { class: "btn", onclick: () => {
            const blob = new Blob([JSON.stringify(m)], { type: "application/json" });
            const a = h("a", { href: URL.createObjectURL(blob), download: "master.json" }); document.body.append(a); a.click(); a.remove();
          } }, "Unduh master.json"),
          h("button", { class: "btn pri", onclick: () => form(`Tambah ${cat.label}`, cat.blank(), true, async (row) => { await persist([...rows, row]); }) }, `+ Tambah ${cat.label}`))),
      ...(cat.note ? [h("p", { class: "muted", style: "font-size:12px;margin:0 0 8px" }, cat.note)] : []),
      shown.length ? h("div", { class: "ed-wrap" }, h("table", { class: "list" },
        h("thead", {}, h("tr", {}, shownCols.map((c) => h("th", {}, c.l)), h("th", {}, "Aksi"))),
        h("tbody", {}, shown.map(([r, i]) => h("tr", {},
          shownCols.map((c) => h("td", {}, String(r[c.k] ?? ""))),
          h("td", {}, h("div", { class: "row", style: "gap:6px;flex-wrap:nowrap" },
            h("button", { class: "btn sm", onclick: () => form(`Edit ${cat.label}`, r, false, async (row) => { const next = rows.slice(); next[i] = row; await persist(next); }) }, "Edit"),
            h("button", { class: "btn sm bad", onclick: async () => {
              if (!confirm(`Hapus "${r[idCol.k]}" dari ${cat.label}?`)) return;
              try { await persist(rows.filter((_, j) => j !== i)); toast("Dihapus."); draw(); } catch (e) { toast(e.message, "err"); }
            } }, "Hapus"))))))))
        : h("div", { class: "card empty" }, rows.length ? "Tidak ada data yang cocok." : `Belum ada data ${cat.label}. Klik "+ Tambah ${cat.label}" atau impor dari Excel.`));
  };
  draw();
}
