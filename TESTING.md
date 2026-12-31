# Strategi & Matriks Pengujian — SketchShelf

## 1. Jenis Pengujian
1. **Unit Tests (`tests/unit/`):** Vitest untuk logika murni (kriptografi, validasi password, validasi HEX, validasi halaman, manajemen selipan, parser backup, idle timer).
2. **Integration Tests (`tests/integration/`):** Vitest + `fake-indexeddb` untuk repository Dexie, progres baca, selipan, palet, folder/item privat terenkripsi, dan siklus backup/restore.
3. **E2E & Browser Tests (`tests/e2e/`):** Playwright pada Chromium (viewport mobile ~390px dan desktop ~1280px) untuk memverifikasi seluruh alur pengguna, mode offline, dan tata letak visual.

## 2. Test Matrix Alur Utama
| ID | Skenario | Jenis Test | Cakupan Verifikasi |
| :--- | :--- | :--- | :--- |
| U-01 | Validasi password & konfirmasi (min 6 char, cocok) | Unit | Onboarding & input validation |
| U-02 | Derivasi kunci PBKDF2 & AES-GCM wrap/unwrap DEK | Unit | Password benar membuka DEK; password salah gagal |
| U-03 | Keunikan IV setiap enkripsi & deteksi ciphertext rusak | Unit | Keamanan AES-GCM & AAD |
| U-04 | Validasi warna HEX & riwayat 8 warna | Unit | Kanvas & palet |
| U-05 | Validasi nomor halaman & pengelompokan selipan | Unit | Reader & selipan |
| U-06 | Auto-lock timer (idle 2 menit) | Unit | Penguncian sesi privat |
| I-01 | CRUD buku di Dexie & perlindungan buku dummy | Integration | Rak buku |
| I-02 | Simpan & muat ulang progres baca & indeks pencarian | Integration | Pembaca PDF |
| I-03 | Simpan, pindah, ubah ukuran, hapus selipan & palet | Integration | Selipan & kanvas |
| I-04 | Enkripsi/dekripsi folder & item privat, cegah orphan item | Integration | Ruang privat |
| I-05 | Ekspor & impor backup ZIP (valid & rusak) | Integration | Backup & restore (ciphertext tetap utuh) |
| E2E-A | Pengguna baru: onboarding -> rak buku -> buku dummy | E2E | Alur A |
| E2E-B | Upload PDF, buka reader, page flip, search, jump, zoom, progres | E2E | Alur B |
| E2E-C | Tambah selipan gambar & kanvas, drag/resize, pindah halaman | E2E | Alur C |
| E2E-D | Pemicu tersembunyi di buku dummy, upload/folder/lock/idle | E2E | Alur D |
| E2E-E | Ekspor backup, hapus/reset, impor backup, buka vault | E2E | Alur E |
| E2E-F | Mode offline (Service Worker + IndexedDB) | E2E | Alur F |

## 3. Cakupan Stabilization Regression

Cakupan akhir mencakup navigasi kembali PDF dan progres baca, Android/History Back Private Vault beserta dialog konfirmasi, idle lock dan lock event, pembuatan/migrasi/penghapusan folder, upload tunggal dan banyak file, pembatalan upload, reload galeri, transisi foto, onboarding first-launch, storage breakdown, mode offline, serta layout desktop/mobile.

## 4. Prinsip Keamanan Pengujian
- Jangan menggunakan password nyata atau rahasia produksi dalam fixture test.
- Pastikan tidak ada log yang mencetak password, DEK, atau teks pencarian sensitif.
