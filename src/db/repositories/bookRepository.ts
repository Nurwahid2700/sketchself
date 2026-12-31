import { db, type SketchShelfDatabase } from '@/db/database';
import type { Book } from '@/types/models';

export async function listBooks(
  database: SketchShelfDatabase = db
): Promise<Book[]> {
  const books = await database.books.orderBy('updatedAt').reverse().toArray();
  return books.sort((a, b) => {
    if (a.isDummy !== b.isDummy) return a.isDummy ? 1 : -1;
    return b.updatedAt - a.updatedAt;
  });
}

export async function getBookById(
  id: string,
  database: SketchShelfDatabase = db
): Promise<Book | undefined> {
  return database.books.get(id);
}

export async function getDummyBook(
  database: SketchShelfDatabase = db
): Promise<Book | undefined> {
  return database.books.filter((book) => book.isDummy).first();
}

export async function findBookBySignature(
  originalFileName: string,
  fileSize: number,
  database: SketchShelfDatabase = db
): Promise<Book | undefined> {
  return database.books
    .filter(
      (book) =>
        !book.isDummy &&
        book.originalFileName === originalFileName &&
        book.fileSize === fileSize
    )
    .first();
}

export async function saveBook(
  book: Book,
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.books.put(book);
}

export async function renameBook(
  id: string,
  newTitle: string,
  database: SketchShelfDatabase = db
): Promise<void> {
  const trimmed = newTitle.trim();
  if (!trimmed) {
    throw new Error('Judul buku tidak boleh kosong.');
  }
  await database.books.update(id, {
    title: trimmed,
    updatedAt: Date.now(),
  });
}

export async function updateBookLastReadPage(
  id: string,
  pageNumber: number,
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.books.update(id, {
    lastReadPage: pageNumber,
    updatedAt: Date.now(),
  });
}

export async function deleteBookCascade(
  id: string,
  database: SketchShelfDatabase = db
): Promise<{ deletedInserts: number }> {
  const book = await database.books.get(id);
  if (!book) {
    return { deletedInserts: 0 };
  }
  if (book.isDummy) {
    throw new Error('Buku panduan bawaan tidak dapat dihapus.');
  }

  return database.transaction(
    'rw',
    [database.books, database.inserts, database.readingProgress, database.searchIndex],
    async () => {
      const deletedInserts = await database.inserts.where('bookId').equals(id).delete();
      await database.readingProgress.delete(id);
      await database.searchIndex.where('bookId').equals(id).delete();
      await database.books.delete(id);
      return { deletedInserts };
    }
  );
}
