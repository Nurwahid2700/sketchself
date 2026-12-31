import JSZip from 'jszip';
import { beforeEach, describe, expect, it } from 'vitest';
import { SketchShelfDatabase } from '@/db/database';
import { saveBook, listBooks } from '@/db/repositories/bookRepository';
import { saveInsert, listInsertsForBook } from '@/db/repositories/insertRepository';
import { savePalette, listPalettes } from '@/db/repositories/paletteRepository';
import { saveReadingProgress, getReadingProgress } from '@/db/repositories/progressRepository';
import { saveVaultConfig } from '@/db/repositories/vaultRepository';
import {
  createVaultConfigFromPassword,
  unlockDekWithPassword,
} from '@/crypto/key-derivation';
import {
  createEncryptedVaultFolder,
  decryptVaultItemBlob,
  listDecryptedVaultFolders,
  uploadEncryptedVaultFile,
} from '@/features/private-vault/vaultService';
import {
  exportBackupZip,
  parseAndValidateBackupZip,
  restoreBackupFromSummary,
} from '@/backup/backupService';
import { readBlobAsArrayBuffer } from '@/crypto/encryption';

describe('Backup & Restore ZIP integration', () => {
  let sourceDb: SketchShelfDatabase;
  let targetDb: SketchShelfDatabase;

  beforeEach(async () => {
    sourceDb = new SketchShelfDatabase(`test-backup-src-${Math.random()}`);
    targetDb = new SketchShelfDatabase(`test-backup-dst-${Math.random()}`);
    await sourceDb.open();
    await targetDb.open();
  });

  it('exports full backup keeping vault ciphertext and restores cleanly to a fresh DB', async () => {
    const config = await createVaultConfigFromPassword('pass-cadangan', 1000);
    await saveVaultConfig(config, sourceDb);
    const dek = await unlockDekWithPassword('pass-cadangan', config);
    if (!dek) throw new Error('DEK unlock failed');

    await saveBook(
      {
        id: 'book-x',
        title: 'Buku Perspektif',
        originalFileName: 'perspektif.pdf',
        fileBlob: new Blob(['%PDF-1.4\n%fake'], { type: 'application/pdf' }),
        coverBlob: null,
        pageCount: 10,
        lastReadPage: 4,
        isDummy: false,
        fileSize: 14,
        createdAt: 1000,
        updatedAt: 1000,
      },
      sourceDb
    );
    await saveReadingProgress('book-x', 4, 1.25, sourceDb);
    await saveInsert(
      {
        id: 'ins-x',
        bookId: 'book-x',
        pageNumber: 4,
        type: 'drawing',
        contentBlob: new Blob(['png-data'], { type: 'image/png' }),
        thumbnailBlob: null,
        position: { x: 0.6, y: 0.3, edge: 'right' },
        size: { width: 0.3, height: 0.3 },
        rotation: 0,
        zIndex: 1,
        createdAt: 1000,
        updatedAt: 1000,
      },
      sourceDb
    );
    await savePalette(
      {
        id: 'pal-x',
        name: 'Monokrom',
        colors: ['#24221F', '#FFFFFF'],
        createdAt: 1000,
        updatedAt: 1000,
      },
      sourceDb
    );

    const folder = await createEncryptedVaultFolder('Rahasia', null, dek, sourceDb);
    const vItem = await uploadEncryptedVaultFile(
      new Blob(['isi-privat-rahasia'], { type: 'text/plain' }),
      'dokumen-privat.txt',
      folder.id,
      dek,
      sourceDb
    );

    const zipBlob = await exportBackupZip(sourceDb);

    // Verify private data inside ZIP is ciphertext, NOT plaintext
    const loadedZip = await JSZip.loadAsync(await readBlobAsArrayBuffer(zipBlob));
    const manifestRaw = await loadedZip.file('manifest.json')!.async('string');
    expect(manifestRaw).not.toContain('dokumen-privat.txt');
    expect(manifestRaw).not.toContain('Rahasia');
    expect(manifestRaw).not.toContain('isi-privat-rahasia');

    // Restore into targetDb
    const summary = await parseAndValidateBackupZip(zipBlob);
    await restoreBackupFromSummary(summary, 'replace', targetDb);

    expect(await listBooks(targetDb)).toHaveLength(1);
    expect((await getReadingProgress('book-x', targetDb))?.currentPage).toBe(4);
    expect(await listInsertsForBook('book-x', targetDb)).toHaveLength(1);
    expect(await listPalettes(targetDb)).toHaveLength(1);

    // Unlock restored vault with original password
    const restoredConfig = await targetDb.vaultConfig.get('default');
    expect(restoredConfig).toBeDefined();
    const restoredDek = await unlockDekWithPassword('pass-cadangan', restoredConfig!);
    expect(restoredDek).not.toBeNull();

    const restoredFolders = await listDecryptedVaultFolders(restoredDek!, targetDb);
    expect(restoredFolders[0].name).toBe('Rahasia');

    const { blob, metadata } = await decryptVaultItemBlob(vItem.id, restoredDek!, targetDb);
    expect(metadata.name).toBe('dokumen-privat.txt');
    const text = new TextDecoder().decode(await readBlobAsArrayBuffer(blob));
    expect(text).toBe('isi-privat-rahasia');

    await sourceDb.delete();
    await targetDb.delete();
  });

  it('rejects corrupt backup without modifying existing data', async () => {
    await saveBook(
      {
        id: 'existing-1',
        title: 'Buku Tetap Ada',
        originalFileName: 'tetap.pdf',
        fileBlob: new Blob(['%PDF-1.4']),
        coverBlob: null,
        pageCount: 2,
        lastReadPage: 1,
        isDummy: false,
        fileSize: 8,
        createdAt: 1000,
        updatedAt: 1000,
      },
      targetDb
    );

    const corrupt = new Blob(['not-a-zip'], { type: 'application/zip' });
    await expect(parseAndValidateBackupZip(corrupt)).rejects.toThrow();

    expect(await listBooks(targetDb)).toHaveLength(1);
    await targetDb.delete();
    await sourceDb.delete();
  });
});
