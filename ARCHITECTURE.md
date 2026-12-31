# Arsitektur Aplikasi — SketchShelf

## 1. Ringkasan Sistem
**SketchShelf** adalah Progressive Web App (PWA) client-side, offline-first, tanpa backend dan tanpa akun, yang berfungsi sebagai ruang belajar digital art personal. Seluruh data aplikasi, dokumen PDF, catatan visual (selipan), palet warna, dan ruang privat terenkripsi disimpan secara lokal di perangkat pengguna melalui IndexedDB (dikelola dengan Dexie).

## 2. Stack Teknologi
- **UI & Framework:** React + TypeScript (strict mode) + Vite
- **Styling:** Tailwind CSS + CSS custom properties untuk design tokens (Mode Terang & Mode Gelap) + font lokal `Plus Jakarta Sans`
- **Routing:** React Router (`HashRouter` atau `BrowserRouter` dengan fallback SPA untuk PWA offline)
- **Ikon:** `lucide-react`
- **PDF Engine:** `pdfjs-dist` (dengan web worker lokal)
- **Page Flip Engine:** `page-flip` (StPageFlip) melalui adapter khusus (`src/pdf/page-flip-adapter.ts`)
- **Penyimpanan Lokal:** `dexie` (IndexedDB) + `dexie-react-hooks` (opsional/terisolasi di layer service/hooks)
- **Kriptografi:** Web Crypto API (`PBKDF2`, `AES-GCM`, `crypto.getRandomValues`)
- **Backup/Restore:** `jszip`
- **PWA:** `vite-plugin-pwa` (Workbox) untuk caching app shell, JS/CSS, ikon, font, dan `offline.html`
- **Testing:** `vitest`, `@testing-library/react`, `fake-indexeddb`, `playwright`

## 3. Struktur Direktori Modular
```text
sketchshelf/
├── public/
│   ├── icons/                 # Ikon PWA (192x192, 512x512, maskable)
│   ├── fonts/                 # Font lokal Plus Jakarta Sans (.woff2)
│   ├── manifest.webmanifest   # Web App Manifest
│   └── offline.html           # Fallback halaman offline
├── src/
│   ├── app/                   # Entry routing, App shell, Theme & Vault providers
│   ├── components/            # Komponen UI generik, layout, dan feedback (dialog, toast)
│   ├── features/
│   │   ├── onboarding/        # Setup password awal
│   │   ├── library/           # Rak buku, upload PDF, buku dummy 12 halaman
│   │   ├── reader/            # Pembaca PDF + PageFlip + search/jump + zoom
│   │   ├── inserts/           # Selipan gambar & tab visual pada tepi halaman
│   │   ├── canvas/            # Kanvas gambar (Pointer Events, brush, eraser, palet)
│   │   ├── private-vault/     # Galeri privat, folder, viewer layar penuh, auto-lock
│   │   ├── backup/            # Ekspor/Impor ZIP + validasi + persistent storage
│   │   └── settings/          # Tema, info storage, backup/restore
│   ├── db/                    # Konfigurasi Dexie, skema, migrasi, repositories
│   ├── crypto/                # Key derivation, AES-GCM, vault session memory
│   ├── pdf/                   # PDF.js worker, loader, renderer, search, page-flip adapter
│   ├── backup/                # Serializer & validator arsip ZIP
│   ├── hooks/                 # Custom hooks (idle timer, media query, object URL cleanup)
│   ├── lib/                   # Utilitas murni (validasi HEX, format ukuran file, dll.)
│   ├── styles/                # Design tokens & global CSS
│   └── types/                 # Definisi tipe TypeScript eksplisit
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

## 4. Prinsip Pemisahan Tanggung Jawab
1. **UI tidak mengakses IndexedDB secara langsung.** Seluruh operasi baca/tulis melalui repository di `src/db/repositories/`.
2. **Logika kriptografi terisolasi di `src/crypto/`.** Komponen React hanya memanggil service vault yang terdefinisi jelas.
3. **PDF renderer terisolasi dari database privat.** Pembaca buku hanya berinteraksi dengan `books`, `readingProgress`, `inserts`, dan `searchIndex`.
4. **Adapter PDF.js + StPageFlip:** `StPageFlip` memanipulasi DOM secara imperatif, sedangkan React mengelola state kontrol. `page-flip-adapter.ts` mengelola siklus hidup instance `PageFlip`, ukuran responsif (1 halaman di HP, 2 halaman di layar lebar), dan lazy rendering canvas agar memori tetap terkendali.
5. **Manajemen Resource:** Semua `ObjectURL` yang dibuat melalui `URL.createObjectURL()` wajib di-revoke saat tidak lagi digunakan, saat komponen unmount, atau saat vault dikunci.

## 5. Analisis Kelayakan & Risiko Teknis
| Risiko | Dampak | Mitigasi |
| :--- | :--- | :--- |
| Konflik DOM antara React dan `page-flip` | Crash saat resize/unmount/ubah mode 1-2 halaman | Bungkus `PageFlip` dalam container DOM terpisah yang dikelola imperatif oleh adapter dengan cleanup penuh (`destroy()`) saat re-init. |
| Memori tinggi pada PDF besar | Tab crash di HP | Lazy rendering (halaman aktif ± 2 tetangga), batasi DPR maksimal 2, cache canvas terbatas (LRU), dan revoke canvas yang jauh dari viewport. |
| Gesture selipan bentrok dengan page flip | Halaman terbalik saat menggeser/mengubah ukuran selipan | Nonaktifkan event flip sementara (`pointerdown` pada selipan) hingga interaksi selesai. |
| Enkripsi file besar di memori | OOM di browser mobile | Gunakan chunked AES-GCM dengan format versi terdokumentasi atau batas ukuran yang aman dengan pesan jelas. |
| `navigator.storage` & penghapusan data oleh OS | Data lokal terhapus oleh browser saat storage penuh | Panggil `navigator.storage.persist()`, tampilkan estimasi pemakaian, dan sediakan backup/restore 1 file ZIP. |
| Akses PDF.js worker saat offline | Pembaca gagal memuat PDF | Bundel `pdf.worker.min.mjs` secara lokal melalui Vite asset dan daftarkan di precache Workbox. |
