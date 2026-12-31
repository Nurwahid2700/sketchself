import { db, type SketchShelfDatabase } from '@/db/database';
import type { InsertItem } from '@/types/models';

export async function listInsertsForBook(
  bookId: string,
  database: SketchShelfDatabase = db
): Promise<InsertItem[]> {
  return database.inserts.where('bookId').equals(bookId).sortBy('zIndex');
}

export async function listInsertsForPage(
  bookId: string,
  pageNumber: number,
  database: SketchShelfDatabase = db
): Promise<InsertItem[]> {
  return database.inserts
    .where('[bookId+pageNumber]')
    .equals([bookId, pageNumber])
    .sortBy('zIndex');
}

export async function countInsertsForBook(
  bookId: string,
  database: SketchShelfDatabase = db
): Promise<number> {
  return database.inserts.where('bookId').equals(bookId).count();
}

export async function saveInsert(
  insert: InsertItem,
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.inserts.put(insert);
}

export async function updateInsert(
  id: string,
  patch: Partial<Omit<InsertItem, 'id' | 'bookId' | 'createdAt'>>,
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.inserts.update(id, {
    ...patch,
    updatedAt: Date.now(),
  });
}

export async function deleteInsert(
  id: string,
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.inserts.delete(id);
}
