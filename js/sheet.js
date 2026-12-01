// Lembar cetak BKM - meniru tata letak sheet "BKM-mandor" (A4 landscape, kolom B..Q, 16 kolom).
import { esc, fmtDate, fmtNum } from "./util.js";
import { COMPANY, FORM_TITLE, ROWS_OPS, ROWS_UNIT } from "./config.js";
import { totals } from "./model.js";

// Lebar kolom B..Q persis dari file Excel. Kolom L (No WO) disembunyikan di form asli, jadi tidak dicetak;
// No WO ditampilkan di header seperti contoh BKM-Contoh.
const W = [7.9, 1.45, 13, 25.45, 23.36, 11.82, 11.18, 10.27, 8.91, 10.27, 10.18, 1.63, 8.63, 8.82, 35.45];
const WT = W.reduce((a, b) => a + b, 0);

const td = (txt, { span = 1, rows = 1, cls = "" } = {}) =>
  `<td${span > 1 ? ` colspan="${span}"` : ""}${rows > 1 ? ` rowspan="${rows}"` : ""}${cls ? ` class="${cls}"` : ""}>${txt ?? ""}</td>`;
const blank = (n) => (n > 0 ? td("", { span: n, cls: "nb" }) : "");
const spacer = (h = "gap") => `<tr class="${h}"><td colspan="16" class="nb"></td></tr>`;

function opRow(i, r) {
  r = r || {};
  return `<tr>${td(i)}${td(esc(r.code), { span: 2 })}${td(esc(r.desc), { span: 2, cls: "l" })}${td(esc(r.paddock))}${td(fmtNum(r.luas))}` +
    `${td(fmtNum(r.hk))}${td(esc(r.uom))}${td(fmtNum(r.output))}${td(esc(r.ket), { span: 5, cls: "l" })}</tr>`;
}

function unitRow(i, r) {
  r = r || {};
  return `<tr>${td(i)}${td(esc(r.paddock), { span: 2 })}${td(esc(r.nik))}${td(esc(r.nama), { span: 3, cls: "l" })}${td(esc(r.absen))}` +
    `${td(fmtNum(r.hk))}${td(esc(r.unit))}${td(esc(r.implement))}${td(fmtNum(r.hm), { span: 2 })}${td(fmtNum(r.output))}${td(esc(r.ket), { cls: "l" })}</tr>`;
}

function sign(role, person, at, stamp) {
  const body = person
    ? `<div class="sg-name">${esc(person.nama)}</div><div class="sg-meta">${stamp} ${esc(at ? new Date(at).toLocaleDateString("id-ID") : "")}</div>`
    : "";
  return `<div class="sg">${body}</div>`;
}

export function renderSheet(b) {
  const t = totals(b);
  const opRows = Math.max(ROWS_OPS, b.ops.length);
  const unRows = Math.max(ROWS_UNIT, b.units.length);
  const ops = Array.from({ length: opRows }, (_, i) => opRow(i + 1, b.ops[i])).join("");
  const uns = Array.from({ length: unRows }, (_, i) => unitRow(i + 1, b.units[i])).join("");
  const woList = [...new Set([...b.ops, ...b.units].map((r) => String(r.wo || "").trim()).filter(Boolean))].join(", ");
  const draftMark = b.status === "draft" || b.status === "returned" ? `<div class="wm">DRAFT</div>` : "";

  const hdr = (l1, v1, l2, v2, l3, v3) =>
    `<tr class="hd">${td(l1, { cls: "lb" })}${td(":", { cls: "c" })}${td(v1, { span: 2, cls: "val" })}` +
    `${td(l2, { cls: "lb", span: 1 })}${td(l2 ? ":" : "", { cls: "c" })}${td(v2, { span: 4, cls: "val" })}` +
    `${td(l3, { cls: "lb" })}${td(l3 ? ":" : "", { cls: "c" })}${td(v3, { span: 3, cls: "val" })}</tr>`;

  return `<div class="sheet-page">${draftMark}<table class="sheet">
<colgroup>${W.map((w) => `<col style="width:${((w / WT) * 100).toFixed(3)}%">`).join("")}</colgroup>
<tr class="co">${td(esc(COMPANY), { span: 16, cls: "nb l" })}</tr>
${spacer()}
<tr class="ttl">${td(esc(FORM_TITLE), { span: 16, cls: "nb" })}</tr>
${spacer()}
${hdr("Divisi", esc(b.divisi), "Front", esc(b.front), "No BKM", esc(b.noBkm || "(otomatis saat disimpan)"))}
${hdr("Tanggal", esc(fmtDate(b.tanggal)), "Mandor", esc(`${b.mandorNik} - ${b.mandorNama}`), "No WO", esc(woList))}
${spacer()}
<tr class="band">${td("Operation", { span: 16 })}</tr>
${spacer("gap2")}
<tr class="th">${td("No", { rows: 2 })}${td("Pekerjaan", { span: 4 })}${td("Field", { span: 2 })}${td("Hasil Kerja", { span: 3 })}${td("Keterangan", { span: 5, rows: 2 })}</tr>
<tr class="th">${td("Opr Code", { span: 2 })}${td("Desc", { span: 2 })}${td("Paddock")}${td("Luas Area")}${td("Jml HK")}${td("UoM")}${td("Output")}</tr>
${ops}
<tr class="tot">${td("Total", { span: 7 })}${td(fmtNum(t.opsHk))}${td("")}${td(fmtNum(t.opsOutput))}${td("", { span: 5 })}</tr>
${spacer()}
<tr class="band">${td("Unit Kerja", { span: 16 })}</tr>
${spacer("gap2")}
<tr class="th">${td("No", { rows: 2 })}${td("Paddock", { span: 2, rows: 2 })}${td("Data Karyawan", { span: 6 })}${td("Data Unit", { span: 4 })}${td("Output", { rows: 2 })}${td("Keterangan", { rows: 2 })}</tr>
<tr class="th">${td("NIK")}${td("Nama", { span: 3 })}${td("Kode Absensi")}${td("Jumlah HK")}${td("No Unit")}${td("No Implement")}${td("Jumlah HM/KM", { span: 2 })}</tr>
${uns}
<tr class="tot">${td("Total", { span: 8 })}${td(fmtNum(t.unitHk))}${td("", { span: 2 })}${td(fmtNum(t.unitHm), { span: 2 })}${td(fmtNum(t.unitOutput))}${td("")}</tr>
${spacer()}
<tr class="sgh">${td("Disetujui Oleh,", { span: 3 })}${td("Diperiksa Oleh,")}${td("Dibuat Oleh,", { span: 2 })}${blank(2)}${td("Kode Absensi : K: Kerja, KL: Kerja Libur, M: Mangkir, S: Sakit, C: Cuti, P1: Ijin Pribadi", { span: 7, cls: "nb note tp" })}</tr>
<tr class="sgb">${td(sign("Manager", b.approvedBy, b.approvedAt, "Disetujui"), { span: 3, cls: "sgc" })}${td(sign("Asisten", b.checkedBy, b.checkedAt, "Diperiksa"), { cls: "sgc" })}${td(sign("Mandor", b.status !== "draft" ? { nama: b.mandorNama } : null, b.history?.find((x) => x.action === "submit")?.at, "Diajukan"), { span: 2, cls: "sgc" })}${blank(2)}${td(`Catatan :<br>Seluruh Karyawan Tetap harus dicantumkan dalam BKM sesuai aktual absensi<br>Tidak tercatat dalam daftar hadir BKM otomatis dianggap Mangkir`, { span: 7, cls: "nb note tp" })}</tr>
<tr class="sgr">${td("Manager", { span: 3 })}${td("Assisten")}${td("Mandor", { span: 2 })}${blank(9)}</tr>
</table></div>`;
}
