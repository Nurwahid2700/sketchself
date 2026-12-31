import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  Book,
  DrawingPalette,
  InsertItem,
  ReadingProgress,
  SearchIndexEntry,
  VaultConfig,
  VaultFolder,
  VaultItem,
} from '@/types/models';

export class SketchShelfDatabase extends Dexie {
  books!: Table<Book, string>;
  inserts!: Table<InsertItem, string>;
  readingProgress!: Table<ReadingProgress, string>;
  appSettings!: Table<AppSettings, 'default'>;
  drawingPalettes!: Table<DrawingPalette, string>;
  searchIndex!: Table<SearchIndexEntry, string>;
  vaultConfig!: Table<VaultConfig, 'default'>;
  vaultFolders!: Table<VaultFolder, string>;
  vaultItems!: Table<VaultItem, string>;

  constructor(name = 'SketchShelfDB') {
    super(name);

    this.version(1).stores({
      books: 'id, title, isDummy, updatedAt',
      inserts: 'id, bookId, [bookId+pageNumber], updatedAt',
      readingProgress: 'bookId, updatedAt',
      appSettings: 'id',
      drawingPalettes: 'id, updatedAt',
      searchIndex: 'id, bookId, [bookId+pageNumber]',
      vaultConfig: 'id',
      vaultFolders: 'id, parentId',
      vaultItems: 'id, folderId, updatedAt',
    });
  }
}

export const db = new SketchShelfDatabase();
