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

/** Daily Activity Report: satu baris per aktivitas. */
export function exportDarCsv(dars, filename) {
  const headers = [
    "Tanggal", "NIK Pelapor", "Nama Pelapor", "Role", "Divisi", "Front", "Cuaca", "No",
    "Jam Mulai", "Jam Selesai", "Kategori", "Aktivitas", "Lokasi / Paddock", "Hasil", "UoM", "Status", "Keterangan",
    "Ringkasan Hari Ini", "Kendala", "Rencana Besok",
  ];
  const rows = [];
  for (const d of dars) {
    const head = [d.tanggal, d.nik, d.nama, d.role || "", d.divisi || "", d.front || "", d.cuaca || ""];
    const tail = [d.ringkasan || "", d.kendala || "", d.rencana || ""];
    const acts = (d.acts || []).filter((r) => !blank(r));
    if (!acts.length) rows.push([...head, "", "", "", "", "", "", "", "", "", ...tail]);
    acts.forEach((a, i) => rows.push([...head, i + 1, a.mulai, a.selesai, a.kategori, a.aktivitas, a.lokasi, n(a.hasil), a.uom, a.status, a.ket, ...tail]));
  }
  downloadCsv(headers, rows, filename);
  return rows.length;
}
