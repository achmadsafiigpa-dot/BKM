# Aplikasi Web Firebase

Starter template aplikasi web berbasis **HTML, CSS, JavaScript (ES Modules)** yang terhubung dengan **Firebase (Authentication & Cloud Firestore)** dan siap di-upload ke GitHub.

## Struktur File
- `index.html` — Struktur halaman utama aplikasi web.
- `styles.css` — Styling responsif dan tata letak antarmuka.
- `firebase-config.js` — Konfigurasi dan inisialisasi SDK Firebase.
- `app.js` — Logika utama aplikasi (CRUD Firestore, autentikasi, dan event handler).
- `firestore.rules` — Aturan keamanan database Cloud Firestore.

## Cara Menggunakan
1. Buat proyek baru di [Firebase Console](https://console.firebase.google.com/).
2. Aktifkan **Cloud Firestore** dan **Authentication** sesuai kebutuhan.
3. Salin konfigurasi Web App Firebase Anda ke dalam file `firebase-config.js`.
4. Upload seluruh isi folder ini ke repositori GitHub Anda.
5. Aktifkan **GitHub Pages** (Settings > Pages > Branch `main` / root) atau deploy menggunakan **Firebase Hosting**.
