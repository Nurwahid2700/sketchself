import {
  decryptBinaryChunk,
  decryptBlobChunked,
  decryptString,
  encryptBinaryChunk,
  encryptBlobChunked,
  encryptString,
  readBlobAsArrayBuffer,
} from '@/crypto/encryption';
import { CRYPTO_VERSION, VAULT_CHUNK_SIZE } from '@/crypto/crypto-types';
import {
  deleteVaultFolderSafe,
  deleteVaultItems,
  getVaultItem,
  listVaultFolders,
  listVaultItems,
  moveVaultItems,
  saveVaultFolder,
  saveVaultItem,
} from '@/db/repositories/vaultRepository';
import type { SketchShelfDatabase } from '@/db/database';
import { db } from '@/db/database';
import { createUuid } from '@/lib/format';
import type {
  DecryptedVaultFolder,
  DecryptedVaultItem,
  DecryptedVaultItemMetadata,
  EncryptedBinaryChunk,
  VaultFolder,
  VaultItem,
} from '@/types/models';

const MAX_VAULT_FILE_SIZE = 100 * 1024 * 1024; // 100 MB

async function createImageThumbnail(
  file: Blob
): Promise<{ thumbBlob: Blob; width?: number; height?: number } | null> {
  if (typeof document === 'undefined' || !file.type.startsWith('image/')) {
    return null;
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 320;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (thumbBlob) => {
            canvas.width = 0;
            canvas.height = 0;
            URL.revokeObjectURL(url);
            if (!thumbBlob) {
              resolve(null);
              return;
            }
            resolve({ thumbBlob, width: img.width, height: img.height });
          },
          'image/jpeg',
          0.78
        );
      } catch {
        URL.revokeObjectURL(url);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export async function listDecryptedVaultFolders(
  dek: CryptoKey,
  database: SketchShelfDatabase = db
): Promise<DecryptedVaultFolder[]> {
  const encryptedFolders = await listVaultFolders(database);
  const result: DecryptedVaultFolder[] = [];

  for (const folder of encryptedFolders) {
    const name = await decryptString(
      folder.encryptedName,
      dek,
      `vault-folder:v1:${folder.id}`
    );
    result.push({
      id: folder.id,
      parentId: folder.parentId,
      name,
      createdAt: folder.createdAt,
      updatedAt: folder.updatedAt,
    });
  }

  return result.sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export async function createEncryptedVaultFolder(
  name: string,
  parentId: string | null,
  dek: CryptoKey,
  database: SketchShelfDatabase = db
): Promise<DecryptedVaultFolder> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Nama folder tidak boleh kosong.');
  }
  const id = createUuid();
  const now = Date.now();
  const encryptedName = await encryptString(
    trimmed,
    dek,
    `vault-folder:v1:${id}`
  );

  const folder: VaultFolder = {
    id,
    parentId,
    cryptoVersion: CRYPTO_VERSION,
    encryptedName,
    createdAt: now,
    updatedAt: now,
  };
  await saveVaultFolder(folder, database);

  return {
    id,
    parentId,
    name: trimmed,
    createdAt: now,
    updatedAt: now,
  };
}

export async function renameEncryptedVaultFolder(
  folder: DecryptedVaultFolder,
  newName: string,
  dek: CryptoKey,
  database: SketchShelfDatabase = db
): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed) {
    throw new Error('Nama folder tidak boleh kosong.');
  }
  const encryptedName = await encryptString(
    trimmed,
    dek,
    `vault-folder:v1:${folder.id}`
  );
  await saveVaultFolder(
    {
      id: folder.id,
      parentId: folder.parentId,
      cryptoVersion: CRYPTO_VERSION,
      encryptedName,
      createdAt: folder.createdAt,
      updatedAt: Date.now(),
    },
    database
  );
}

export async function deleteVaultFolder(
  folderId: string,
  database: SketchShelfDatabase = db
): Promise<void> {
  await deleteVaultFolderSafe(folderId, database);
}

export async function listDecryptedVaultItems(
  folderId: string | null,
  dek: CryptoKey,
  database: SketchShelfDatabase = db
): Promise<DecryptedVaultItem[]> {
  const encryptedItems = await listVaultItems(folderId, database);
  const result: DecryptedVaultItem[] = [];

  for (const item of encryptedItems) {
    const metaJson = await decryptString(
      item.encryptedMetadata,
      dek,
      `vault-item-meta:v1:${item.id}`
    );
    const metadata = JSON.parse(metaJson) as DecryptedVaultItemMetadata;

    let thumbnailUrl: string | null = null;
    if (item.encryptedThumbnail && typeof URL.createObjectURL === 'function') {
      const thumbBuf = await decryptBinaryChunk(
        item.encryptedThumbnail,
        dek,
        `vault-item-thumb:v1:${item.id}`
      );
      const thumbBlob = new Blob([thumbBuf], { type: 'image/jpeg' });
      thumbnailUrl = URL.createObjectURL(thumbBlob);
    }

    result.push({
      id: item.id,
      folderId: item.folderId,
      metadata,
      thumbnailUrl,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }

  return result;
}

export async function uploadEncryptedVaultFile(
  file: File | Blob,
  fileName: string,
  folderId: string | null,
  dek: CryptoKey,
  database: SketchShelfDatabase = db
): Promise<VaultItem> {
  if (file.size > MAX_VAULT_FILE_SIZE) {
    throw new Error('Ukuran file melebihi batas 100 MB untuk ruang privat.');
  }

  const id = createUuid();
  const now = Date.now();
  const thumbInfo = await createImageThumbnail(file);

  const metadata: DecryptedVaultItemMetadata = {
    name: fileName.trim() || 'file-tanpa-nama',
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    width: thumbInfo?.width,
    height: thumbInfo?.height,
    createdAt: now,
  };

  const encryptedMetadata = await encryptString(
    JSON.stringify(metadata),
    dek,
    `vault-item-meta:v1:${id}`
  );

  const encryptedContent = await encryptBlobChunked(
    file,
    dek,
    id,
    VAULT_CHUNK_SIZE
  );

  let encryptedThumbnail: EncryptedBinaryChunk | null = null;
  if (thumbInfo?.thumbBlob) {
    const thumbBuf = await readBlobAsArrayBuffer(thumbInfo.thumbBlob);
    encryptedThumbnail = await encryptBinaryChunk(
      thumbBuf,
      dek,
      `vault-item-thumb:v1:${id}`
    );
  }

  const item: VaultItem = {
    id,
    folderId,
    cryptoVersion: CRYPTO_VERSION,
    encryptedMetadata,
    encryptedContent,
    encryptedThumbnail,
    createdAt: now,
    updatedAt: now,
  };

  await saveVaultItem(item, database);
  return item;
}

export async function decryptVaultItemBlob(
  itemId: string,
  dek: CryptoKey,
  database: SketchShelfDatabase = db
): Promise<{ blob: Blob; metadata: DecryptedVaultItemMetadata }> {
  const item = await getVaultItem(itemId, database);
  if (!item) {
    throw new Error('Item privat tidak ditemukan.');
  }
  const metaJson = await decryptString(
    item.encryptedMetadata,
    dek,
    `vault-item-meta:v1:${item.id}`
  );
  const metadata = JSON.parse(metaJson) as DecryptedVaultItemMetadata;
  const blob = await decryptBlobChunked(
    item.encryptedContent,
    dek,
    item.id,
    metadata.mimeType
  );
  return { blob, metadata };
}

export async function renameEncryptedVaultItem(
  itemId: string,
  newName: string,
  dek: CryptoKey,
  database: SketchShelfDatabase = db
): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed) {
    throw new Error('Nama file tidak boleh kosong.');
  }
  const item = await getVaultItem(itemId, database);
  if (!item) {
    throw new Error('Item privat tidak ditemukan.');
  }

  const metaJson = await decryptString(
    item.encryptedMetadata,
    dek,
    `vault-item-meta:v1:${item.id}`
  );
  const metadata = JSON.parse(metaJson) as DecryptedVaultItemMetadata;
  const updatedMeta: DecryptedVaultItemMetadata = {
    ...metadata,
    name: trimmed,
  };

  const encryptedMetadata = await encryptString(
    JSON.stringify(updatedMeta),
    dek,
    `vault-item-meta:v1:${item.id}`
  );

  await saveVaultItem(
    {
      ...item,
      encryptedMetadata,
      updatedAt: Date.now(),
    },
    database
  );
}

export async function moveVaultItemsToFolder(
  itemIds: string[],
  targetFolderId: string | null,
  database: SketchShelfDatabase = db
): Promise<void> {
  await moveVaultItems(itemIds, targetFolderId, database);
}

export async function deleteVaultItemsById(
  itemIds: string[],
  database: SketchShelfDatabase = db
): Promise<void> {
  await deleteVaultItems(itemIds, database);
}
