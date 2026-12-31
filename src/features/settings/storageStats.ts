import { db, type SketchShelfDatabase } from '@/db/database';
import type { EncryptedBinaryChunk } from '@/types/models';

export interface StorageBreakdown {
  booksBytes: number;
  insertsBytes: number;
  vaultBytes: number;
  otherBytes: number;
  sketchShelfTotalBytes: number;
  originUsageBytes: number | null;
  originQuotaBytes: number | null;
  persisted: boolean | null;
  storageApiSupported: boolean;
}

function estimateBase64Bytes(b64: string): number {
  return Math.floor((b64.length * 3) / 4);
}

function estimateChunkBytes(chunk: EncryptedBinaryChunk | null): number {
  if (!chunk) return 0;
  if (typeof chunk.data === 'string') {
    return estimateBase64Bytes(chunk.data);
  }
  return (chunk.data as ArrayBuffer).byteLength ?? 0;
}

function measureBlobSize(blob: Blob | null | undefined): number {
  if (!blob) return 0;
  if (typeof blob.size === 'number') return blob.size;
  if (blob instanceof ArrayBuffer) return blob.byteLength;
  if (ArrayBuffer.isView(blob)) return blob.byteLength;
  return 0;
}

export async function getStorageBreakdown(
  database: SketchShelfDatabase = db
): Promise<StorageBreakdown> {
  const [books, inserts, vaultItems, vaultFolders, searchIndex, palettes] =
    await Promise.all([
      database.books.toArray(),
      database.inserts.toArray(),
      database.vaultItems.toArray(),
      database.vaultFolders.toArray(),
      database.searchIndex.toArray(),
      database.drawingPalettes.toArray(),
    ]);

  let booksBytes = 0;
  for (const b of books) {
    booksBytes += measureBlobSize(b.fileBlob) || b.fileSize || 0;
    booksBytes += measureBlobSize(b.coverBlob);
  }

  let insertsBytes = 0;
  for (const ins of inserts) {
    insertsBytes += measureBlobSize(ins.contentBlob);
    insertsBytes += measureBlobSize(ins.thumbnailBlob);
  }

  // Calculate encrypted vault payload sizes WITHOUT decrypting any item
  let vaultBytes = 0;
  for (const item of vaultItems) {
    vaultBytes += item.encryptedMetadata.ciphertext.length;
    for (const c of item.encryptedContent.chunks) {
      vaultBytes += estimateChunkBytes(c);
    }
    vaultBytes += estimateChunkBytes(item.encryptedThumbnail);
  }
  for (const folder of vaultFolders) {
    vaultBytes += folder.encryptedName.ciphertext.length;
  }

  let otherBytes = 0;
  for (const s of searchIndex) {
    otherBytes += s.extractedText.length * 2;
  }
  for (const p of palettes) {
    otherBytes += JSON.stringify(p).length;
  }

  const sketchShelfTotalBytes =
    booksBytes + insertsBytes + vaultBytes + otherBytes;

  const storageApiSupported =
    typeof navigator !== 'undefined' && 'storage' in navigator;

  let originUsageBytes: number | null = null;
  let originQuotaBytes: number | null = null;
  let persisted: boolean | null = null;

  if (storageApiSupported) {
    try {
      const [estimate, isPersisted] = await Promise.all([
        navigator.storage.estimate?.() ?? Promise.resolve(undefined),
        navigator.storage.persisted?.() ?? Promise.resolve(null),
      ]);
      originUsageBytes =
        typeof estimate?.usage === 'number' ? estimate.usage : null;
      originQuotaBytes =
        typeof estimate?.quota === 'number' ? estimate.quota : null;
      persisted = isPersisted;
    } catch {
      // Ignore restricted browser storage API errors
    }
  }

  return {
    booksBytes,
    insertsBytes,
    vaultBytes,
    otherBytes,
    sketchShelfTotalBytes,
    originUsageBytes,
    originQuotaBytes,
    persisted,
    storageApiSupported,
  };
}
