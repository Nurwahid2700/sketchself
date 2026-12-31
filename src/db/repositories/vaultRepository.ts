import { db, type SketchShelfDatabase } from '@/db/database';
import type { VaultConfig, VaultFolder, VaultItem } from '@/types/models';

export async function getVaultConfig(
  database: SketchShelfDatabase = db
): Promise<VaultConfig | undefined> {
  return database.vaultConfig.get('default');
}

export async function saveVaultConfig(
  config: VaultConfig,
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.vaultConfig.put(config);
}

export async function listVaultFolders(
  database: SketchShelfDatabase = db
): Promise<VaultFolder[]> {
  return database.vaultFolders.toArray();
}

export async function saveVaultFolder(
  folder: VaultFolder,
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.vaultFolders.put(folder);
}

export async function deleteVaultFolderSafe(
  folderId: string,
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.transaction(
    'rw',
    [database.vaultFolders, database.vaultItems],
    async () => {
      const folder = await database.vaultFolders.get(folderId);
      const targetParentId = folder?.parentId ?? null;

      // Move child folders to parent so no orphan folders remain
      await database.vaultFolders
        .where('parentId')
        .equals(folderId)
        .modify({ parentId: targetParentId, updatedAt: Date.now() });

      // Move items in deleted folder to parent folder or root (null)
      await database.vaultItems
        .where('folderId')
        .equals(folderId)
        .modify({ folderId: targetParentId, updatedAt: Date.now() });

      await database.vaultFolders.delete(folderId);
    }
  );
}

export async function listVaultItems(
  folderId?: string | null,
  database: SketchShelfDatabase = db
): Promise<VaultItem[]> {
  if (folderId === undefined) {
    return database.vaultItems.orderBy('updatedAt').reverse().toArray();
  }
  const items = await database.vaultItems
    .filter((item) => item.folderId === folderId)
    .toArray();
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getVaultItem(
  id: string,
  database: SketchShelfDatabase = db
): Promise<VaultItem | undefined> {
  return database.vaultItems.get(id);
}

export async function saveVaultItem(
  item: VaultItem,
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.vaultItems.put(item);
}

export async function moveVaultItems(
  itemIds: string[],
  targetFolderId: string | null,
  database: SketchShelfDatabase = db
): Promise<void> {
  const now = Date.now();
  await database.transaction('rw', database.vaultItems, async () => {
    for (const id of itemIds) {
      await database.vaultItems.update(id, {
        folderId: targetFolderId,
        updatedAt: now,
      });
    }
  });
}

export async function deleteVaultItems(
  itemIds: string[],
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.vaultItems.bulkDelete(itemIds);
}
