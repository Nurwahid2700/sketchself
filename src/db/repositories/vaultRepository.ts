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
  await database.transaction('rw', database.vaultFolders, async () => {
    if (folder.parentId !== null) {
      const parent = await database.vaultFolders.get(folder.parentId);
      if (!parent) {
        throw new Error('Folder induk tidak ditemukan.');
      }
    }
    await database.vaultFolders.put(folder);
  });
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
      let targetParentId = folder?.parentId ?? null;
      if (targetParentId !== null) {
        const parent = await database.vaultFolders.get(targetParentId);
        if (!parent) targetParentId = null;
      }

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

export async function deleteVaultFolderCascade(
  folderId: string,
  database: SketchShelfDatabase = db
): Promise<{ deletedFolders: number; deletedItems: number }> {
  return database.transaction(
    'rw',
    [database.vaultFolders, database.vaultItems],
    async () => {
      const allFolders = await database.vaultFolders.toArray();
      const folderIdsToDelete = new Set<string>([folderId]);

      // Collect all nested descendant folders iteratively
      let added = true;
      while (added) {
        added = false;
        for (const f of allFolders) {
          if (f.parentId && folderIdsToDelete.has(f.parentId) && !folderIdsToDelete.has(f.id)) {
            folderIdsToDelete.add(f.id);
            added = true;
          }
        }
      }

      const folderIdList = Array.from(folderIdsToDelete);
      const allItems = await database.vaultItems.toArray();
      const itemIdsToDelete = allItems
        .filter((item) => item.folderId !== null && folderIdsToDelete.has(item.folderId))
        .map((item) => item.id);

      if (itemIdsToDelete.length > 0) {
        await database.vaultItems.bulkDelete(itemIdsToDelete);
      }
      await database.vaultFolders.bulkDelete(folderIdList);

      return {
        deletedFolders: folderIdList.length,
        deletedItems: itemIdsToDelete.length,
      };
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
  if (folderId === null) {
    // IndexedDB cannot index null directly in .where('folderId').equals(null)
    const all = await database.vaultItems.toArray();
    return all
      .filter((item) => item.folderId === null)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }
  const items = await database.vaultItems
    .where('folderId')
    .equals(folderId)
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
  await database.transaction(
    'rw',
    [database.vaultFolders, database.vaultItems],
    async () => {
      if (targetFolderId !== null) {
        const target = await database.vaultFolders.get(targetFolderId);
        if (!target) throw new Error('Folder tujuan tidak ditemukan.');
      }
      for (const id of itemIds) {
        await database.vaultItems.update(id, {
          folderId: targetFolderId,
          updatedAt: now,
        });
      }
    }
  );
}

export async function deleteVaultItems(
  itemIds: string[],
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.transaction('rw', database.vaultItems, async () => {
    await database.vaultItems.bulkDelete(itemIds);
  });
}
