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

// Role pengguna. "fuelman", "gudang" (Petugas Gudang) & "staf_admin" (Admin) hanya memakai Daily Activity milik sendiri.
// "admin" = Super Admin: membuka semua halaman.
export const ROLE_LABEL = { mandor: "Mandor", asisten: "Asisten", manager: "Manager", fuelman: "Fuelman", gudang: "Petugas Gudang", staf_admin: "Admin", admin: "Super Admin" };
export const PETUGAS_ROLES = ["fuelman", "gudang", "staf_admin"];   // tanpa data BKM
// Siapa yang boleh membuka tiap halaman (menu & akses).
export const BKM_ROLES = ["mandor", "admin"];   // Super Admin: Rekap BKM (lihat semua, unduh CSV, hapus)
export const DAR_ROLES = ["mandor", "fuelman", "gudang", "staf_admin", "admin"];
export const DASHBOARD_ROLES = ["mandor", "asisten", "manager", "admin"];
// Foto DAR disimpan di Firestore (tanpa Storage/Blaze): wajib kecil. ±100 KB per foto.
export const PHOTO = { maxPerAct: 2, maxSide: 900, maxChars: 140000 };
export const OWN_ONLY = ["mandor", "fuelman", "gudang", "staf_admin"];            // hanya melihat data milik sendiri
export const NEED_DIVISI = ["asisten", "manager", "fuelman", "gudang", "staf_admin"]; // wajib mengisi Divisi

export const ABSENSI = ["K", "KL", "M", "S", "C", "P1"];
export const ABSENSI_LABEL = {
  K: "Kerja", KL: "Kerja Libur", M: "Mangkir", S: "Sakit", C: "Cuti", P1: "Ijin Pribadi"
};
export const UOM = ["Ha", "HM", "KM", "Rit", "Ton", "Kg", "M3", "M", "Btg", "Unit", "Orang"];

export const ROWS_OPS = 10;     // baris minimum tabel Operation (sesuai form)
export const ROWS_UNIT = 20;    // baris minimum tabel Unit Kerja (sesuai form)

// ---- Daily Activity Report: pilihan dropdown (dari sheet "Database Option" template Excel).
// Bisa diubah/ditambah di Admin > Master Data > Opsi DAR; nilai di bawah dipakai bila belum ada isian di database.
export const DEFAULT_DAR_OPTIONS = {
  "Aktivitas_Warehouse": [
    "Penerimaan barang",
    "Pemeriksaan barang datang",
    "Putaway / penyimpanan",
    "Picking material",
    "Pengeluaran barang (GI)",
    "Penataan / relokasi barang",
    "Stock opname",
    "Cycle count",
    "Pemeriksaan kondisi material",
    "Pemeriksaan material expired / slow moving",
    "Input transaksi sistem",
    "Pembuatan / pemeriksaan dokumen",
    "Pembersihan area gudang",
    "Pemeriksaan rak dan pallet",
    "Pengecekan outstanding PO / material",
    "Koordinasi permintaan material",
    "Pekerjaan improvement",
    "Lain-lain"
  ],
  "Aktivitas_Fuelman": [
    "Pengisian BBM unit operasional",
    "Pengisian fuel truck",
    "Pengisian genset",
    "Penerimaan BBM",
    "Pemeriksaan dokumen penerimaan BBM",
    "Sounding tangki",
    "Pencatatan totalizer / flowmeter",
    "Rekonsiliasi stok BBM",
    "Pemeriksaan flowmeter",
    "Pemeriksaan pompa, selang dan nozzle",
    "Pembersihan area fuel station",
    "Pemeriksaan tangki penyimpanan",
    "Pemeriksaan APAR dan spill kit",
    "Penanganan tumpahan / kebocoran",
    "Pencatatan transaksi BBM",
    "Pekerjaan improvement",
    "Lain-lain"
  ],
  "Aktivitas_Admin": [
    "Input transaksi sistem (GR / GI)",
    "Pembuatan / pemeriksaan dokumen",
    "Pembuatan PR / PO",
    "Follow up PO / vendor",
    "Rekonsiliasi data stok dan sistem",
    "Rekap laporan harian",
    "Rekap laporan mingguan / bulanan",
    "Pengarsipan dokumen",
    "Pengecekan kelengkapan dokumen penerimaan / pengeluaran",
    "Koordinasi dengan gudang / fuelman",
    "Koordinasi dengan purchasing / vendor",
    "Pekerjaan improvement",
    "Lain-lain"
  ],
  "Status": [
    "Selesai",
    "Dalam Proses",
    "Tertunda",
    "Tidak Dikerjakan"
  ],
  "Shift": [
    "Shift 1",
    "Shift 2",
    "Shift 3",
    "Non-Shift",
    "Long-Shift"
  ],
  "Lokasi": [
    "KM8",
    "F4",
    "Central Warehouse",
    "Jetty",
    "Workshop",
    "Lain-lain"
  ],
  "Satuan": [
    "Pcs",
    "Unit",
    "Kg",
    "Ton",
    "Liter",
    "Transaksi",
    "Dokumen",
    "Pallet",
    "Trip",
    "Jam",
    "Set",
    "Lain-lain"
  ],
  "Jenis_Temuan": [
    "Safety Finding",
    "Operational Issue",
    "Stock Issue",
    "Equipment Issue",
    "Improvement",
    "Lain-lain"
  ],
  "Ya_Tidak": [
    "Ya",
    "Tidak"
  ],
  "Kategori_BBM": [
    "Unit operasional",
    "Fuel truck",
    "Genset",
    "Alat berat",
    "Kendaraan LV",
    "Lain-lain"
  ]
};

// Parameter monitoring (bagian B template). Warehouse = persis template; Fuelman = usulan, bisa disesuaikan di sini.
export const DAR_MONITOR = {
  Warehouse: ["Kebersihan area gudang", "Kerapian penyimpanan / 5R", "Kondisi rak & pallet", "Material rusak / expired", "Material urgent / shortage", "Kesesuaian bin location"],
  Fuelman: ["Kebersihan area fuel station", "Kondisi tangki penyimpanan", "Kondisi pompa, selang & nozzle", "Kondisi flowmeter / totalizer", "APAR & spill kit tersedia", "Kesesuaian stok BBM (rekonsiliasi)"],
  // Usulan untuk Admin; daftar aktivitas bisa diubah di Admin > Master Data > Opsi DAR (grup Aktivitas_Admin).
  Admin: ["Transaksi sistem (GR/GI) ter-input tepat waktu", "Kelengkapan dokumen penerimaan / pengeluaran", "Kesesuaian data stok vs sistem", "Outstanding PR / PO dipantau", "Laporan harian / mingguan terkirim tepat waktu", "Pengarsipan dokumen rapi"],
};
export const DAR_JENIS = ["Warehouse", "Fuelman", "Admin"];
export const DAR_HASIL = ["Baik", "Cukup", "Perlu Perbaikan", "Ya", "Tidak"];
