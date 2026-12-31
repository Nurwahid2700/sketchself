# Rencana Implementasi — SketchShelf

Implementasi dilakukan secara bertahap dan berurutan dengan validasi TypeScript, lint, build, dan pengujian di setiap tahap.

## Tahap 0 — Discovery, Plan, dan Fondasi
- Menyiapkan dokumentasi (`ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `SECURITY.md`, `IMPLEMENTATION_PLAN.md`, `TESTING.md`).
- Inisialisasi proyek Vite + React + TypeScript strict + Tailwind CSS + Vitest + ESLint + PWA.
- Menyiapkan font lokal `Plus Jakarta Sans`, design tokens (Light & Dark), struktur folder modular, dan `offline.html`.
- Memastikan build, lint, dan test awal berjalan bersih.

## Tahap 1 — Onboarding dan Rak Buku
- Setup Dexie database (`SketchShelfDB`) beserta repositories.
- Implementasi layar Onboarding pembuatan password minimal 6 karakter + konfirmasi + peringatan kehilangan password (derivasi PBKDF2 + wrap DEK ke `vaultConfig`).
- Implementasi Rak Buku: upload PDF (validasi MIME, ekstensi, dan verifikasi PDF.js), generator cover halaman 1, rename buku, hapus buku dengan konfirmasi.
- Implementasi generator buku dummy 12 halaman panduan sketsa dasar (Bahasa Indonesia, tersedia offline, dapat dicari, dilindungi dari penghapusan tidak sengaja).

## Tahap 2 — Pembaca PDF
- Integrasi `pdfjs-dist` worker lokal dan `page-flip` melalui `page-flip-adapter.ts`.
- Layout responsif: 1 halaman di HP, 2 halaman berdampingan di layar lebar.
- Lazy rendering halaman aktif + tetangga, pembatasan resolusi canvas, cleanup resource.
- Kontrol reader (auto-hide saat membaca, muncul saat tap, keyboard accessible): swipe, tap tepi, tombol panah, zoom in/out/reset, dark mode baca, indikator halaman.
- Penyimpanan progres baca dengan debounce.
- Kolom "Cari / lompat halaman": lompat angka, pencarian teks lokal pada `searchIndex`, dan integrasi pemicu tersembunyi khusus pada buku dummy.

## Tahap 3 — Selipan dan Kanvas
- Upload gambar sebagai selipan pada halaman buku.
- Kanvas gambar dengan Pointer Events (stylus pressure sensitivity + touch/mouse fallback): brush, eraser, ketebalan, undo/redo, clear dengan konfirmasi.
- Palet warna: 10 swatch awal, color picker bebas, input HEX tervalidasi, 8 warna terakhir, palet kustom pengguna tersimpan di Dexie.
- Tab indikator ujung kertas di tepi halaman, drag untuk memindahkan posisi, resize, pindah ke halaman lain, hapus dengan konfirmasi, serta isolasi gesture agar tidak bentrok dengan page flip.

## Tahap 4 — Ruang Privat Tersembunyi
- Implementasi penuh sesi vault di memori, enkripsi/dekripsi chunked untuk file besar, dan auto-lock (idle 2 menit, `visibilitychange`, `pagehide`, tombol kunci).
- Galeri responsif, viewer layar penuh (navigasi prev/next, zoom), upload gambar/file, download hasil dekripsi sementara, rename, hapus dengan konfirmasi.
- Manajemen folder (buat, rename, hapus aman tanpa orphan item), multi-select untuk pindah folder atau hapus massal.
- Verifikasi ketat tidak ada kebocoran UI, plaintext cache, atau history query.

## Tahap 5 — Backup, Restore, dan Storage
- Ekspor seluruh data (buku, PDF, cover, progres, selipan, palet, pengaturan, `vaultConfig`, `vaultFolders`, `vaultItems` terenkripsi) ke `sketchshelf-backup-YYYY-MM-DD.zip` menggunakan JSZip.
- Impor & validasi struktur, versi, ukuran, dan integritas arsip sebelum menyentuh data aktif.
- Strategi restore aman (ganti seluruh data atau gabungkan dengan aman) dalam transaksi staging.
- Request `navigator.storage.persist()` dan tampilan estimasi `navigator.storage.estimate()` secara jujur di Pengaturan.

## Tahap 6 — Hardening dan Final QA
- Pengujian menyeluruh: Unit, Integration, E2E (Playwright), Offline mode, Mobile & Desktop viewport, Light & Dark mode.
- Pemeriksaan console error, network request tak terduga, aksesibilitas, dan performa.
- Perbaikan seluruh bug blocker/critical dan pembaruan `README.md`.
