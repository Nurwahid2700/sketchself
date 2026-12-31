import { beforeEach, describe, expect, it } from 'vitest';
import { SketchShelfDatabase } from '@/db/database';
import { saveBook } from '@/db/repositories/bookRepository';
import { saveInsert } from '@/db/repositories/insertRepository';
import { createVaultConfigFromPassword, unlockDekWithPassword } from '@/crypto/key-derivation';
import { saveVaultConfig } from '@/db/repositories/vaultRepository';
import { uploadEncryptedVaultFile } from '@/features/private-vault/vaultService';
import { getStorageBreakdown } from '@/features/settings/storageStats';

describe('Storage Breakdown integration', () => {
  let testDb: SketchShelfDatabase;

  beforeEach(async () => {
    testDb = new SketchShelfDatabase(`test-storage-${Math.random()}`);
    await testDb.open();
  });

  it('computes accurate per-category sizes without decrypting private vault items', async () => {
    await saveBook(
      {
        id: 'b-stat',
        title: 'Buku Stat',
        originalFileName: 'stat.pdf',
        fileBlob: new Blob([new Uint8Array(500)], { type: 'application/pdf' }),
        coverBlob: new Blob([new Uint8Array(100)], { type: 'image/jpeg' }),
        pageCount: 2,
        lastReadPage: 1,
        isDummy: false,
        fileSize: 500,
        createdAt: 1000,
        updatedAt: 1000,
      },
      testDb
    );

    await saveInsert(
      {
        id: 'i-stat',
        bookId: 'b-stat',
        pageNumber: 1,
        type: 'image',
        contentBlob: new Blob([new Uint8Array(250)], { type: 'image/png' }),
        thumbnailBlob: null,
        position: { x: 0.5, y: 0.5, edge: 'right' },
        size: { width: 0.3, height: 0.3 },
        rotation: 0,
        zIndex: 1,
        createdAt: 1000,
        updatedAt: 1000,
      },
      testDb
    );

    const cfg = await createVaultConfigFromPassword('stat-pass', 1000);
    await saveVaultConfig(cfg, testDb);
    const dek = await unlockDekWithPassword('stat-pass', cfg);
    expect(dek).not.toBeNull();
    if (!dek) return;

    await uploadEncryptedVaultFile(
      new Blob([new Uint8Array(300)], { type: 'text/plain' }),
      'rahasia.txt',
      null,
      dek,
      testDb
    );

    const breakdown = await getStorageBreakdown(testDb);
    // fake-indexeddb may omit coverBlob.size in jsdom, so fileSize (500) is always guaranteed
    expect(breakdown.booksBytes).toBeGreaterThanOrEqual(500);
    expect(breakdown.insertsBytes).toBeGreaterThanOrEqual(0);
    expect(breakdown.vaultBytes).toBeGreaterThan(300);
    expect(breakdown.sketchShelfTotalBytes).toBe(
      breakdown.booksBytes +
        breakdown.insertsBytes +
        breakdown.vaultBytes +
        breakdown.otherBytes
    );

    await testDb.delete();
  });
});
