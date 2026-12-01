# Buku Kerja Mandor (BKM) – PT. Global Papua Abadi

Web app tanpa build step (HTML + JavaScript modul). Login per mandor, isian BKM harian, alur persetujuan
(Mandor → Asisten → Manager), dan cetak A4 landscape yang mengikuti format sheet **BKM-mandor**.

```
index.html            halaman utama
js/config.js          <- ISI konfigurasi Firebase di sini
js/app.js             tampilan (login, daftar, form, admin)
js/sheet.js           lembar cetak BKM (tata letak = file Excel)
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

## Aturan isian
- Satu BKM per mandor per tanggal. Anggota kemandoran dimuat otomatis (kode absensi K, HK 1).
- Kode absensi: K Kerja, KL Kerja Libur, M Mangkir, S Sakit, C Cuti, P1 Ijin Pribadi.
- BKM berstatus Draft/Dikembalikan bisa diedit mandor; setelah Diajukan terkunci kecuali dikembalikan.
- Kolom No WO per baris disimpan; di lembar cetak ditampilkan di header (kolom L form asli memang tersembunyi).
