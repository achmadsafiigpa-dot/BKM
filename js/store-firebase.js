// Penyimpanan nyata: Firebase Authentication + Cloud Firestore.
import { firebaseConfig, EMAIL_DOMAIN, DEFAULT_DIV_CODES } from "./config.js";
import { noBkmFormat, applyAction } from "./model.js";

const V = "10.14.1";
const base = `https://www.gstatic.com/firebasejs/${V}`;
const [{ initializeApp }, A, F] = await Promise.all([
  import(`${base}/firebase-app.js`),
  import(`${base}/firebase-auth.js`),
  import(`${base}/firebase-firestore.js`),
]);

const app = initializeApp(firebaseConfig);
const auth = A.getAuth(app);
const db = F.getFirestore(app);
const emailOf = (nik) => `${String(nik).trim().toLowerCase()}@${EMAIL_DOMAIN}`;
const strip = (o) => JSON.parse(JSON.stringify(o)); // Firestore menolak undefined

let profile = null, master = null;
const listeners = [];

async function fetchProfile(user) {
  if (!user) return null;
  const snap = await F.getDoc(F.doc(db, "users", user.uid));
  if (!snap.exists()) throw new Error("Akun belum terdaftar di data pengguna. Hubungi admin.");
  const p = { uid: user.uid, ...snap.data() };
  if (p.active === false) throw new Error("Akun nonaktif. Hubungi admin.");
  return p;
}

export const store = {
  mode: "firebase",
  init() {
    return new Promise((resolve) => {
      A.onAuthStateChanged(auth, async (user) => {
        try { profile = await fetchProfile(user); } catch (e) { profile = null; await A.signOut(auth); store.lastError = e.message; }
        listeners.forEach((f) => f(profile));
        resolve();
      });
    });
  },
  onAuth(cb) { listeners.push(cb); cb(profile); },
  async login(nik, pw) {
    store.lastError = null;
    try { await A.signInWithEmailAndPassword(auth, emailOf(nik), pw); }
    catch (e) { throw new Error(["auth/invalid-credential", "auth/user-not-found", "auth/wrong-password", "auth/invalid-email"].includes(e.code) ? "NIK atau password salah." : e.message); }
    // onAuthStateChanged memuat profil; tunggu sebentar agar error profil terbaca
    await new Promise((r) => setTimeout(r, 600));
    if (store.lastError) throw new Error(store.lastError);
  },
  async logout() { await A.signOut(auth); },
  async changePassword(pw) { await A.updatePassword(auth.currentUser, pw); },

  async loadMaster() {
    if (master) return master;
    const snaps = await F.getDocs(F.collection(db, "master"));
    const m = {};
    snaps.forEach((d) => { if (d.id === "_meta") Object.assign(m, d.data()); else m[d.id] = JSON.parse(d.data().json); });
    master = Object.keys(m).length ? m : null;
    return master;
  },
  async getSettings() {
    const s = await F.getDoc(F.doc(db, "settings", "app"));
    return s.exists() ? s.data() : { divCodes: DEFAULT_DIV_CODES };
  },
  async saveSettings(s) { await F.setDoc(F.doc(db, "settings", "app"), strip(s)); },

  async listBkm({ month, mandorNik, divisi } = {}) {
    const c = [];
    if (mandorNik) c.push(F.where("mandorNik", "==", mandorNik));
    else if (divisi) c.push(F.where("divisi", "==", divisi));
    if (month) { c.push(F.where("tanggal", ">=", `${month}-01`), F.where("tanggal", "<=", `${month}-31`)); }
    const snaps = await F.getDocs(F.query(F.collection(db, "bkm"), ...c));
    const out = []; snaps.forEach((d) => out.push(d.data()));
    return out.sort((a, b) => b.tanggal.localeCompare(a.tanggal) || a.mandorNama.localeCompare(b.mandorNama));
  },
  async getBkm(id) { const s = await F.getDoc(F.doc(db, "bkm", id)); return s.exists() ? s.data() : null; },
  async saveBkm(b) {
    const now = new Date().toISOString();
    const out = strip({ ...b, updatedAt: now });
    const ref = F.doc(db, "bkm", out.id);
    if (out.noBkm) { await F.setDoc(ref, out); return out; }
    const s = await this.getSettings();
    const code = (s.divCodes || {})[out.divisi] || "00";
    const cref = F.doc(db, "counters", `bkm_${code}`);
    await F.runTransaction(db, async (tx) => {
      const c = await tx.get(cref);
      const n = (c.exists() ? c.data().n : 0) + 1;
      tx.set(cref, { n });
      out.noBkm = noBkmFormat(code, n); out.createdAt = now;
      tx.set(ref, out);
    });
    return out;
  },
  async act(b, action, note) {
    const out = applyAction(b, action, profile, note);
    const keys = ["status", "updatedAt", "history", "checkedBy", "checkedAt", "approvedBy", "approvedAt", "returnNote"];
    const patch = strip(Object.fromEntries(keys.filter((k) => k in out).map((k) => [k, out[k] ?? null])));
    await F.updateDoc(F.doc(db, "bkm", out.id), patch);
    return out;
  },
  async deleteBkm(id) { await F.deleteDoc(F.doc(db, "bkm", id)); },

  async listUsers() {
    const snaps = await F.getDocs(F.collection(db, "users"));
    const out = []; snaps.forEach((d) => out.push({ uid: d.id, ...d.data() }));
    return out;
  },
  // Akun dibuat lewat aplikasi Firebase kedua supaya admin tidak ikut logout.
  async createUser(u) {
    const sec = initializeApp(firebaseConfig, "secondary-" + Date.now());
    const sAuth = A.getAuth(sec);
    let cred;
    try { cred = await A.createUserWithEmailAndPassword(sAuth, emailOf(u.nik), u.password); }
    catch (e) { throw new Error(e.code === "auth/email-already-in-use" ? "NIK sudah punya akun." : e.code === "auth/weak-password" ? "Password minimal 6 karakter." : e.message); }
    await A.signOut(sAuth);
    await F.setDoc(F.doc(db, "users", cred.user.uid), strip({ nik: u.nik, nama: u.nama, role: u.role, divisi: u.divisi || "", front: u.front || "", active: true }));
  },
  async updateUser(uid, patch) {
    // Password tidak boleh ditulis ke profil (terbaca oleh Asisten/Manager) dan tidak bisa diubah admin lewat SDK klien.
    if ("password" in patch) throw new Error("Password pengguna lain tidak bisa diubah dari aplikasi (paket gratis Firebase). Minta pengguna memakai tombol Password, atau buat akun baru.");
    await F.updateDoc(F.doc(db, "users", uid), strip(patch));
  },
  async resetPassword(nik) { await A.sendPasswordResetEmail(auth, emailOf(nik)); },

  // Simpan satu kunci master (mis. "employees") hasil edit manual di aplikasi.
  async saveMasterKey(k, data) {
    const json = JSON.stringify(data);
    if (json.length > 900000) throw new Error(`Data "${k}" terlalu besar untuk satu dokumen Firestore (maks. ~900 KB).`);
    await F.setDoc(F.doc(db, "master", k), { json });
    if (!master) master = {};
    master[k] = data;
    await F.setDoc(F.doc(db, "master", "_meta"), { generated: new Date().toISOString().slice(0, 19), source: master.source || "edit manual" }, { merge: true });
  },

  // ---- Daily Activity Report (DAR)
  async listDar({ month, nik, divisi } = {}) {
    const range = month ? [F.where("tanggal", ">=", `${month}-01`), F.where("tanggal", "<=", `${month}-31`)] : [];
    const run = async (...c) => { const snaps = await F.getDocs(F.query(F.collection(db, "dar"), ...c, ...range)); const o = []; snaps.forEach((d) => o.push(d.data())); return o; };
    let out;
    if (nik) {
      // DAR yang dibuat sendiri + DAR yang dibuatkan orang lain atas nama petugas ini (petugasNik)
      out = await run(F.where("nik", "==", nik));
      try { const more = await run(F.where("petugasNik", "==", nik)); const have = new Set(out.map((d) => d.id)); out.push(...more.filter((d) => !have.has(d.id))); } catch { /* indeks / aturan belum diterapkan: tampilkan DAR milik sendiri saja */ }
    } else out = await run(...(divisi ? [F.where("divisi", "==", divisi)] : []));
    return out.sort((a, b) => b.tanggal.localeCompare(a.tanggal) || (a.petugasNama || a.nama).localeCompare(b.petugasNama || b.nama));
  },
  async getDar(id) { const s = await F.getDoc(F.doc(db, "dar", id)); return s.exists() ? s.data() : null; },
  async saveDar(d) {
    const now = new Date().toISOString();
    const out = strip({ ...d, updatedAt: now, createdAt: d.createdAt || now });
    await F.setDoc(F.doc(db, "dar", out.id), out);
    return out;
  },
  async deleteDar(id) { await F.deleteDoc(F.doc(db, "dar", id)); },
  // Foto DAR: satu dokumen per foto (koleksi darPhotos), isi = data URL JPEG kecil
  async savePhoto(p) { await F.setDoc(F.doc(db, "darPhotos", p.id), { ...p, createdAt: new Date().toISOString() }); },
  async getPhoto(id) { const s = await F.getDoc(F.doc(db, "darPhotos", id)); return s.exists() ? s.data() : null; },
  async deletePhoto(id) { await F.deleteDoc(F.doc(db, "darPhotos", id)); },

  async importMaster(m, onProgress) {
    const keys = Object.keys(m).filter((k) => !["generated", "source"].includes(k));
    let i = 0;
    for (const k of keys) {
      const json = JSON.stringify(m[k]);
      if (json.length > 900000) throw new Error(`Data "${k}" terlalu besar untuk satu dokumen Firestore.`);
      await F.setDoc(F.doc(db, "master", k), { json });
      onProgress?.(++i / (keys.length + 1));
    }
    await F.setDoc(F.doc(db, "master", "_meta"), { generated: m.generated || "", source: m.source || "" });
    master = null; onProgress?.(1);
  },
};
