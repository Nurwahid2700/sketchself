import { beforeEach, describe, expect, it } from 'vitest';
import { SketchShelfDatabase } from '@/db/database';
import {
  createVaultConfigFromPassword,
  unlockDekWithPassword,
} from '@/crypto/key-derivation';
import { saveVaultConfig } from '@/db/repositories/vaultRepository';
import {
  createEncryptedVaultFolder,
  decryptVaultItemBlob,
  deleteVaultFolder,
  deleteVaultFolderWithContents,
  deleteVaultItemsById,
  listDecryptedVaultFolders,
  listDecryptedVaultItems,
  moveVaultItemsToFolder,
  renameEncryptedVaultFolder,
  renameEncryptedVaultItem,
  uploadEncryptedVaultFile,
} from '@/features/private-vault/vaultService';

describe('Private Vault encrypted operations integration', () => {
  let testDb: SketchShelfDatabase;
  let dek: CryptoKey;

  beforeEach(async () => {
    testDb = new SketchShelfDatabase(`test-vault-${Math.random()}`);
    await testDb.open();
    const config = await createVaultConfigFromPassword('vault-rahasia', 1000);
    await saveVaultConfig(config, testDb);
    const key = await unlockDekWithPassword('vault-rahasia', config);
    if (!key) throw new Error('Failed to unlock DEK');
    dek = key;
  });

  it('creates, renames, and safely deletes folders without orphaning items', async () => {
    const folder = await createEncryptedVaultFolder('Referensi Anatomi', null, dek, testDb);
    const rawFolders = await testDb.vaultFolders.toArray();
    expect(rawFolders[0].encryptedName.ciphertext).not.toContain('Anatomi');

    const item = await uploadEncryptedVaultFile(
      new Blob(['secret-sketch-bytes'], { type: 'text/plain' }),
      'pose-rahasia.txt',
      folder.id,
      dek,
      testDb
    );

    const rawItems = await testDb.vaultItems.toArray();
    expect(rawItems[0].encryptedMetadata.ciphertext).not.toContain('pose-rahasia');

    await renameEncryptedVaultFolder(folder, 'Sketsa Pose', dek, testDb);
    const folders = await listDecryptedVaultFolders(dek, testDb);
    expect(folders[0].name).toBe('Sketsa Pose');

    // Delete folder safely -> item moves to root (null)
    await deleteVaultFolder(folder.id, testDb);
    expect(await listDecryptedVaultFolders(dek, testDb)).toHaveLength(0);
    const rootItems = await listDecryptedVaultItems(null, dek, testDb);
    expect(rootItems).toHaveLength(1);
    expect(rootItems[0].id).toBe(item.id);
    expect(rootItems[0].metadata.name).toBe('pose-rahasia.txt');

    await testDb.delete();
  });

  it('renames, moves between folders, decrypts, and deletes vault items', async () => {
    const f1 = await createEncryptedVaultFolder('Folder A', null, dek, testDb);
    const f2 = await createEncryptedVaultFolder('Folder B', null, dek, testDb);

    const uploaded = await uploadEncryptedVaultFile(
      new Blob(['hello-private'], { type: 'text/plain' }),
      'catatan.txt',
      f1.id,
      dek,
      testDb
    );

    await renameEncryptedVaultItem(uploaded.id, 'catatan-baru.txt', dek, testDb);
    await moveVaultItemsToFolder([uploaded.id], f2.id, testDb);

    expect(await listDecryptedVaultItems(f1.id, dek, testDb)).toHaveLength(0);
    const f2Items = await listDecryptedVaultItems(f2.id, dek, testDb);
    expect(f2Items).toHaveLength(1);
    expect(f2Items[0].metadata.name).toBe('catatan-baru.txt');

    const { blob } = await decryptVaultItemBlob(uploaded.id, dek, testDb);
    const buf = await new Promise<ArrayBuffer>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as ArrayBuffer);
      r.onerror = () => reject(r.error);
      r.readAsArrayBuffer(blob);
    });
    expect(new TextDecoder().decode(buf)).toBe('hello-private');

    await deleteVaultItemsById([uploaded.id], testDb);
    expect(await listDecryptedVaultItems(f2.id, dek, testDb)).toHaveLength(0);

    await testDb.delete();
  });

  it('supports cascade folder deletion removing nested subfolders and items safely, and tracks upload stages & abort', async () => {
    const parent = await createEncryptedVaultFolder('Induk', null, dek, testDb);
    const child = await createEncryptedVaultFolder('Subfolder', parent.id, dek, testDb);

    await uploadEncryptedVaultFile(
      new Blob(['a'], { type: 'text/plain' }),
      'a.txt',
      parent.id,
      dek,
      testDb
    );
    await uploadEncryptedVaultFile(
      new Blob(['b'], { type: 'text/plain' }),
      'b.txt',
      child.id,
      dek,
      testDb
    );

    const stages: string[] = [];
    await uploadEncryptedVaultFile(
      new Blob(['c'], { type: 'text/plain' }),
      'c.txt',
      null,
      dek,
      testDb,
      { onStage: (stage) => stages.push(stage) }
    );
    expect(stages).toContain('reading');
    expect(stages).toContain('encrypting');
    expect(stages).toContain('saving');
    expect(stages).toContain('completed');

    // Cancelled upload leaves no database record
    const controller = new AbortController();
    controller.abort();
    await expect(
      uploadEncryptedVaultFile(
        new Blob(['aborted'], { type: 'text/plain' }),
        'aborted.txt',
        null,
        dek,
        testDb,
        { signal: controller.signal }
      )
    ).rejects.toThrow();
    expect(await listDecryptedVaultItems(null, dek, testDb)).toHaveLength(1);

    // Cascade delete removes parent, child, and both files
    const res = await deleteVaultFolderWithContents(parent.id, testDb);
    expect(res.deletedFolders).toBe(2);
    expect(res.deletedItems).toBe(2);
    expect(await listDecryptedVaultFolders(dek, testDb)).toHaveLength(0);

    await testDb.delete();
  });
});
