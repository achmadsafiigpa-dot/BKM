import { num } from "./util.js";

export const bkmId = (nik, tanggal) => `${nik}_${tanggal}`;
export const noBkmFormat = (code, n) => `BKM-G-${code}-${String(n).padStart(6, "0")}`;

export const emptyOp = () => ({ code: "", desc: "", paddock: "", luas: "", hk: "", uom: "", output: "", wo: "", ket: "" });
export const emptyUnit = () => ({ paddock: "", nik: "", nama: "", absen: "", hk: "", unit: "", wo: "", implement: "", hm: "", output: "", ket: "" });

/** BKM baru: anggota kemandoran dimuat otomatis (semua karyawan tetap wajib tercatat di BKM). */
export function newBkm(profile, tanggal, master) {
  const empBy = Object.fromEntries((master?.employees || []).map((e) => [e[0], e]));
  const crew = (master?.crews?.[profile.nik] || []).map((nik) => ({
    ...emptyUnit(), nik, nama: empBy[nik]?.[1] || "", absen: "K", hk: 1,
  }));
  const m = (master?.mandors || []).find((x) => x.nik === profile.nik);
  return {
    id: bkmId(profile.nik, tanggal),
    noBkm: "",
    tanggal,
    mandorNik: profile.nik,
    mandorNama: profile.nama,
    divisi: profile.divisi || m?.divisi || "",
    front: profile.front || m?.front || "",
    status: "draft",
    ops: [emptyOp()],
    units: crew.length ? crew : [emptyUnit()],
    checkedBy: null, approvedBy: null, returnNote: "",
    history: [],
  };
}

const blankRow = (r) => Object.values(r).every((v) => v === "" || v == null);

/** Buang baris kosong sebelum disimpan. */
export function cleanBkm(b) {
  const c = JSON.parse(JSON.stringify(b));
  c.ops = c.ops.filter((r) => !blankRow(r));
  c.units = c.units.filter((r) => !blankRow(r));
  return c;
}

export function totals(b) {
  const sum = (arr, k) => arr.reduce((a, r) => a + num(r[k]), 0);
  return {
    opsHk: sum(b.ops, "hk"), opsOutput: sum(b.ops, "output"),
    unitHk: sum(b.units, "hk"), unitHm: sum(b.units, "hm"), unitOutput: sum(b.units, "output"),
  };
}

/** Validasi ringan sebelum diajukan. Mengembalikan daftar peringatan. */
export function validate(b) {
  const w = [];
  if (!b.front) w.push("Front belum diisi.");
  if (!b.ops.some((r) => r.code)) w.push("Tabel Operation belum ada pekerjaan.");
  b.ops.forEach((r, i) => { if (!blankRow(r) && (!r.code || !r.paddock)) w.push(`Operation baris ${i + 1}: Opr Code dan Paddock wajib diisi.`); });
  b.units.forEach((r, i) => {
    if (blankRow(r)) return;
    if (!r.nik) w.push(`Unit Kerja baris ${i + 1}: NIK kosong.`);
    if (!r.absen) w.push(`Unit Kerja baris ${i + 1}: Kode Absensi kosong.`);
    if (r.absen === "K" && !r.paddock) w.push(`Unit Kerja baris ${i + 1}: Paddock kosong untuk karyawan yang bekerja.`);
  });
  const t = totals(b);
  if (t.opsHk && t.unitHk && Math.abs(t.opsHk - t.unitHk) > 0.001)
    w.push(`Total Jml HK Operation (${t.opsHk}) berbeda dengan Total HK Unit Kerja (${t.unitHk}).`);
  return w;
}

// ---- Alur persetujuan ----------------------------------------------------
// draft/returned --ajukan(mandor)--> submitted --periksa(asisten)--> checked --setujui(manager)--> approved
// asisten/manager dapat mengembalikan ke mandor (returned) dengan catatan.
export const ACTIONS = {
  submit:  { to: "submitted", from: ["draft", "returned"], roles: ["mandor", "admin"], label: "Ajukan" },
  check:   { to: "checked",   from: ["submitted"],         roles: ["asisten", "admin"], label: "Tandai Diperiksa" },
  approve: { to: "approved",  from: ["submitted", "checked"], roles: ["manager", "admin"], label: "Setujui" },
  return:  { to: "returned",  from: ["submitted", "checked"], roles: ["asisten", "manager", "admin"], label: "Kembalikan" },
};

export function canAct(action, b, profile) {
  const a = ACTIONS[action];
  if (!a || !profile) return false;
  if (!a.roles.includes(profile.role)) return false;
  if (!a.from.includes(b.status)) return false;
  if (profile.role === "mandor" && b.mandorNik !== profile.nik) return false;
  if (["asisten", "manager"].includes(profile.role) && b.divisi !== profile.divisi) return false;
  if (action === "return" && profile.role === "asisten" && b.status !== "submitted") return false;
  return true;
}

export function applyAction(b, action, profile, note = "") {
  if (!canAct(action, b, profile)) throw new Error("Aksi tidak diizinkan untuk status/role ini.");
  const a = ACTIONS[action];
  const now = new Date().toISOString();
  const who = { nik: profile.nik, nama: profile.nama };
  const out = { ...b, status: a.to, updatedAt: now, history: [...(b.history || []), { at: now, by: profile.nama, action, note }] };
  if (action === "check") { out.checkedBy = who; out.checkedAt = now; }
  if (action === "approve") { out.approvedBy = who; out.approvedAt = now; if (!out.checkedBy) { out.checkedBy = null; } }
  if (action === "return") { out.returnNote = note; out.checkedBy = null; out.approvedBy = null; out.checkedAt = null; out.approvedAt = null; }
  if (action === "submit") { out.returnNote = ""; }
  return out;
}

export const canEdit = (b, profile) =>
  !!profile && (profile.role === "admin" || (profile.role === "mandor" && b.mandorNik === profile.nik && ["draft", "returned"].includes(b.status)));
