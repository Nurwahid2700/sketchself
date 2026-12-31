# Desain Keamanan & Threat Model — SketchShelf

## 1. Tujuan Keamanan
Melindungi konten privat pengguna (gambar, file, nama file, nama folder, dan metadata sensitif) saat tersimpan di penyimpanan lokal perangkat (IndexedDB dan file backup `.zip`), tanpa memerlukan server atau akun eksternal.

## 2. Arsitektur Kriptografi (Envelope Encryption)

### 2.1 Setup Password Awal (Onboarding)
1. Pengguna membuat password minimal 6 karakter dan mengonfirmasinya.
2. Aplikasi membuat `salt` acak 16 byte menggunakan `crypto.getRandomValues()`.
3. Dari password dan `salt`, aplikasi menurunkan **Wrapping Key** menggunakan `PBKDF2` (`SHA-256`, `310000` iterasi — sesuai rekomendasi keamanan modern untuk PBKDF2-HMAC-SHA256 pada browser).
4. Aplikasi membuat **Data Encryption Key (DEK)** acak AES-GCM 256-bit menggunakan `crypto.getRandomValues()` / `crypto.subtle.generateKey`.
5. DEK di-wrap (dienkripsi) menggunakan Wrapping Key dengan `AES-GCM` dan IV acak 12 byte.
6. Hanya `salt`, parameter PBKDF2, `iv`, dan `wrappedDek` yang disimpan ke `vaultConfig` di IndexedDB.
7. **Password asli dan Wrapping Key tidak pernah disimpan** ke IndexedDB, `localStorage`, log, atau URL.

### 2.2 Verifikasi & Membuka Vault
1. Pengguna mengetikkan password pada kolom pencarian buku dummy lalu menekan `Enter`.
2. Aplikasi menurunkan Wrapping Key dari input password menggunakan parameter di `vaultConfig`.
3. Aplikasi mencoba membuka (`unwrapKey` / decrypt) `wrappedDek`.
4. Jika autentikasi AES-GCM gagal, password salah — pencarian buku biasa dijalankan tanpa memberi tahu keberadaan vault.
5. Jika berhasil, dialog netral **"Buka ruang privasi?"** (Ya / Tidak) ditampilkan.
6. Jika pengguna memilih **Ya**, DEK disimpan **hanya di memori sesi aplikasi** (variabel state tertutup, tidak pernah ke `localStorage`/`sessionStorage`/IndexedDB).

### 2.3 Enkripsi Konten & Metadata
- Setiap operasi enkripsi AES-GCM menggunakan IV acak 12 byte yang baru (`crypto.getRandomValues(new Uint8Array(12))`). IV tidak pernah dipakai ulang.
- Menyertakan *Additional Authenticated Data (AAD)* berbasis konteks tipe data (mis. `vault-folder:v1`, `vault-item-meta:v1`, `vault-item-content:v1`, `vault-item-thumb:v1`) untuk mencegah pemindahan ciphertext antar-konteks.
- Untuk file berukuran besar, konten dipecah menjadi chunk (mis. 4 MB per chunk) dengan IV unik per chunk dan AAD yang menyertakan `itemId` + `chunkIndex` + `totalChunks` agar urutan dan kelengkapan chunk terautentikasi.

## 3. Akses Tersembunyi (UX Mechanism)
- Tidak ada tombol, menu, ikon, tooltip, atau petunjuk visual menuju ruang privat di UI utama.
- Pemicu hanya berada pada kolom pencarian buku dummy 12 halaman saat dikirim dengan `Enter`.
- Query pencarian tidak pernah disimpan ke database, riwayat pencarian, atau log.
- Input pencarian langsung dibersihkan setelah dikirim.

## 4. Penguncian Otomatis (Auto-Lock)
Vault dikunci secara otomatis apabila:
1. Pengguna menekan tombol keluar / kunci vault.
2. Halaman kehilangan visibilitas (`visibilitychange` saat `document.hidden === true`) atau `pagehide`.
3. Pengguna idle selama **2 menit (120.000 ms)** tanpa interaksi pointer, keyboard, atau scroll di dalam vault.

Saat terkunci:
- Referensi DEK di memori dihapus (`null`).
- Seluruh state item/folder/preview yang didekripsi dihapus dari memori React.
- Seluruh `ObjectURL` hasil dekripsi di-revoke (`URL.revokeObjectURL`).
- UI segera kembali ke tampilan netral/rak buku tanpa menyisakan thumbnail atau nama file privat.

## 5. Threat Model & Batasan
**Yang Dilindungi:**
- Pembacaan langsung terhadap IndexedDB atau file backup `.zip` oleh pihak yang tidak memiliki password.
- Modifikasi ciphertext secara diam-diam (dideteksi oleh tag autentikasi AES-GCM).

**Yang Tidak Dapat Dilindungi (Keterbatasan Browser/Klien):**
- Perangkat yang sudah dikompromikan malware, keylogger, atau spyware tingkat OS.
- Browser extension berbahaya yang memiliki akses ke DOM/origin saat vault sedang terbuka.
- Seseorang yang memiliki akses fisik ke perangkat saat vault dalam kondisi terbuka (belum terkunci).
- Developer Tools yang memeriksa memori JavaScript saat DEK sedang aktif di sesi.
- Screenshot atau penyalinan manual oleh pengguna sendiri.
- JavaScript tidak dapat menjamin penghapusan memori fisik (RAM) secara deterministik karena garbage collector browser.
