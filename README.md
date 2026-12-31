# SketchShelf

**SketchShelf** adalah ruang belajar digital art personal yang berjalan sepenuhnya secara lokal (*client-side only*), *offline-first*, tanpa backend, tanpa akun, dan tanpa layanan cloud. Aplikasi ini menggabungkan perpustakaan PDF, pembaca buku dengan animasi *page-flip*, lembaran catatan visual (selipan gambar dan kanvas), serta ruang penyimpanan privat terenkripsi.

## Fitur Utama

- **Onboarding Lokal**: Pembuatan password lokal minimal 6 karakter dengan derivasi kunci `PBKDF2` (`SHA-256`, 310.000 iterasi) dan *envelope encryption* `AES-GCM`.
- **Rak Buku Personal**: Unggah file PDF dari perangkat, pembuatan sampul otomatis dari halaman pertama, ganti nama, hapus buku beserta relasinya, serta **Panduan Sketsa Dasar (12 halaman)** bawaan yang tersedia secara offline.
- **Pembaca PDF Interaktif**: Animasi *page-flip* (`StPageFlip` + `PDF.js`), tata letak responsif (1 halaman di HP, 2 halaman berdampingan di layar lebar), *lazy rendering*, kontrol otomatis tersembunyi, mode gelap baca, zoom, pencarian teks lokal, lompat halaman, dan penyimpanan progres baca otomatis.
- **Selipan Visual & Kanvas Gambar**: Menyelipkan gambar dari perangkat atau menggambar langsung di kanvas internal (kuas, penghapus, ketebalan, undo/redo, dukungan stylus *Pointer Events* dengan *pressure sensitivity*), palet warna dengan input HEX dan 8 warna terakhir serta palet kustom, indikator ujung kertas di tepi halaman, geser (*drag*), ubah ukuran, pindah halaman, dan hapus tanpa mengubah file PDF asli.
- **Ruang Privat Tersembunyi**: Tidak memiliki tombol atau petunjuk di navigasi utama; diakses secara tersembunyi melalui kolom pencarian buku panduan bawaan. Mendukung galeri responsif, *viewer* layar penuh, folder, *multi-select*, unduh ulang, dialog konfirmasi sebelum keluar, dan penguncian otomatis (idle 2 menit, `visibilitychange`, `pagehide`, atau tombol Kunci).
- **Manajer Upload Privat**: Menampilkan tahap, thumbnail, ukuran, persentase, status, pembatalan, kegagalan, dan percobaan ulang untuk setiap file. Penyimpanan dan pemindahan folder menggunakan transaksi IndexedDB yang konsisten.
- **Cadangan & Pemulihan (ZIP)**: Ekspor dan impor seluruh data (buku, progres, selipan, palet, pengaturan, dan data privat yang tetap terenkripsi) ke satu file `sketchshelf-backup-YYYY-MM-DD.zip`, dilengkapi informasi penggunaan origin, estimasi kuota, rincian data, status backup terakhir, dan *persistent storage*. 
- **Welcome & Branding**: Welcome screen hanya ditampilkan saat first launch, dengan logo dan ilustrasi seni lokal yang terintegrasi dengan PWA/offline assets.

## Teknologi

- React 18, TypeScript (strict mode), Vite
- Tailwind CSS & Lucide React
- `pdfjs-dist` & `page-flip`
- Dexie (IndexedDB)
- Web Crypto API (`PBKDF2`, `AES-GCM`)
- JSZip
- `vite-plugin-pwa` (Workbox)
- Vitest & Playwright

## Persyaratan Lingkungan

- Node.js 20+ dan npm 10+
- Browser modern yang mendukung IndexedDB, Web Crypto API (HTTPS atau `localhost`), dan Service Worker.

## Cara Instalasi & Menjalankan

1. **Instal dependensi:**
   ```bash
   npm install
   ```

2. **Jalankan development server:**
   ```bash
   npm run dev
   ```

3. **Jalankan pemeriksaan TypeScript, lint, dan test:**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```

4. **Buat production build:**
   ```bash
   npm run build
   ```

5. **Preview production build secara lokal:**
   ```bash
   npm run preview
   ```

6. **Jalankan End-to-End test (Playwright):**
   ```bash
   npm run test:e2e
   ```

## Cara Install PWA di HP

> **Catatan:** Instalasi PWA memerlukan situs dijalankan melalui **HTTPS** (atau `localhost` saat pengujian lokal).

- **Android (Chrome / Edge):**
  1. Buka SketchShelf di Chrome.
  2. Ketuk menu tiga titik di pojok kanan atas, lalu pilih **"Tambahkan ke layar utama"** (*Add to Home screen*) atau **"Instal aplikasi"**.
  3. Konfirmasi instalasi hingga ikon SketchShelf muncul di layar utama.

- **iOS / iPadOS (Safari):**
  1. Dukungan instalasi PWA di iOS tersedia melalui **Safari** (browser pihak ketiga di iOS mengikuti kebijakan WebKit).
  2. Ketuk tombol **Bagikan** (*Share*) di bilah bawah/atas Safari.
  3. Pilih **"Tambahkan ke Layar Utama"** (*Add to Home Screen*), lalu ketuk **Tambah**.

## Cara Backup dan Restore

1. Buka menu **Pengaturan**.
2. Pada bagian **Cadangan & Pemulihan**, klik **Ekspor Cadangan (.zip)** untuk mengunduh file `sketchshelf-backup-YYYY-MM-DD.zip`.
3. Untuk memulihkan di perangkat yang sama atau perangkat baru, klik **Impor Cadangan**, pilih file `.zip`, lalu pilih strategi **Ganti seluruh data saat ini** atau **Gabungkan dengan data saat ini**.
4. Data privat di dalam file cadangan tetap terenkripsi dan hanya dapat dibuka menggunakan password yang sama.

## Evaluasi Migrasi Flutter

Migrasi ke Flutter tidak direkomendasikan untuk tahap ini. Stack React PWA sudah memenuhi kebutuhan PDF.js, page flip, stylus Pointer Events, mode offline, IndexedDB/Dexie, Web Crypto, transisi foto, dan desain responsif dengan biaya migrasi yang besar. Pembangunan ulang dapat mengulang pembaca PDF, database, enkripsi, PWA, dan pengujian lintas platform; karena itu proyek tetap menggunakan React PWA.

## Peringatan Penting Penyimpanan & Keamanan

- **Data disimpan lokal:** Seluruh buku, catatan, dan file privat hanya tersimpan di browser perangkat Anda (IndexedDB), tidak ada sinkronisasi cloud.
- **Risiko penghapusan oleh browser/perangkat:** Browser atau sistem operasi dapat menghapus data situs jika ruang penyimpanan perangkat hampir penuh atau jika Anda membersihkan data situs/cache browser. **Lakukan backup `.zip` secara rutin.**
- **Password privat tidak dapat dipulihkan:** Jika Anda melupakan password lokal, data terenkripsi di ruang privat **tidak dapat dipulihkan** oleh siapa pun.
