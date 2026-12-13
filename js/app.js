import { store } from "./store.js";
import { $, $$, h, toast, todayISO, fmtDate, fmtDateShort, fmtNum, num, BULAN, STATUS_LABEL } from "./util.js";
import { ABSENSI, ABSENSI_LABEL, UOM, DEFAULT_DIV_CODES, COMPANY, ROLE_LABEL, BKM_ROLES, DAR_ROLES, DASHBOARD_ROLES, NEED_DIVISI } from "./config.js";
import { bkmId, newBkm, emptyOp, emptyUnit, cleanBkm, totals, validate, canAct, canEdit, ACTIONS } from "./model.js";
import { renderSheet } from "./sheet.js";
import { exportDetailCsv } from "./export.js";
import { darView } from "./dar.js";
import { dashboardView } from "./dashboard.js";
import { adminMasterEditor } from "./master-admin.js";

const app = $("#app");
let user = null, master = null, settings = { divCodes: DEFAULT_DIV_CODES };
let cur = null;              // BKM yang sedang dibuka di editor
let dirty = false;
const listState = { month: todayISO().slice(0, 7), status: "", divisi: "", mandorNik: "" };
const sel = new Set();       // id BKM yang dipilih di daftar (untuk proses & cetak massal)

// ------------------------------------------------------------------ boot
await store.init();
store.onAuth(async (p) => {
  user = p;
  if (p) {
    try { [master, settings] = await Promise.all([store.loadMaster(), store.getSettings()]); } catch (e) { toast(e.message, "err"); }
  }
  render();
});
window.addEventListener("hashchange", render);
window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };

async function render() {
  if (!user) return loginView();
  const [, route, arg] = (location.hash || "#/").split("/");
  // Akses halaman per role diatur di config.js.
  const canBkm = BKM_ROLES.includes(user.role), canDar = DAR_ROLES.includes(user.role), canDash = DASHBOARD_ROLES.includes(user.role);
  const home = canBkm ? "" : canDar ? "dar" : "dashboard";
  const r0 = route || "";
  const allowed = (r0 === "" || r0 === "bkm") ? canBkm : r0 === "dar" ? canDar : r0 === "dashboard" ? canDash : r0 === "admin" ? user.role === "admin" : false;
  if (!allowed) { location.hash = `#/${home}`; return; }
  const nav = [
    ...(canBkm ? [["", user.role === "admin" ? "Rekap BKM" : "BKM"]] : []),
    ...(canDar ? [["dar", "Daily Activity"]] : []),
    ...(canDash ? [["dashboard", "Dashboard"]] : []),
    ...(user.role === "admin" ? [["admin", "Admin"]] : [])
  ];
  const main = h("main");
  app.replaceChildren(
    h("div", { class: "top" },
      h("div", { class: "brand" }, "Buku Kerja Mandor", h("small", {}, COMPANY)),
      h("nav", {}, nav.map(([r, l]) => h("a", { href: `#/${r}`, class: (route || "") === r ? "on" : "" }, l))),
      h("div", { class: "sp" }),
      h("div", { class: "me" }, user.nama, h("small", {}, `${ROLE_LABEL[user.role]}${user.divisi ? " · " + user.divisi : ""}`)),
      h("button", { class: "btn sm", onclick: passwordModal }, "Password"),
      h("button", { class: "btn sm", onclick: () => store.logout() }, "Keluar")),
    main);
  try {
    if (route === "bkm") await editorView(main, decodeURIComponent(arg));
    else if (route === "dashboard") { cur = null; dirty = false; await dashboardView(main, { user, master, render }); }
    else if (route === "dar") {
      cur = null;
      await darView(main, arg ? decodeURIComponent(arg) : "", { user, master, go, render, setDirty: (v) => { dirty = v; } });
    }
    else if (route === "admin" && user.role === "admin") await adminView(main);
    else await listView(main);
  } catch (e) {
    console.error(e);
    const perm = /permission/i.test(`${e.code} ${e.message}`);
    main.append(h("div", { class: "banner bad" }, e.message, perm ? h("div", { style: "margin-top:6px;font-size:13px" },
      "Aturan keamanan Firestore di Firebase belum memuat koleksi terbaru. Buka Firebase Console → Firestore Database → Rules, tempel isi file ",
      h("code", {}, "firestore.rules"), " dari proyek ini, lalu klik Publish. Setelah itu muat ulang halaman.") : null));
  }
}

// ------------------------------------------------------------------ login
function loginView() {
  const err = h("div", { class: "banner bad", style: "display:none" });
  const nik = h("input", { name: "nik", autocomplete: "username", required: true, inputmode: "text", placeholder: "Masukkan NIK" });
  const pw = h("input", { name: "pw", type: "password", autocomplete: "current-password", required: true });
  const btn = h("button", { class: "btn pri", type: "submit" }, "Masuk");
  const form = h("form", { onsubmit: async (e) => {
    e.preventDefault(); btn.disabled = true; err.style.display = "none";
    try { await store.login(nik.value, pw.value); } catch (x) { err.textContent = x.message; err.style.display = ""; btn.disabled = false; }
  } }, err, h("label", { class: "f" }, "NIK", nik), h("label", { class: "f" }, "Password", pw), btn);
  app.replaceChildren(h("div", { class: "login" },
    h("div", { class: "card" }, h("h1", {}, "Buku Kerja Mandor"), h("p", { class: "muted", style: "text-align:center;margin:4px 0 0" }, COMPANY), form)));
  nik.focus();
}

function passwordModal() {
  const p1 = h("input", { type: "password", autocomplete: "new-password", minlength: 6 });
  const bg = h("div", { class: "modal-bg" }, h("div", { class: "modal sm" },
    h("h2", {}, "Ganti password"), h("label", { class: "f", style: "margin:12px 0" }, "Password baru (min. 6 karakter)", p1),
    h("div", { class: "row", style: "justify-content:flex-end" },
      h("button", { class: "btn", onclick: () => bg.remove() }, "Batal"),
      h("button", { class: "btn pri", onclick: async () => {
        if (p1.value.length < 6) return toast("Minimal 6 karakter.", "err");
        try { await store.changePassword(p1.value); toast("Password diganti."); bg.remove(); } catch (e) { toast(e.code === "auth/requires-recent-login" ? "Silakan keluar lalu masuk lagi, kemudian ulangi." : e.message, "err"); }
      } }, "Simpan"))));
  document.body.append(bg); p1.focus();
}

// ------------------------------------------------------------------ export CSV / Excel-compatible rekap
function exportRekapCsv(rows, filename) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const headers = [
    "Tanggal", "No BKM", "NIK Mandor", "Nama Mandor", "Divisi", "Front",
    "Status", "Total HK Operation", "Total Output Operation",
    "Total HK Unit", "Total HM/KM Unit", "Total Output Unit"
  ];
  const lines = [
    headers.map(esc).join(";"),
    ...rows.map((b) => {
      const t = totals(b);
      return [
        b.tanggal, b.noBkm || "", b.mandorNik || "", b.mandorNama || "",
        b.divisi || "", b.front || "", STATUS_LABEL[b.status] || b.status,
        t.opsHk, t.opsOutput, t.unitHk, t.unitHm, t.unitOutput
      ].map(esc).join(";");
    })
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ------------------------------------------------------------------ daftar & rekap BKM
async function listView(main) {
  cur = null; dirty = false;
  const isMandor = user.role === "mandor", isAdmin = user.role === "admin";
  if (!isAdmin && !listState.touched) { listState.status = "todo"; listState.touched = true; }  // default "Perlu tindakan" hanya saat pertama dibuka

  const q = { month: listState.month };
  if (isMandor) q.mandorNik = user.nik;
  else if (!isAdmin) q.divisi = user.divisi;
  else {
    if (listState.divisi) q.divisi = listState.divisi;
    if (listState.mandorNik) q.mandorNik = listState.mandorNik;
  }

  let rows = await store.listBkm(q);
  if (listState.status === "todo") {
    rows = rows.filter((b) => (
      user.role === "asisten" ? ["submitted"] :
      user.role === "manager" ? ["submitted", "checked"] :
      isMandor ? ["draft", "returned"] :
      ["submitted", "checked"]
    ).includes(b.status));
  } else if (listState.status) {
    rows = rows.filter((b) => b.status === listState.status);
  }

  const month = h("input", { type: "month", value: listState.month, onchange: (e) => { listState.month = e.target.value; render(); } });
  const status = h("select", { onchange: (e) => { listState.status = e.target.value; render(); } },
    h("option", { value: "" }, "Semua status"),
    h("option", { value: "todo" }, isMandor ? "Perlu dilengkapi" : "Perlu tindakan"),
    Object.entries(STATUS_LABEL).map(([k, v]) => h("option", { value: k }, v)));
  status.value = listState.status;

  const divs = [...new Set((master?.mandors || []).map((m) => m.divisi).filter(Boolean))];
  const divSel = isAdmin
    ? h("select", { onchange: (e) => { listState.divisi = e.target.value; listState.mandorNik = ""; render(); } },
        h("option", { value: "" }, "Semua divisi"),
        divs.map((d) => h("option", { value: d }, d)))
    : null;
  if (divSel) divSel.value = listState.divisi;

  const mandorList = (master?.mandors || []).filter((m) => !listState.divisi || m.divisi === listState.divisi);
  const mandorSel = isAdmin
    ? h("select", { onchange: (e) => { listState.mandorNik = e.target.value; render(); } },
        h("option", { value: "" }, "Semua mandor"),
        mandorList.map((m) => h("option", { value: m.nik }, `${m.nama} (${m.nik})`)))
    : null;
  if (mandorSel) mandorSel.value = listState.mandorNik;

  const exportBtn = isAdmin
    ? h("button", {
        class: "btn",
        onclick: () => {
          if (!rows.length) return toast("Tidak ada data untuk diekspor.", "err");
          exportRekapCsv(rows, `rekap-bkm-${listState.month}.csv`);
          toast("Rekap BKM berhasil diunduh.");
        }
      }, "Export Rekap")
    : null;

  // ---- pilihan massal: periksa / setujui / cetak / unduh detail
  for (const id of [...sel]) if (!rows.some((b) => b.id === id)) sel.delete(id);
  const picked = () => rows.filter((b) => sel.has(b.id));
  const selInfo = h("span", { class: "muted", style: "font-size:13px;margin-right:auto" });
  const mkAct = (action, cls) => h("button", { class: `btn sm ${cls}`, "data-act": action, onclick: () => batchAct(action) }, `${ACTIONS[action].label} Terpilih`);
  const actBtns = ["check", "approve"].filter((a) => ACTIONS[a].roles.includes(user.role)).map((a) => mkAct(a, a === "approve" ? "ok" : "pri"));
  const printBtn = h("button", { class: "btn sm", onclick: () => {
    const p = picked(); if (!p.length) return toast("Pilih BKM dulu.", "err");
    printBatch(p.map(cleanBkm).sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.mandorNama.localeCompare(b.mandorNama)));
  } }, "Cetak Terpilih");
  const refreshBar = () => {
    const n = sel.size;
    selInfo.textContent = n ? `${n} BKM dipilih` : "Centang BKM untuk proses / cetak massal";
    actBtns.forEach((b) => { b.disabled = !picked().some((x) => canAct(b.dataset.act, x, user)); });
    printBtn.disabled = !n;
  };
  async function batchAct(action) {
    const p = picked(), ok = p.filter((b) => canAct(action, b, user)), skip = p.length - ok.length;
    if (!ok.length) return toast("Tidak ada BKM terpilih yang bisa diproses.", "err");
    if (!confirm(`${ACTIONS[action].label} ${ok.length} BKM?` + (skip ? `\n${skip} BKM dilewati (status / hak akses tidak sesuai).` : ""))) return;
    actBtns.forEach((b) => (b.disabled = true));
    let done = 0; const fail = [];
    for (const b of ok) { try { await store.act(b, action, ""); done++; } catch (e) { fail.push(`${b.noBkm || fmtDateShort(b.tanggal)}: ${e.message}`); } }
    sel.clear();
    toast(`${done} BKM berhasil diproses${fail.length ? `, ${fail.length} gagal (${fail[0]})` : ""}.`, fail.length ? "err" : "ok");
    render();
  }
  const detailBtn = h("button", { class: "btn", title: "Semua isian Operation & Unit Kerja. Bila ada BKM dicentang, hanya yang dicentang.", onclick: () => {
    const src = sel.size ? picked() : rows;
    if (!src.length) return toast("Tidak ada data untuk diunduh.", "err");
    const c = exportDetailCsv(src, `detail-bkm-${listState.month}.csv`);
    toast(`Detail BKM diunduh (${src.length} BKM, ${c} baris).`);
  } }, "Download Detail");
  refreshBar();
  const selBar = rows.length ? h("div", { class: "card row", style: "padding:8px 12px;gap:8px" }, selInfo, actBtns, printBtn) : null;

  const newDate = h("input", { type: "date", value: todayISO() });
  const create = isMandor ? h("div", { class: "card row" },
    h("strong", {}, "Isi BKM"), newDate,
    h("button", { class: "btn pri", onclick: async () => {
      if (!newDate.value) return;
      const id = bkmId(user.nik, newDate.value);
      if (!(await store.getBkm(id))) { cur = newBkm(user, newDate.value, master); dirty = false; }
      go(`#/bkm/${encodeURIComponent(id)}`);
    } }, "Buka / Buat BKM"),
    h("button", { class: "btn", onclick: () => pickBkmModal({ mandorNik: user.nik, actions: [{ label: "Buka", cls: "pri", fn: (b) => go(`#/bkm/${encodeURIComponent(b.id)}`) }] }) }, "Pilih BKM terdaftar"),
    h("span", { class: "muted", style: "font-size:13px" }, "Satu BKM per mandor per tanggal. Anggota kemandoran otomatis dimuat.")) : null;

  // Ringkasan rekap untuk Admin
  const recSummary = rows.reduce((acc, b) => {
    const t = totals(b);
    acc.doc += 1;
    acc.hk += num(t.unitHk);
    acc.hm += num(t.unitHm);
    acc.out += num(t.unitOutput);
    if (b.status === "submitted") acc.submitted += 1;
    if (b.status === "checked") acc.checked += 1;
    if (b.status === "approved") acc.approved += 1;
    return acc;
  }, { doc: 0, hk: 0, hm: 0, out: 0, submitted: 0, checked: 0, approved: 0 });

  const adminSummaryCard = isAdmin ? h("div", { class: "card row sb", style: "margin-bottom:12px;gap:16px" },
    h("div", { class: "row", style: "gap:18px" },
      h("div", {}, h("div", { class: "muted", style: "font-size:12px" }, "Total BKM"), h("strong", {}, String(recSummary.doc))),
      h("div", {}, h("div", { class: "muted", style: "font-size:12px" }, "Diajukan"), h("strong", {}, String(recSummary.submitted))),
      h("div", {}, h("div", { class: "muted", style: "font-size:12px" }, "Diperiksa Asisten"), h("strong", {}, String(recSummary.checked))),
      h("div", {}, h("div", { class: "muted", style: "font-size:12px" }, "Disetujui"), h("strong", {}, String(recSummary.approved))),
      h("div", {}, h("div", { class: "muted", style: "font-size:12px" }, "Total HK Unit"), h("strong", {}, fmtNum(recSummary.hk))),
      h("div", {}, h("div", { class: "muted", style: "font-size:12px" }, "Total HM/KM"), h("strong", {}, fmtNum(recSummary.hm))),
      h("div", {}, h("div", { class: "muted", style: "font-size:12px" }, "Total Output"), h("strong", {}, fmtNum(recSummary.out)))
    )
  ) : null;

  let tbl;
  main.append(...[
    h("div", { class: "row sb", style: "margin-bottom:12px" },
      h("div", {},
        h("h1", {}, isAdmin ? "Rekap Inputan BKM Mandor" : "Daftar BKM"),
        h("span", { class: "muted" }, `${BULAN[+listState.month.slice(5) - 1]} ${listState.month.slice(0, 4)} · ${rows.length} dokumen`)
      ),
      h("div", { class: "row" }, divSel, mandorSel, status, month, detailBtn, exportBtn)
    ),
    adminSummaryCard,
    create,
    selBar,
    rows.length ? (tbl = h("table", { class: "list" },
      h("thead", {}, h("tr", {}, h("th", { style: "width:34px" }, h("input", { type: "checkbox", title: "Pilih semua", onchange: (e) => {
        rows.forEach((b) => (e.target.checked ? sel.add(b.id) : sel.delete(b.id)));
        $$("td.ck input", tbl).forEach((i) => (i.checked = e.target.checked)); refreshBar();
      } })), ["Tanggal", "No BKM", "Mandor", "Divisi", "Front", "Total HK", "Status"].map((t, i) => h("th", { class: (i > 2 && i < 6 ? "hm " : "") + (i === 5 ? "r" : "") }, t)))),
      h("tbody", {}, rows.map((b) => h("tr", { class: "click", onclick: () => go(`#/bkm/${encodeURIComponent(b.id)}`) },
        h("td", { class: "ck", onclick: (e) => e.stopPropagation() }, h("input", { type: "checkbox", checked: sel.has(b.id), onchange: (e) => { e.target.checked ? sel.add(b.id) : sel.delete(b.id); refreshBar(); } })),
        h("td", {}, fmtDateShort(b.tanggal)), h("td", {}, b.noBkm || "—"), h("td", {}, b.mandorNama),
        h("td", { class: "hm" }, b.divisi), h("td", { class: "hm" }, b.front), h("td", { class: "hm r" }, fmtNum(totals(b).unitHk)),
        h("td", {}, h("span", { class: `badge ${b.status}` }, STATUS_LABEL[b.status])))))
    )) : h("div", { class: "card empty" }, isMandor ? "Belum ada BKM pada filter ini." : "Tidak ada BKM pada filter ini.")].filter(Boolean));
}

// ------------------------------------------------------------------ editor BKM
function dataLists() {
  const m = master || {};
  const dl = (id, items) => h("datalist", { id }, items.map(([v, l]) => h("option", { value: v }, l)));
  return h("div", {},
    dl("dl-ops", (m.operations || []).map((o) => [o[0], `${o[1]} – ${o[2]}`])),
    dl("dl-pad", (m.paddocks || []).map((p) => [p[0], `${p[1]} · ${p[2]} ha · ${p[3].toLowerCase()}`])),
    dl("dl-emp", (m.employees || []).map((e) => [e[0], `${e[1]} · ${e[2]}`])),
    dl("dl-unit", (m.units || []).map((u) => [u[0], u[1]])),
    dl("dl-imp", (m.implements || []).map((i) => [i[0], i[1]])),
    dl("dl-uom", UOM.map((u) => [u, ""])),
    dl("dl-front", [...new Set((m.mandors || []).map((x) => x.front).filter(Boolean))].map((f) => [f, ""])));
}

async function editorView(main, id) {
  if (!cur || cur.id !== id) { cur = await store.getBkm(id); dirty = false; }
  if (!cur) { main.append(h("div", { class: "banner bad" }, "BKM tidak ditemukan.")); return; }
  const b = cur;
  const edit = canEdit(b, user);
  const empBy = Object.fromEntries((master?.employees || []).map((e) => [e[0], e]));
  const padBy = Object.fromEntries((master?.paddocks || []).map((p) => [p[0], p]));
  const opBy = Object.fromEntries((master?.operations || []).map((o) => [o[0], o]));
  const mark = () => { dirty = true; stat.textContent = "Ada perubahan belum disimpan"; };
  const stat = h("span", { class: "st" }, "");

  // ---- kolom
  const opCols = [
    ["code", "Opr Code", { list: "dl-ops", w2: 1, on: (r, el, row) => { const o = opBy[String(el.value).trim()]; if (o) { r.code = o[0]; r.desc = o[1]; row.querySelector('[data-k="desc"]').value = o[1]; } } }],
    ["desc", "Desc", { w2: 1 }],
    ["paddock", "Paddock", { list: "dl-pad", on: (r, el, row) => { const p = padBy[String(el.value).trim()]; if (p) { r.luas = p[2]; row.querySelector('[data-k="luas"]').value = p[2]; } } }],
    ["luas", "Luas Area", { type: "number" }],
    ["hk", "Jml HK", { type: "number" }],
    ["uom", "UoM", { list: "dl-uom" }],
    ["output", "Output", { type: "number" }],
    ["wo", "No WO", {}],
    ["ket", "Keterangan", { w2: 1 }],
  ];
  const unitCols = [
    ["paddock", "Paddock", { list: "dl-pad" }],
    ["nik", "NIK", { list: "dl-emp", on: (r, el, row) => { const e = empBy[String(el.value).trim()]; if (e) { r.nik = e[0]; r.nama = e[1]; row.querySelector('[data-k="nama"]').value = e[1]; } } }],
    ["nama", "Nama", { w2: 1 }],
    ["absen", "Kode Absensi", { select: ABSENSI, on: (r, el, row) => {
      const hk = row.querySelector('[data-k="hk"]');
      if (["K", "KL"].includes(r.absen) && !r.hk) { r.hk = 1; hk.value = 1; } else if (["M", "S", "C", "P1"].includes(r.absen)) { r.hk = ""; hk.value = ""; }
    } }],
    ["hk", "Jumlah HK", { type: "number" }],
    ["unit", "No Unit", { list: "dl-unit" }],
    ["wo", "No WO", {}],
    ["implement", "No Implement", { list: "dl-imp" }],
    ["hm", "Jumlah HM/KM", { type: "number" }],
    ["output", "Output", { type: "number" }],
    ["ket", "Keterangan", { w2: 1 }],
  ];

  const cell = (row, r, [k, label, o]) => {
    let el;
    if (o.select) {
      el = h("select", { "data-k": k, disabled: !edit }, h("option", { value: "" }, ""), o.select.map((v) => h("option", { value: v, title: ABSENSI_LABEL[v] }, `${v}`)));
      el.value = r[k] ?? "";
    } else {
      el = h("input", { "data-k": k, type: o.type === "number" ? "number" : "text", step: o.type === "number" ? "any" : null, inputmode: o.type === "number" ? "decimal" : null, list: o.list, value: r[k] ?? "", readonly: !edit, autocomplete: "off" });
    }
    const upd = () => { r[k] = o.type === "number" ? (el.value === "" ? "" : num(el.value)) : el.value; mark(); sums(); };
    el.addEventListener(o.select ? "change" : "input", upd);
    el.addEventListener("change", () => { r[k] = o.type === "number" ? (el.value === "" ? "" : num(el.value)) : el.value; o.on?.(r, el, row); mark(); sums(); });
    return h("td", { "data-l": label, class: o.w2 ? "w2" : "" }, el);
  };

  const buildTable = (name, arr, cols, mk, foot) => {
    const tb = h("tbody");
    const draw = () => {
      tb.replaceChildren(...arr.map((r, i) => {
        const tr = h("tr");
        tr.append(h("td", { class: "n" }, String(i + 1)), ...cols.map((c) => cell(tr, r, c)));
        tr.append(h("td", { class: "x" }, edit ? h("button", { title: "Hapus baris", onclick: () => { arr.splice(i, 1); if (!arr.length) arr.push(mk()); mark(); draw(); sums(); } }, "✕") : null));
        return tr;
      }));
    };
    draw();
    const wrap = h("div", { class: "ed-wrap" }, h("table", { class: "ed" },
      h("thead", {}, h("tr", {}, h("th", {}, "No"), cols.map((c) => h("th", {}, c[1])), h("th", {}, ""))),
      tb, h("tfoot", {}, foot())));
    return { wrap, draw, add: () => { arr.push(mk()); mark(); draw(); tb.lastChild.querySelector("input,select")?.focus(); } };
  };

  const fo = {}; // sel total
  const footOps = () => h("tr", {}, h("td", { colspan: 5, style: "text-align:right" }, "Total"), (fo.opsHk = h("td", {})), h("td", {}), (fo.opsOut = h("td", {})), h("td", { colspan: 3 }));
  const footUn = () => h("tr", {}, h("td", { colspan: 5, style: "text-align:right" }, "Total"), (fo.unHk = h("td", {})), h("td", { colspan: 3 }), (fo.unHm = h("td", {})), (fo.unOut = h("td", {})), h("td", { colspan: 2 }));
  const sums = () => { const t = totals(b); fo.opsHk.textContent = fmtNum(t.opsHk); fo.opsOut.textContent = fmtNum(t.opsOutput); fo.unHk.textContent = fmtNum(t.unitHk); fo.unHm.textContent = fmtNum(t.unitHm); fo.unOut.textContent = fmtNum(t.unitOutput); };

  const T1 = buildTable("ops", b.ops, opCols, emptyOp, footOps);
  const T2 = buildTable("units", b.units, unitCols, emptyUnit, footUn);
  sums();

  const field = (label, val, o = {}) => h("label", { class: "f" }, label, h("input", { value: val ?? "", readonly: o.ro ?? true, list: o.list, oninput: o.set ? (e) => { o.set(e.target.value); mark(); } : null }));

  // ---- aksi
  const persist = async () => {
    const saved = await store.saveBkm(cleanBkm(b));
    Object.assign(b, saved);
    if (!b.ops.length) b.ops.push(emptyOp()); if (!b.units.length) b.units.push(emptyUnit());
    dirty = false; return saved;
  };
  const btnSave = h("button", { class: "btn", onclick: async () => { try { await persist(); toast("Tersimpan."); render(); } catch (e) { toast(e.message, "err"); } } }, "Simpan");
  const doAct = (action) => async () => {
    let note = "";
    if (action === "return") { note = prompt("Catatan pengembalian (alasan):"); if (note === null) return; }
    if (action === "submit") {
      const w = validate(cleanBkm(b));
      if (w.length && !confirm("Periksa dulu:\n\n• " + w.slice(0, 8).join("\n• ") + (w.length > 8 ? `\n… (+${w.length - 8})` : "") + "\n\nTetap ajukan?")) return;
    }
    try {
      if (edit) await persist();
      const out = await store.act(b, action, note);
      cur = out; dirty = false; toast(`${ACTIONS[action].label} berhasil.`); render();
    } catch (e) { toast(e.message, "err"); }
  };
  const bar = h("div", { class: "bar" }, stat,
    h("button", { class: "btn", onclick: () => previewModal(cleanBkm(b)) }, "Pratinjau / Cetak"),
    edit ? btnSave : null,
    edit && canAct("submit", b, user) ? h("button", { class: "btn pri", onclick: doAct("submit") }, "Ajukan") : null,
    ["check", "approve", "return"].filter((a) => canAct(a, b, user)).map((a) => h("button", { class: `btn ${a === "approve" ? "ok" : a === "return" ? "bad" : "pri"}`, onclick: doAct(a) }, ACTIONS[a].label)),
    (user.role === "admin" || (user.role === "mandor" && b.status === "draft" && b.noBkm)) ? h("button", { class: "btn bad", onclick: async () => { if (confirm("Hapus BKM ini?")) { await store.deleteBkm(b.id); dirty = false; cur = null; go("#/"); } } }, "Hapus") : null);

  // ---- bantu: salin dari BKM terdaftar / muat kemandoran
  const applyCopy = (prev) => {
    if (!confirm(`Salin pekerjaan & unit kerja dari BKM ${fmtDateShort(prev.tanggal)}? Isian saat ini diganti (output & HM dikosongkan).`)) return false;
    b.ops.splice(0, b.ops.length, ...prev.ops.map((o) => ({ ...o, hk: "", output: "", ket: "" })), ...(prev.ops.length ? [] : [emptyOp()]));
    b.units.splice(0, b.units.length, ...prev.units.map((u) => ({ ...u, absen: "K", hk: 1, hm: "", output: "", ket: "" })), ...(prev.units.length ? [] : [emptyUnit()]));
    mark(); T1.draw(); T2.draw(); sums(); toast("Disalin dari " + fmtDateShort(prev.tanggal)); return true;
  };
  const pickBtn = h("button", { class: "btn sm", onclick: () => pickBkmModal({
    mandorNik: b.mandorNik, excludeId: b.id,
    actions: [
      { label: "Buka", cls: "", fn: (x) => { if (dirty && !confirm("Perubahan belum disimpan akan hilang. Buka BKM ini?")) return false; dirty = false; go(`#/bkm/${encodeURIComponent(x.id)}`); } },
      ...(edit ? [{ label: "Salin isi", cls: "pri", fn: (x) => applyCopy(x) }] : []),
    ] }) }, "Pilih BKM terdaftar");
  const tools = h("div", { class: "row", style: "margin:0 0 8px" }, pickBtn, ...(edit ? [
    h("button", { class: "btn sm", onclick: () => {
      const have = new Set(b.units.map((u) => u.nik));
      const add = (master?.crews?.[b.mandorNik] || []).filter((n) => !have.has(n));
      if (!add.length) return toast("Semua anggota kemandoran sudah ada.");
      if (b.units.length === 1 && Object.values(b.units[0]).every((v) => v === "")) b.units.length = 0;
      add.forEach((n) => b.units.push({ ...emptyUnit(), nik: n, nama: empBy[n]?.[1] || "", absen: "K", hk: 1 }));
      mark(); T2.draw(); sums(); toast(`${add.length} anggota ditambahkan.`);
    } }, "Muat anggota kemandoran"),
    h("button", { class: "btn sm", onclick: async () => {
      const prev = (await store.listBkm({ mandorNik: b.mandorNik, month: b.tanggal.slice(0, 7) })).filter((x) => x.tanggal < b.tanggal)[0]
        || (await store.listBkm({ mandorNik: b.mandorNik, month: new Date(new Date(b.tanggal).setMonth(new Date(b.tanggal).getMonth() - 1)).toISOString().slice(0, 7) }))[0];
      if (!prev) return toast("Belum ada BKM sebelumnya.", "err");
      applyCopy(prev);
    } }, "Salin dari BKM sebelumnya")] : []));

  main.append(...[dataLists(),
    h("div", { class: "row sb", style: "margin-bottom:10px" }, h("div", {}, h("h1", {}, "BKM · " + fmtDate(b.tanggal)), h("a", { href: "#/", class: "muted" }, "← Daftar BKM")), h("span", { class: `badge ${b.status}` }, STATUS_LABEL[b.status])),
    b.status === "returned" && b.returnNote ? h("div", { class: "banner bad" }, h("strong", {}, "Dikembalikan: "), b.returnNote) : null,
    h("div", { class: "card hdr-grid" },
      field("Divisi", b.divisi), field("Tanggal", fmtDate(b.tanggal)),
      field("Front", b.front, { ro: !edit, list: "dl-front", set: (v) => (b.front = v) }),
      field("Mandor", `${b.mandorNik} - ${b.mandorNama}`), field("No BKM", b.noBkm || "(otomatis saat disimpan)")),
    tools,
    h("div", { class: "sec-h" }, h("h2", {}, "Operation"), edit ? h("button", { class: "btn sm", onclick: T1.add }, "+ Baris") : null), T1.wrap,
    h("div", { class: "sec-h" }, h("h2", {}, "Unit Kerja"), edit ? h("button", { class: "btn sm", onclick: T2.add }, "+ Baris") : null), T2.wrap,
    h("p", { class: "muted", style: "font-size:12px;margin-top:10px" }, "Kode Absensi: K Kerja · KL Kerja Libur · M Mangkir · S Sakit · C Cuti · P1 Ijin Pribadi. Seluruh karyawan tetap harus dicantumkan sesuai aktual absensi; yang tidak tercatat otomatis dianggap Mangkir."),
    b.history?.length ? h("details", { class: "muted", style: "font-size:13px" }, h("summary", {}, "Riwayat"), h("ul", {}, b.history.map((x) => h("li", {}, `${new Date(x.at).toLocaleString("id-ID")} – ${x.by}: ${ACTIONS[x.action]?.label || x.action}${x.note ? " (" + x.note + ")" : ""}`)))) : null,
    bar].filter(Boolean));
}

// ------------------------------------------------------------------ pilih BKM terdaftar
// actions: [{ label, cls, fn(bkm) }] ; fn yang mengembalikan false = modal tetap terbuka.
async function pickBkmModal({ mandorNik, excludeId, actions }) {
  const body = h("div", { style: "max-height:60vh;overflow:auto" }, h("p", { class: "muted" }, "Memuat…"));
  const search = h("input", { type: "search", placeholder: "Cari tanggal / No BKM / front / status…", style: "width:100%;margin:10px 0" });
  const bg = h("div", { class: "modal-bg" }, h("div", { class: "modal", style: "max-width:760px;margin-top:8vh;padding:16px" },
    h("div", { class: "row sb" }, h("h2", {}, "BKM terdaftar"), h("button", { class: "btn sm", onclick: () => bg.remove() }, "Tutup")),
    search, body));
  bg.addEventListener("click", (e) => { if (e.target === bg) bg.remove(); });
  document.body.append(bg);
  let all = [];
  const draw = () => {
    const needle = search.value.trim().toLowerCase();
    const rows = all.filter((b) => !needle || [b.tanggal, fmtDateShort(b.tanggal), b.noBkm, b.front, STATUS_LABEL[b.status]].join(" ").toLowerCase().includes(needle));
    body.replaceChildren(rows.length ? h("table", { class: "list" },
      h("thead", {}, h("tr", {}, ["Tanggal", "No BKM", "Front", "Total HK", "Status", ""].map((t) => h("th", {}, t)))),
      h("tbody", {}, rows.slice(0, 100).map((b) => h("tr", {},
        h("td", {}, fmtDateShort(b.tanggal)), h("td", {}, b.noBkm || "—"), h("td", {}, b.front || ""), h("td", { class: "r" }, fmtNum(totals(b).unitHk)),
        h("td", {}, h("span", { class: `badge ${b.status}` }, STATUS_LABEL[b.status])),
        h("td", {}, h("div", { class: "row", style: "gap:6px;flex-wrap:nowrap" }, actions.map((a) => h("button", { class: `btn sm ${a.cls || ""}`, onclick: async () => { if ((await a.fn(b)) !== false) bg.remove(); } }, a.label))))))))
      : h("div", { class: "empty" }, "Belum ada BKM terdaftar."));
  };
  try { all = (await store.listBkm({ mandorNik })).filter((b) => b.id !== excludeId); draw(); }
  catch (e) { body.replaceChildren(h("div", { class: "banner bad" }, e.message)); }
  search.addEventListener("input", draw); search.focus();
}

// ------------------------------------------------------------------ pratinjau & cetak
export function printBatch(list) {
  $("#print-root").innerHTML = list.map(renderSheet).join("");
  setTimeout(() => window.print(), 50);
}

export function printBkm(b) {
  $("#print-root").innerHTML = renderSheet(b);
  setTimeout(() => window.print(), 50);
}

function previewModal(b) {
  const holder = h("div", { class: "preview-scroll" });
  holder.innerHTML = renderSheet(b);
  const bg = h("div", { class: "modal-bg" }, h("div", { class: "modal" },
    h("div", { class: "modal-h" }, h("strong", {}, "Pratinjau cetak · A4 Landscape"), h("span", { class: "muted", style: "font-size:13px" }, "Cetak → pilih “Simpan sebagai PDF” untuk unduh PDF"), h("div", { class: "sp" }),
      h("button", { class: "btn pri", onclick: () => printBkm(b) }, "Cetak / PDF"), h("button", { class: "btn", onclick: () => bg.remove() }, "Tutup")), holder));
  document.body.append(bg);
  const page = $(".sheet-page", holder);
  const fit = () => { const k = Math.min(1, (holder.clientWidth - 28) / page.offsetWidth); page.style.zoom = k; };
  requestAnimationFrame(fit); window.addEventListener("resize", fit);
  bg.addEventListener("click", (e) => { if (e.target === bg) bg.remove(); });
}

// ------------------------------------------------------------------ admin
async function adminView(main) {
  cur = null; dirty = false;
  const tabs = ["Pengguna", "Master Data", "Pengaturan"];
  const state = adminView.tab ?? 0;
  const body = h("div");
  main.append(h("h1", { style: "margin-bottom:10px" }, "Admin"),
    h("div", { class: "tabs" }, tabs.map((t, i) => h("button", { class: i === state ? "on" : "", onclick: () => { adminView.tab = i; render(); } }, t))), body);
  if (state === 0) await adminUsers(body); else if (state === 1) adminMaster(body); else await adminSettings(body);
}

function checkPasswordModal(u) {
  const pwVal = u.password || u.initialPassword || u.pass || "";
  const hasStoredPw = Boolean(pwVal);
  const shown = h("input", {
    type: "text",
    value: hasStoredPw ? pwVal : "(Password terenkripsi / tidak tersimpan di profil)",
    readonly: true,
    style: "font-family:monospace"
  });
  const newPw = h("input", {
    type: "text",
    autocomplete: "new-password",
    placeholder: "Kosongkan jika hanya cek, atau isi password baru (min. 6)"
  });

  const bg = h("div", { class: "modal-bg" }, h("div", { class: "modal sm" },
    h("h2", {}, `Cek Password · ${u.nama}`),
    h("p", { class: "muted", style: "font-size:13px;margin:6px 0 12px" }, `NIK: ${u.nik} · Role: ${ROLE_LABEL[u.role] || u.role}`),
    h("label", { class: "f", style: "margin-bottom:10px" }, "Password / Status", shown),
    h("label", { class: "f", style: "margin-bottom:14px" }, "Set Password Baru (opsional)", newPw),
    h("div", { class: "row", style: "justify-content:space-between" },
      h("button", {
        class: "btn sm",
        onclick: async () => {
          if (!hasStoredPw) return toast("Tidak ada teks password tersimpan untuk disalin.", "err");
          try { await navigator.clipboard.writeText(pwVal); toast("Password disalin."); } catch { toast("Gagal menyalin.", "err"); }
        }
      }, "Salin"),
      h("div", { class: "row" },
        h("button", { class: "btn", onclick: () => bg.remove() }, "Tutup"),
        h("button", {
          class: "btn pri",
          onclick: async () => {
            const val = newPw.value.trim();
            if (!val) return bg.remove();
            if (val.length < 6) return toast("Minimal 6 karakter.", "err");
            try {
              const patch = { password: val };
              if (typeof store.resetUserPassword === "function") await store.resetUserPassword(u.uid, val);
              else await store.updateUser(u.uid, patch);
              toast("Password diperbarui.");
              bg.remove();
              render();
            } catch (e) { toast(e.message, "err"); }
          }
        }, "Simpan")
      )
    )
  ));
  document.body.append(bg);
}

function editUserModal(u, divs) {
  const nikIn = h("input", { value: u.nik || "", required: true });
  const namaIn = h("input", { value: u.nama || "", required: true });
  const roleSel = h("select", {}, Object.entries(ROLE_LABEL).map(([k, v]) => h("option", { value: k }, v)));
  roleSel.value = u.role || "mandor";
  const divIn = h("input", { list: "dl-div", value: u.divisi || "", placeholder: "Divisi" });
  const frontIn = h("input", { value: u.front || "", placeholder: "Front (opsional)" });
  const pwIn = h("input", { type: "text", placeholder: "Kosongkan jika tidak diubah" });

  const bg = h("div", { class: "modal-bg" }, h("div", { class: "modal sm" },
    h("h2", {}, "Edit Pengguna"),
    h("div", { style: "display:grid;gap:10px;margin:12px 0" },
      h("label", { class: "f" }, "NIK", nikIn),
      h("label", { class: "f" }, "Nama", namaIn),
      h("label", { class: "f" }, "Role", roleSel),
      h("label", { class: "f" }, "Divisi", divIn),
      h("label", { class: "f" }, "Front", frontIn),
      h("label", { class: "f" }, "Reset Password (opsional)", pwIn)
    ),
    h("div", { class: "row", style: "justify-content:flex-end" },
      h("button", { class: "btn", onclick: () => bg.remove() }, "Batal"),
      h("button", {
        class: "btn pri",
        onclick: async () => {
          const roleVal = roleSel.value;
          const divVal = divIn.value.trim();
          if (NEED_DIVISI.includes(roleVal) && !divVal) {
            return toast(`${ROLE_LABEL[roleVal]} wajib mengisi Divisi.`, "err");
          }
          const patch = {
            nik: nikIn.value.trim(),
            nama: namaIn.value.trim(),
            role: roleVal,
            divisi: roleVal === "admin" ? "" : divVal,
            front: frontIn.value.trim()
          };
          if (pwIn.value.trim()) {
            if (pwIn.value.trim().length < 6) return toast("Password minimal 6 karakter.", "err");
            patch.password = pwIn.value.trim();
          }
          try {
            await store.updateUser(u.uid, patch);
            toast("Pengguna diperbarui.");
            bg.remove();
            render();
          } catch (e) { toast(e.message, "err"); }
        }
      }, "Simpan")
    )
  ));
  document.body.append(bg);
}

// Tambah banyak akun sekaligus dari daftar (tempel dari Excel / ketik). Password yang diterbitkan ditampilkan SEKALI di sini
// untuk disalin / diunduh; tidak disimpan di database (Firebase hanya menyimpan hash-nya).
function bulkAccountsCard() {
  const ALIAS = { fuelman: "fuelman", "petugas gudang": "gudang", gudang: "gudang", warehouse: "gudang", admin: "staf_admin", "super admin": "admin", mandor: "mandor", asisten: "asisten", manager: "manager" };
  const ta = h("textarea", { rows: 7, style: "width:100%;font-family:monospace;font-size:13px", placeholder: "NIK ; Nama ; Role ; Divisi ; Password\n1001 ; Budi ; Fuelman ; Fuel Station ; fuel1234\n1002 ; ; Petugas Gudang ; ; (Nama/Divisi kosong = ambil dari Daftar Karyawan, Password kosong = dibuat acak)\n1003 ; Sari ; Admin ; ; admin1234" });
  const out = h("div");
  const randPw = () => { const c = "abcdefghjkmnpqrstuvwxyz23456789"; return [...crypto.getRandomValues(new Uint8Array(8))].map((x) => c[x % c.length]).join(""); };
  const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const run = async (btn) => {
    const lines = ta.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return toast("Isi daftar akun dulu.", "err");
    btn.disabled = true; const res = [];
    for (const line of lines) {
      const sep = line.includes("\t") ? "\t" : line.includes(";") ? ";" : ",";
      let [nik = "", nama = "", roleTxt = "", divisi = "", password = ""] = line.split(sep).map((x) => x.trim());
      if (/^nik$/i.test(nik)) continue;   // baris judul
      const emp = (master?.employees || []).find((e) => e[0] === nik);
      nama ||= emp?.[1] || ""; divisi ||= emp?.[3] || "";
      const role = ALIAS[roleTxt.toLowerCase()];
      let status = "Dibuat";
      if (!nik || !nama) status = "NIK / Nama kosong (NIK tidak ada di Daftar Karyawan)";
      else if (!role) status = `Role "${roleTxt}" tidak dikenal`;
      else if (NEED_DIVISI.includes(role) && !divisi) status = "Divisi wajib diisi";
      else {
        password ||= randPw();
        if (password.length < 6) status = "Password minimal 6 karakter";
        else { try { await store.createUser({ nik, nama, role, divisi: role === "admin" ? "" : divisi, front: "", password }); } catch (e) { status = e.message; } }
      }
      res.push({ nik, nama, role: ROLE_LABEL[role] || roleTxt, divisi: role === "admin" ? "" : divisi, password: status === "Dibuat" ? password : "", status });
    }
    btn.disabled = false;
    const ok = res.filter((r) => r.status === "Dibuat");
    const asText = () => ["NIK\tNama\tRole\tDivisi\tPassword", ...ok.map((r) => [r.nik, r.nama, r.role, r.divisi, r.password].join("\t"))].join("\n");
    out.replaceChildren(
      h("p", { class: "banner warn", style: "margin:12px 0 8px" }, `${ok.length} akun dibuat, ${res.length - ok.length} gagal. Password hanya tampil di sini — salin atau unduh sekarang; tidak disimpan di database dan hilang saat halaman dimuat ulang.`),
      h("table", { class: "list" }, h("thead", {}, h("tr", {}, ["NIK", "Nama", "Role", "Divisi", "Password", "Status"].map((t) => h("th", {}, t)))),
        h("tbody", {}, res.map((r) => h("tr", {}, h("td", {}, r.nik), h("td", {}, r.nama), h("td", {}, r.role), h("td", {}, r.divisi), h("td", { style: "font-family:monospace" }, r.password), h("td", { style: r.status === "Dibuat" ? "" : "color:#c0392b" }, r.status))))),
      h("div", { class: "row", style: "margin-top:10px" },
        h("button", { class: "btn", onclick: async () => { try { await navigator.clipboard.writeText(asText()); toast("Daftar disalin."); } catch { toast("Gagal menyalin.", "err"); } } }, "Salin daftar"),
        h("button", { class: "btn", onclick: () => {
          const csv = "\ufeff" + ["NIK,Nama,Role,Divisi,Password", ...ok.map((r) => [r.nik, r.nama, r.role, r.divisi, r.password].map(csvCell).join(","))].join("\r\n");
          const a = h("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), download: "daftar-akun-baru.csv" }); document.body.append(a); a.click(); a.remove();
        } }, "Unduh CSV"),
        h("button", { class: "btn", onclick: () => render() }, "Segarkan tabel pengguna")));
  };
  return h("div", { class: "card" }, h("h2", { style: "margin-bottom:6px" }, "Tambah akun dari daftar (Fuelman, Petugas Gudang, Admin, dll.)"),
    h("p", { class: "muted", style: "font-size:13px;margin:0 0 8px" }, "Satu baris per akun: NIK ; Nama ; Role ; Divisi ; Password. Boleh tempel langsung dari Excel (kolom dipisah Tab). Role: Fuelman, Petugas Gudang, Admin, Mandor, Asisten, Manager, Super Admin."),
    ta, h("div", { class: "row", style: "margin-top:8px" }, h("button", { class: "btn pri", onclick: (e) => run(e.target) }, "Buat semua akun")), out);
}

async function adminUsers(body) {
  const users = (await store.listUsers()).sort((a, b) => a.role.localeCompare(b.role) || a.nama.localeCompare(b.nama));
  const have = new Set(users.map((u) => u.nik));
  const missing = (master?.mandors || []).filter((m) => !have.has(m.nik));
  const divs = [...new Set((master?.mandors || []).map((m) => m.divisi).filter(Boolean))];

  const f = { nik: h("input", { placeholder: "NIK" }), nama: h("input", { placeholder: "Nama" }), role: h("select", {}, Object.entries(ROLE_LABEL).map(([k, v]) => h("option", { value: k }, v))),
    divisi: h("input", { list: "dl-div", placeholder: "Divisi" }), front: h("input", { placeholder: "Front (opsional)" }), pw: h("input", { placeholder: "Password awal", type: "text" }) };
  f.nik.addEventListener("change", () => { const e = (master?.employees || []).find((x) => x[0] === f.nik.value.trim()); if (e) { f.nama.value = e[1]; f.divisi.value = e[3]; } });
  const bulkPw = h("input", { placeholder: "Password awal semua (min. 6)", style: "min-width:220px" });

  body.append(...[
    h("datalist", { id: "dl-div" }, divs.map((d) => h("option", { value: d }))),
    h("div", { class: "card" }, h("h2", { style: "margin-bottom:10px" }, "Buat akun"),
      h("div", { class: "row" }, f.nik, f.nama, f.role, f.divisi, f.front, f.pw,
        h("button", { class: "btn pri", onclick: async () => {
          if (NEED_DIVISI.includes(f.role.value) && !f.divisi.value.trim()) return toast(`${ROLE_LABEL[f.role.value]} wajib mengisi Divisi.`, "err");
          try { await store.createUser({ nik: f.nik.value.trim(), nama: f.nama.value.trim(), role: f.role.value, divisi: f.divisi.value.trim(), front: f.front.value.trim(), password: f.pw.value });
            toast("Akun dibuat."); render(); } catch (e) { toast(e.message, "err"); }
        } }, "Buat")),
      h("p", { class: "muted", style: "font-size:12px;margin:8px 0 0" }, "Asisten & Manager wajib mengisi Divisi (hanya melihat/menyetujui BKM divisinya). Fuelman, Petugas Gudang & Admin juga wajib mengisi Divisi (hanya memakai Daily Activity; DAR mereka dilihat Asisten/Manager divisi tersebut). Super Admin tidak perlu divisi.")),
    bulkAccountsCard(),
    missing.length ? h("div", { class: "card row" }, h("strong", {}, `${missing.length} mandor di Master Data belum punya akun`), bulkPw,
      h("button", { class: "btn pri", onclick: async (ev) => {
        if (bulkPw.value.length < 6) return toast("Isi password awal (min. 6 karakter).", "err");
        ev.target.disabled = true; let ok = 0;
        for (const m of missing) { try { await store.createUser({ nik: m.nik, nama: m.nama, role: "mandor", divisi: m.divisi, front: m.front, password: bulkPw.value }); ok++; } catch (e) { toast(`${m.nama}: ${e.message}`, "err"); } }
        toast(`${ok} akun mandor dibuat.`); render();
      } }, "Buat akun semua mandor")) : null,
    h("table", { class: "list" },
      h("thead", {}, h("tr", {}, ["NIK", "Nama", "Role", "Divisi", "Front", "Aktif", "Aksi"].map((t) => h("th", {}, t)))),
      h("tbody", {}, users.map((u) => h("tr", {},
        h("td", {}, u.nik),
        h("td", {}, u.nama),
        h("td", {}, ROLE_LABEL[u.role]),
        h("td", {}, u.divisi),
        h("td", {}, u.front),
        h("td", {}, h("input", { type: "checkbox", checked: u.active !== false, onchange: (e) => store.updateUser(u.uid, { active: e.target.checked }).then(() => toast("Diperbarui.")).catch((x) => toast(x.message, "err")) })),
        h("td", {}, h("div", { class: "row", style: "gap:6px" },
          h("button", { class: "btn sm", onclick: () => editUserModal(u, divs) }, "Edit"),
          h("button", { class: "btn sm", onclick: () => checkPasswordModal(u) }, "Cek Password")
        ))
      ))))].filter(Boolean));
}

function adminMaster(body) {
  const m = master;
  const info = m ? h("p", {}, `Master aktif: ${m.mandors?.length || 0} mandor · ${m.employees?.length || 0} karyawan · ${Object.keys(m.crews || {}).length} kemandoran · ${m.operations?.length || 0} kode operasi · ${m.paddocks?.length || 0} paddock · ${m.units?.length || 0} unit · ${m.implements?.length || 0} implement`, h("br"), h("span", { class: "muted" }, `Sumber: ${m.source || "-"} · dibuat ${m.generated || "-"}`)) : h("p", { class: "banner warn" }, "Master Data belum diimpor. Anda bisa mengisinya manual lewat tombol Tambah di bawah, atau impor dari Excel.");
  const bar = h("i"); const prog = h("div", { class: "progress", style: "display:none;margin-top:10px" }, bar);
  const file = h("input", { type: "file", accept: "application/json,.json" });
  body.append(h("div", { class: "card" }, h("h2", { style: "margin-bottom:8px" }, "Master Data"), info,
    h("p", { class: "muted", style: "font-size:13px;margin:0" }, "Data di bawah langsung tersimpan ke database setiap kali Anda menambah, mengubah, atau menghapus.")));
  adminMasterEditor(body, master, { setMaster: (x) => { master = x; } });
  body.append(h("details", { class: "card" }, h("summary", { style: "cursor:pointer;font-weight:600" }, "Impor dari Excel (master.json)"),
    h("p", { class: "muted", style: "font-size:13px" }, "Buat file master.json dari Excel database dengan: python3 tools/build_master.py <file.xlsx> private/master.json. Impor akan MENIMPA semua data master, termasuk perubahan manual."),
    h("div", { class: "row" }, file, h("button", { class: "btn pri", onclick: async () => {
      if (!file.files[0]) return toast("Pilih file master.json.", "err");
      if (!confirm("Impor akan menimpa seluruh Master Data (termasuk edit manual). Lanjutkan?")) return;
      try {
        const data = JSON.parse(await file.files[0].text());
        if (!data.mandors || !data.employees) throw new Error("Format master.json tidak dikenali.");
        prog.style.display = ""; await store.importMaster(data, (p) => (bar.style.width = `${p * 100}%`));
        master = await store.loadMaster(); toast("Master Data diimpor."); render();
      } catch (e) { toast(e.message, "err"); }
    } }, "Impor ke database")), prog));
}

async function adminSettings(body) {
  const divs = [...new Set([...(master?.mandors || []).map((m) => m.divisi), ...Object.keys(settings.divCodes || {})].filter(Boolean))];
  const inputs = Object.fromEntries(divs.map((d) => [d, h("input", { value: settings.divCodes?.[d] || "", style: "width:70px", maxlength: 3 })]));
  body.append(h("div", { class: "card" }, h("h2", { style: "margin-bottom:8px" }, "Kode divisi untuk nomor BKM"),
    h("p", { class: "muted", style: "font-size:13px" }, "Format: BKM-G-<kode>-<urut 6 digit>, mis. BKM-G-01-000025. Urutan berjalan per kode divisi."),
    divs.map((d) => h("div", { class: "row", style: "margin:6px 0" }, h("span", { style: "min-width:240px" }, d), inputs[d])),
    h("button", { class: "btn pri", style: "margin-top:8px", onclick: async () => {
      settings = { ...settings, divCodes: Object.fromEntries(divs.map((d) => [d, inputs[d].value.trim()]).filter(([, v]) => v)) };
      try { await store.saveSettings(settings); toast("Disimpan."); } catch (e) { toast(e.message, "err"); }
    } }, "Simpan")));
}
