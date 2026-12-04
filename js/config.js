// Isi dengan konfigurasi web app dari Firebase Console:
// Project settings > General > Your apps > Web app > "SDK setup and configuration" > Config.
// Selama apiKey masih kosong, aplikasi berjalan dalam MODE DEMO (data hanya di browser, untuk uji coba).
export const firebaseConfig = {
  apiKey: "AIzaSyCjofVLb5FKGL33igmkm5y2llWnQtPDiZo",
  authDomain: "bkm-gpa.firebaseapp.com",
  projectId: "bkm-gpa",
  storageBucket: "bkm-gpa.firebasestorage.app",
  messagingSenderId: "977572966404",
  appId: "1:977572966404:web:3bd79d124ff7753e698551",
  measurementId: "G-NY9S105N3Z"
};

// Domain email "bawaan" untuk login pakai NIK: NIK@bkm.gpa.local (tidak perlu email asli).
export const EMAIL_DOMAIN = "bkm.gpa.local";

export const COMPANY = "PT. GLOBAL PAPUA ABADI";
export const FORM_TITLE = "BUKU KERJA MANDOR (BKM)";

// Kode divisi untuk nomor BKM: BKM-G-<kode>-<urut 6 digit>. Bisa diubah di menu Admin > Pengaturan.
export const DEFAULT_DIV_CODES = {
  "Land Development": "01",
  "Road & Drainage Maintenance": "02",
  "Warehouse": "03"
};

export const ABSENSI = ["K", "KL", "M", "S", "C", "P1"];
export const ABSENSI_LABEL = {
  K: "Kerja", KL: "Kerja Libur", M: "Mangkir", S: "Sakit", C: "Cuti", P1: "Ijin Pribadi"
};
export const UOM = ["Ha", "HM", "KM", "Rit", "Ton", "Kg", "M3", "M", "Btg", "Unit", "Orang"];

export const ROWS_OPS = 10;     // baris minimum tabel Operation (sesuai form)
export const ROWS_UNIT = 20;    // baris minimum tabel Unit Kerja (sesuai form)
