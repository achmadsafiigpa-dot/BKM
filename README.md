# Buku Kerja Mandor (BKM) – PT. Global Papua Abadi

Web app tanpa build step (HTML + JavaScript modul). Login per mandor, isian BKM harian, alur persetujuan
(Mandor → Asisten → Manager), dan cetak A4 landscape yang mengikuti format sheet **BKM-mandor**.

```
index.html            halaman utama
js/config.js          <- ISI konfigurasi Firebase di sini
js/app.js             tampilan (login, daftar, form, admin)
js/sheet.js           lembar cetak BKM (tata letak = file Excel)
js/dar.js             halaman Daily Activity Report (DAR)
js/master-admin.js    editor Master Data (tampil / edit / tambah / hapus)
js/export.js          unduh CSV (detail BKM & DAR)
js/store-firebase.js  Firebase Auth + Firestore       js/store-demo.js  mode demo (localStorage)
firestore.rules       aturan keamanan                 firestore.indexes.json  indeks
tools/build_master.py Excel database -> private/master.json
private/              (diabaikan git) master.json berisi NIK & nama karyawan
```

## Coba dulu (mode demo)
```
python3 -m http.server 8000      # lalu buka http://localhost:8000
```
Selama `apiKey` di `js/config.js` kosong, aplikasi berjalan dalam mode demo (data di browser).
Login: NIK mandor + password `demo`; akun staf `admin`, `asisten`, `manager` (password `demo`).
Mode demo memuat `private/master.json`.

## Pasang Firebase
1. https://console.firebase.google.com → **Add project**.
2. **Build → Authentication → Sign-in method** → aktifkan **Email/Password**.
   (Login memakai NIK; aplikasi menyusun email `NIK@bkm.gpa.local`, tidak perlu email asli.)
3. **Build → Firestore Database → Create database** (production mode).
4. **Project settings → Your apps → Web (</>)** → salin objek `firebaseConfig` ke `js/config.js`.
5. Terapkan aturan & indeks. Pilih salah satu:
   - CLI: `npm i -g firebase-tools && firebase login && firebase use --add && firebase deploy --only firestore`
   - atau tempel isi `firestore.rules` di **Firestore → Rules → Publish**, dan buat indeks saat Firestore
     menampilkan tautan "create index" pada pesan error pertama (2 indeks: `mandorNik+tanggal`, `divisi+tanggal`).
6. **Admin pertama** (sekali saja, manual):
   - Authentication → Users → **Add user**: email `admin@bkm.gpa.local` + password.
   - Salin UID user itu. Firestore → koleksi `users` → dokumen dengan ID = UID itu, field:
     `nik: "admin"` (string), `nama: "Administrator"`, `role: "admin"`, `divisi: ""`, `front: ""`, `active: true` (boolean).

## Publikasi di GitHub Pages
1. Buat repo GitHub, push seluruh folder ini (folder `private/` otomatis tidak ikut).
2. Repo → **Settings → Pages** → Source: *Deploy from a branch* → `main` / root.
3. Firebase Console → Authentication → **Settings → Authorized domains** → tambahkan `NAMAANDA.github.io`.
(Alternatif: `firebase deploy --only hosting`.)

Catatan: `firebaseConfig` boleh publik; keamanan data dijaga oleh `firestore.rules`. Jangan menaruh
`master.json` di repo publik (berisi NIK karyawan) – impor lewat menu Admin.

## Pemakaian
1. Login sebagai admin → **Admin → Master Data** → pilih `private/master.json` → *Impor ke database*.
   Perbarui tiap bulan: `python3 tools/build_master.py "Absen & Inputan Gudang Des 2026.xlsx" private/master.json`.
2. **Admin → Pengguna** → *Buat akun semua mandor* (password awal sama; mandor bisa ganti lewat tombol Password).
   Buat akun Asisten & Manager per divisi (isi kolom Divisi).
3. **Admin → Pengaturan** → cek kode divisi untuk nomor BKM (`BKM-G-<kode>-<urut>`).
4. Mandor: login → pilih tanggal → *Buka / Buat BKM* → isi → *Simpan* → *Ajukan*.
   Asisten *Tandai Diperiksa* / *Kembalikan*; Manager *Setujui* / *Kembalikan*.
5. *Pratinjau / Cetak* → Cetak → pilih printer atau **Simpan sebagai PDF** (A4, Landscape, skala 100%, tanpa header/footer browser).

## Fitur tambahan
- **Periksa / Setujui Terpilih** (daftar BKM): centang beberapa BKM → *Tandai Diperiksa Terpilih* (Asisten) atau *Setujui Terpilih* (Manager). BKM yang status/haknya tidak sesuai otomatis dilewati.
- **Cetak Terpilih**: semua BKM yang dicentang dicetak sekaligus, satu BKM per halaman A4 landscape.
- **Download Detail**: CSV berisi seluruh isian Operation & Unit Kerja (satu baris per baris isian). Bila ada BKM dicentang hanya yang dicentang; bila tidak, semua BKM sesuai filter. *Export Rekap* (admin) tetap berupa ringkasan per BKM.
- **Pilih BKM terdaftar**: di daftar BKM (untuk membuka) dan di form isian (membuka atau *Salin isi* ke BKM yang sedang diisi).
- **Daily Activity** (menu atas): mengikuti template Excel *Daily Activity Report – Warehouse / Fuelman*: Identitas Petugas, **A.** Log Aktivitas Harian, **B.** Monitoring, **C.** Temuan / Improvement / Rencana. Satu DAR per petugas per tanggal; jenis laporan Warehouse atau Fuelman. Mandor bisa *Tarik dari BKM*. *Pratinjau / Cetak* menghasilkan lembar A4 landscape bergaya template. Asisten/Manager melihat DAR divisinya, Admin semua. *Download DAR* = CSV (log aktivitas, monitoring, temuan).
- **Opsi dropdown DAR** (setara sheet "Database Option"): Admin → Master Data → tab *Opsi DAR*. Parameter monitoring Fuelman adalah usulan; ubah di `DAR_MONITOR` pada `js/config.js`.
- **Dashboard** (menu atas): ringkasan bulanan BKM (status, HK, HM/KM, output, kehadiran, pekerjaan terbanyak, rekap per mandor) dan DAR (status aktivitas, pekerjaan terbanyak, temuan, rekap per petugas) plus tren harian. Mandor melihat miliknya, Asisten/Manager divisinya, Admin semua + filter divisi.
- **Admin → Master Data**: tab Mandor, Karyawan, Kemandoran, Kode Operasi, Paddock, Unit, Implement; cari, edit, tambah, hapus — langsung tersimpan. Impor Excel (menimpa semua) dipindah ke bagian lipat di bawahnya.

**Setelah memperbarui kode, terapkan ulang `firestore.rules` dan `firestore.indexes.json`** (bila tidak, halaman Daily Activity & Dashboard menampilkan "Missing or insufficient permissions") (ada koleksi baru `dar` + 2 indeks: `nik+tanggal`, `divisi+tanggal`).

## Peran (role) & Daily Activity terbaru
- Role: Mandor, Asisten, Manager, **Fuelman**, **Petugas Gudang**, Admin. Fuelman & Petugas Gudang hanya melihat menu *Daily Activity* dan *Dashboard* (data DAR milik sendiri); Divisi wajib diisi.
- DAR: kolom **Jam Mulai / Jam Selesai** (menggantikan Waktu), kolom PIC dihapus, **Nama Petugas** dipilih dari Daftar Karyawan (ketik NIK/nama; terkunci setelah DAR disimpan; Fuelman/Petugas Gudang otomatis dirinya sendiri). Shift: Shift 1, 2, 3, Non-Shift, Long-Shift (jika tab *Opsi DAR* pernah diubah, sesuaikan di sana).
- Dashboard BKM: kartu **Mandor belum input BKM per tanggal** (hanya daftar yang belum; tampil untuk Admin/Asisten/Manager).
- **Akses halaman** (diatur di `js/config.js`: `BKM_ROLES`, `DAR_ROLES`): halaman BKM hanya Mandor & Admin (Admin = Rekap BKM); halaman DAR hanya Fuelman, Petugas Gudang & Admin. Dashboard terbuka untuk semua peran (Mandor hanya bagian BKM, Fuelman/Petugas Gudang hanya DAR miliknya).
- **Jenis laporan DAR**: Warehouse, Fuelman, **Admin** (parameter monitoring & daftar aktivitas Admin bawaan bisa diubah di Master Data > Opsi DAR, grup `Aktivitas_Admin`).
- **Foto per aktivitas** (maks. 2 per baris): diperkecil otomatis di browser (sisi terpanjang 900 px, ±100 KB) dan disimpan di Firestore koleksi `darPhotos`, tanpa Firebase Storage / paket Blaze. Foto ikut tercetak di halaman Lampiran Foto.
- **Admin > Pengguna > Tambah akun dari daftar**: tempel daftar `NIK ; Nama ; Role ; Divisi ; Password` untuk membuat banyak akun sekaligus; password yang diterbitkan ditampilkan sekali (salin / unduh CSV).
- Setelah memperbarui kode, terapkan ulang `firestore.rules` dan `firestore.indexes.json` (ada indeks baru `petugasNik+tanggal`).

## Hak akses (berlaku sekarang, menggantikan keterangan role di atas)
| Role (kode di database) | BKM | Daily Activity | Dashboard | Menu Admin |
|---|---|---|---|---|
| Super Admin (`admin`) | ya (rekap) | ya, semua | ya | ya |
| Mandor (`mandor`) | ya | ya, milik sendiri | ya, milik sendiri | - |
| Admin (`staf_admin`) | - | ya, milik sendiri | - | - |
| Petugas Gudang (`gudang`) | - | ya, milik sendiri | - | - |
| Fuelman (`fuelman`) | - | ya, milik sendiri | - | - |
| Asisten / Manager | - | - | ya, divisinya | - |

## Aturan isian
- Satu BKM per mandor per tanggal. Anggota kemandoran dimuat otomatis (kode absensi K, HK 1).
- Kode absensi: K Kerja, KL Kerja Libur, M Mangkir, S Sakit, C Cuti, P1 Ijin Pribadi.
- BKM berstatus Draft/Dikembalikan bisa diedit mandor; setelah Diajukan terkunci kecuali dikembalikan.
- Kolom No WO per baris disimpan; di lembar cetak ditampilkan di header (kolom L form asli memang tersembunyi).
