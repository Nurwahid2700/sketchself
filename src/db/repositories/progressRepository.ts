import { db, type SketchShelfDatabase } from '@/db/database';
import type { ReadingProgress } from '@/types/models';

export async function getReadingProgress(
  bookId: string,
  database: SketchShelfDatabase = db
): Promise<ReadingProgress | undefined> {
  return database.readingProgress.get(bookId);
}

export async function saveReadingProgress(
  bookId: string,
  currentPage: number,
  zoom: number,
  database: SketchShelfDatabase = db
): Promise<void> {
  const now = Date.now();
  await database.transaction(
    'rw',
    [database.readingProgress, database.books],
    async () => {
      await database.readingProgress.put({
        bookId,
        currentPage,
        zoom,
        updatedAt: now,
      });
      await database.books.update(bookId, {
        lastReadPage: currentPage,
        updatedAt: now,
      });
    }
  );
}
