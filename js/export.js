// Unduh CSV (pemisah ";" + BOM, langsung terbuka benar di Excel Indonesia).
import { STATUS_LABEL } from "./util.js";

const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
// Angka memakai koma desimal agar dikenali sebagai angka oleh Excel Indonesia.
const n = (v) => (v === "" || v == null ? "" : typeof v === "number" ? String(v).replace(".", ",") : String(v).replace(".", ","));
const blank = (r) => Object.values(r).every((v) => v === "" || v == null);

export function downloadCsv(headers, rows, filename) {
  const lines = [headers.map(q).join(";"), ...rows.map((r) => r.map(q).join(";"))];
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Detail BKM: satu baris CSV per baris isian (Operation & Unit Kerja) dari semua BKM yang diberikan. */
export function exportDetailCsv(bkms, filename) {
  const headers = [
    "Tanggal", "No BKM", "NIK Mandor", "Nama Mandor", "Divisi", "Front", "Status", "Bagian", "No Baris",
    "Opr Code", "Deskripsi Pekerjaan", "Paddock", "Luas Area", "Jml HK", "UoM", "Output", "No WO",
    "NIK Karyawan", "Nama Karyawan", "Kode Absensi", "No Unit", "No Implement", "Jumlah HM/KM", "Keterangan",
  ];
  const rows = [];
  for (const b of bkms) {
    const head = [b.tanggal, b.noBkm || "", b.mandorNik || "", b.mandorNama || "", b.divisi || "", b.front || "", STATUS_LABEL[b.status] || b.status];
    (b.ops || []).filter((r) => !blank(r)).forEach((r, i) => rows.push([
      ...head, "Operation", i + 1,
      r.code, r.desc, r.paddock, n(r.luas), n(r.hk), r.uom, n(r.output), r.wo,
      "", "", "", "", "", "", r.ket,
    ]));
    (b.units || []).filter((r) => !blank(r)).forEach((r, i) => rows.push([
      ...head, "Unit Kerja", i + 1,
      "", "", r.paddock, "", n(r.hk), "", n(r.output), r.wo,
      r.nik, r.nama, r.absen, r.unit, r.implement, n(r.hm), r.ket,
    ]));
  }
  downloadCsv(headers, rows, filename);
  return rows.length;
}

/** Daily Activity Report: satu baris per aktivitas / parameter monitoring / temuan (kolom "Bagian"). */
export function exportDarCsv(dars, filename) {
  const headers = [
    "Tanggal", "NIK Petugas", "Nama Petugas", "Diinput Oleh", "Divisi", "Front", "Jenis Laporan", "Shift", "Lokasi", "Koordinator", "Bagian", "No",
    "Jam Mulai", "Jam Selesai", "Pilihan Pekerjaan", "Uraian / Detail", "Qty", "Satuan", "Status", "Kendala", "Tindak Lanjut", "Catatan", "Jumlah Foto",
    "Parameter Monitoring", "Hasil / Status", "Jenis Temuan", "Rencana Pekerjaan Berikutnya",
  ];
  const rows = [];
  for (const d of dars) {
    const head = [d.tanggal, d.petugasNik || d.nik, d.petugasNama || d.nama, d.nama || "", d.divisi || "", d.front || "", d.jenis || "Warehouse", d.shift || "", d.lokasi || "", d.koordinator || ""];
    const acts = (d.acts || []).filter((r) => !blank(r));
    acts.forEach((a, i) => rows.push([...head, "Log Aktivitas", i + 1, a.mulai, a.selesai, a.pekerjaan, a.uraian ?? a.aktivitas, n(a.qty ?? a.hasil), a.satuan ?? a.uom, a.status, a.kendala, a.tindak, a.ket, (a.fotos || []).length || "", "", "", "", ""]));
    (d.monitor || []).filter((m) => m.hasil || m.ket).forEach((m, i) => rows.push([...head, "Monitoring", i + 1, "", "", "", "", "", "", "", "", "", m.ket, "", m.param, m.hasil, "", ""]));
    if (d.temuanJenis || d.temuanUraian || d.temuanTindak || d.rencana)
      rows.push([...head, "Temuan & Rencana", 1, "", "", "", d.temuanUraian, "", "", "", "", d.temuanTindak, "", "", "", "", d.temuanJenis, d.rencana]);
  }
  downloadCsv(headers, rows, filename);
  return rows.length;
}
