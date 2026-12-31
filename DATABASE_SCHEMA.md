# Skema Database Lokal — SketchShelf

Database dikelola menggunakan **Dexie** di atas **IndexedDB** dengan nama `SketchShelfDB`.
Skema dirancang mendukung migrasi versi tanpa menghapus data pengguna yang sudah ada.

## 1. Tabel Non-Privat

### `books`
Menyimpan metadata dan file PDF asli secara utuh.
- `id`: `string` (Primary Key, UUID v4)
- `title`: `string`
- `originalFileName`: `string`
- `fileBlob`: `Blob` (File PDF asli, tidak pernah dimodifikasi)
- `coverBlob`: `Blob | null` (Thumbnail halaman 1)
- `pageCount`: `number`
- `lastReadPage`: `number` (Default `1`)
- `isDummy`: `boolean` (`true` hanya untuk buku panduan sketsa dasar 12 halaman)
- `fileSize`: `number` (bytes)
- `createdAt`: `number` (timestamp ms)
- `updatedAt`: `number` (timestamp ms)
- Indeks: `id, title, isDummy, updatedAt`

### `inserts`
Menyimpan selipan gambar atau catatan kanvas yang menempel pada halaman buku tertentu.
- `id`: `string` (Primary Key, UUID v4)
- `bookId`: `string` (Foreign key ke `books.id`)
- `pageNumber`: `number`
- `type`: `'image' | 'drawing'`
- `contentBlob`: `Blob`
- `thumbnailBlob`: `Blob | null`
- `position`: `{ x: number; y: number; edge: 'left' | 'right' | 'top' | 'bottom' }` (persentase/rasio relatif terhadap halaman agar responsif)
- `size`: `{ width: number; height: number }` (rasio relatif terhadap halaman)
- `rotation`: `number`
- `zIndex`: `number`
- `createdAt`: `number`
- `updatedAt`: `number`
- Indeks: `id, bookId, [bookId+pageNumber], updatedAt`

### `readingProgress`
Menyimpan progres membaca dan zoom per buku.
- `bookId`: `string` (Primary Key)
- `currentPage`: `number`
- `zoom`: `number`
- `updatedAt`: `number`
- Indeks: `bookId, updatedAt`

### `appSettings`
Menyimpan preferensi non-sensitif aplikasi (singleton key `'default'`).
- `id`: `'default'` (Primary Key)
- `theme`: `'light' | 'dark' | 'system'`
- `onboardingCompleted`: `boolean`
- `storagePersistenceRequested`: `boolean`
- `recentColors`: `string[]` (maksimal 8 kode HEX valid)
- `updatedAt`: `number`
- Indeks: `id`

### `drawingPalettes`
Menyimpan palet warna buatan pengguna.
- `id`: `string` (Primary Key, UUID v4)
- `name`: `string`
- `colors`: `string[]` (array kode HEX valid)
- `createdAt`: `number`
- `updatedAt`: `number`
- Indeks: `id, updatedAt`

### `searchIndex`
Menyimpan teks hasil ekstraksi halaman PDF untuk pencarian lokal cepat. Tidak menyimpan query pencarian pengguna.
- `id`: `string` (Primary Key: `${bookId}:${pageNumber}`)
- `bookId`: `string`
- `pageNumber`: `number`
- `extractedText`: `string`
- Indeks: `id, bookId, [bookId+pageNumber]`

## 2. Tabel Privat (Terpisah & Terenkripsi)

Seluruh nama file, nama folder, dan konten privat disimpan dalam bentuk ciphertext AES-GCM. Relasi menggunakan ID acak (`UUID v4`) tanpa indeks plaintext terhadap nama atau tipe konten.

### `vaultConfig`
Menyimpan konfigurasi kriptografi vault (singleton key `'default'`).
- `id`: `'default'` (Primary Key)
- `cryptoVersion`: `number` (Saat ini `1`)
- `kdf`: `{ algorithm: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string }` (salt base64)
- `wrappedDek`: `{ ciphertext: string; iv: string }` (base64, DEK yang di-wrap dengan wrapping key menggunakan AES-GCM)
- `createdAt`: `number`
- `updatedAt`: `number`
- Indeks: `id`

### `vaultFolders`
- `id`: `string` (Primary Key, UUID v4 acak)
- `parentId`: `string | null` (ID folder induk acak; dukungan 1 tingkat atau bertingkat)
- `cryptoVersion`: `number`
- `encryptedName`: `{ ciphertext: string; iv: string }` (base64)
- `createdAt`: `number`
- `updatedAt`: `number`
- Indeks: `id, parentId`

### `vaultItems`
- `id`: `string` (Primary Key, UUID v4 acak)
- `folderId`: `string | null` (ID folder acak atau `null` untuk root)
- `cryptoVersion`: `number`
- `encryptedMetadata`: `{ ciphertext: string; iv: string }` (JSON terenkripsi berisi `name`, `mimeType`, `size`, `width`, `height`, `createdAt`)
- `encryptedContent`: `{ iv: string; chunks: Array<{ iv: string; data: ArrayBuffer }> } | { iv: string; data: ArrayBuffer }` (konten file terenkripsi)
- `encryptedThumbnail`: `{ iv: string; data: ArrayBuffer } | null` (thumbnail gambar terenkripsi)
- `createdAt`: `number`
- `updatedAt`: `number`
- Indeks: `id, folderId, updatedAt`

## 3. Strategi Migrasi
1. Setiap perubahan skema menggunakan `db.version(N).stores(...)` dan `.upgrade(tx => ...)` dari Dexie.
2. Tidak pernah menghapus tabel atau me-reset database secara otomatis saat upgrade.
3. Tabel privat menyimpan `cryptoVersion` per entitas agar migrasi format enkripsi di masa depan dapat dilakukan secara bertahap saat vault dibuka.
