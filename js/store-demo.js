// MODE DEMO: semua data disimpan di localStorage browser ini saja. Untuk uji coba sebelum Firebase siap.
// Login demo: NIK mandor + password "demo". Akun staf: admin / asisten / manager (password "demo").
import { DEFAULT_DIV_CODES } from "./config.js";
import { noBkmFormat, applyAction } from "./model.js";

const K = (n) => `bkm_demo_${n}`;
const read = (n, d) => { try { return JSON.parse(localStorage.getItem(K(n))) ?? d; } catch { return d; } };
const write = (n, v) => localStorage.setItem(K(n), JSON.stringify(v));

let master = null, session = null, listeners = [];

async function seedUsers() {
  if (read("users", null)) return;
  const m = await loadMaster();
  const users = [
    { uid: "u-admin", nik: "admin", nama: "Administrator", role: "admin", divisi: "", front: "", active: true },
    { uid: "u-asisten", nik: "asisten", nama: "Asisten Demo", role: "asisten", divisi: "Land Development", front: "", active: true },
    { uid: "u-manager", nik: "manager", nama: "Manager Demo", role: "manager", divisi: "Land Development", front: "", active: true },
    ...(m?.mandors || []).map((x) => ({ uid: "u-" + x.nik, nik: x.nik, nama: x.nama, role: "mandor", divisi: x.divisi, front: x.front, active: true })),
  ];
  write("users", users);
}

async function loadMaster() {
  if (master) return master;
  master = read("master", null);
  if (!master) {
    try { master = await (await fetch("private/master.json")).json(); } catch { master = null; }
  }
  return master;
}

export const store = {
  mode: "demo",
  async init() {
    await seedUsers();
    const uid = sessionStorage.getItem(K("session"));
    session = uid ? read("users", []).find((u) => u.uid === uid) || null : null;
  },
  onAuth(cb) { listeners.push(cb); cb(session); },
  async login(nik, pw) {
    const u = read("users", []).find((x) => x.nik === String(nik).trim());
    if (!u || pw !== (u.demoPw || "demo")) throw new Error("NIK atau password salah.");
    if (!u.active) throw new Error("Akun nonaktif.");
    session = u; sessionStorage.setItem(K("session"), u.uid); listeners.forEach((f) => f(u));
  },
  async logout() { session = null; sessionStorage.removeItem(K("session")); listeners.forEach((f) => f(null)); },
  async changePassword(pw) {
    const users = read("users", []); const u = users.find((x) => x.uid === session.uid); u.demoPw = pw; write("users", users);
  },

  loadMaster,
  async getSettings() { return read("settings", { divCodes: DEFAULT_DIV_CODES }); },
  async saveSettings(s) { write("settings", s); },

  async listBkm({ month, mandorNik, divisi } = {}) {
    let all = Object.values(read("bkm", {}));
    if (month) all = all.filter((b) => b.tanggal.startsWith(month));
    if (mandorNik) all = all.filter((b) => b.mandorNik === mandorNik);
    if (divisi) all = all.filter((b) => b.divisi === divisi);
    return all.sort((a, b) => b.tanggal.localeCompare(a.tanggal) || a.mandorNama.localeCompare(b.mandorNama));
  },
  async getBkm(id) { return read("bkm", {})[id] || null; },
  async saveBkm(b) {
    const all = read("bkm", {});
    const now = new Date().toISOString();
    const out = { ...b, updatedAt: now };
    if (!out.noBkm) {
      const s = await this.getSettings();
      const code = (s.divCodes || {})[out.divisi] || "00";
      const key = `bkm_${code}`; const ctr = read("counters", {});
      ctr[key] = (ctr[key] || 0) + 1; write("counters", ctr);
      out.noBkm = noBkmFormat(code, ctr[key]); out.createdAt = now;
    }
    all[out.id] = out; write("bkm", all);
    return out;
  },
  async act(b, action, note) {
    const out = applyAction(b, action, session, note);
    const all = read("bkm", {}); all[out.id] = out; write("bkm", all);
    return out;
  },
  async deleteBkm(id) { const all = read("bkm", {}); delete all[id]; write("bkm", all); },

  async listUsers() { return read("users", []); },
  async createUser(u) {
    const users = read("users", []);
    if (users.some((x) => x.nik === u.nik)) throw new Error("NIK sudah punya akun.");
    users.push({ uid: "u-" + u.nik, nik: u.nik, nama: u.nama, role: u.role, divisi: u.divisi || "", front: u.front || "", active: true, demoPw: u.password });
    write("users", users);
  },
  async updateUser(uid, patch) {
    const users = read("users", []); const u = users.find((x) => x.uid === uid); Object.assign(u, patch); write("users", users);
  },
  async importMaster(m, onProgress) { write("master", m); master = m; onProgress?.(1); },
  async saveMasterKey(k, data) {
    if (!master) master = {};
    master[k] = data; master.generated = new Date().toISOString().slice(0, 19); master.source = master.source || "edit manual";
    write("master", master);
  },

  // ---- Daily Activity Report (DAR)
  async listDar({ month, nik, divisi } = {}) {
    let all = Object.values(read("dar", {}));
    if (month) all = all.filter((d) => d.tanggal.startsWith(month));
    if (nik) all = all.filter((d) => d.nik === nik || d.petugasNik === nik);
    if (divisi) all = all.filter((d) => d.divisi === divisi);
    return all.sort((a, b) => b.tanggal.localeCompare(a.tanggal) || (a.petugasNama || a.nama).localeCompare(b.petugasNama || b.nama));
  },
  async getDar(id) { return read("dar", {})[id] || null; },
  async saveDar(d) {
    const all = read("dar", {}); const now = new Date().toISOString();
    const out = { ...d, updatedAt: now, createdAt: d.createdAt || now };
    all[out.id] = out; write("dar", all); return out;
  },
  async deleteDar(id) { const all = read("dar", {}); delete all[id]; write("dar", all); },
  async savePhoto(p) { const all = read("darPhotos", {}); all[p.id] = p; write("darPhotos", all); },
  async getPhoto(id) { return read("darPhotos", {})[id] || null; },
  async deletePhoto(id) { const all = read("darPhotos", {}); delete all[id]; write("darPhotos", all); },
  async resetDemo() { Object.keys(localStorage).filter((k) => k.startsWith("bkm_demo_")).forEach((k) => localStorage.removeItem(k)); },
};
