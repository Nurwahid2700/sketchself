import { beforeEach, describe, expect, it } from 'vitest';
import { SketchShelfDatabase } from '@/db/database';
import {
  deleteBookCascade,
  getBookById,
  listBooks,
  renameBook,
  saveBook,
} from '@/db/repositories/bookRepository';
import { saveInsert, listInsertsForBook } from '@/db/repositories/insertRepository';
import { saveSearchIndexBatch, searchBookText } from '@/db/repositories/searchIndexRepository';
import { generateDummySketchGuidePdf } from '@/pdf/dummy-book';
import type { Book } from '@/types/models';

describe('Book Repository & Dummy PDF integration', () => {
  let testDb: SketchShelfDatabase;

  beforeEach(async () => {
    testDb = new SketchShelfDatabase(`test-db-${Math.random()}`);
    await testDb.open();
  });

  it('generates 12-page searchable Indonesian dummy PDF', async () => {
    const { pdfBlob, searchEntries } = await generateDummySketchGuidePdf();
    expect(pdfBlob.size).toBeGreaterThan(1000);
    expect(searchEntries).toHaveLength(12);
    expect(searchEntries[0].extractedText).toContain('Alat dan Persiapan');
    expect(searchEntries[11].extractedText).toContain('Rencana Latihan Berikutnya');
  });

  it('adds, renames, searches, and cascade-deletes a user book while protecting dummy book', async () => {
    const dummy: Book = {
      id: 'dummy-1',
      title: 'Panduan Sketsa Dasar',
      originalFileName: 'panduan.pdf',
      fileBlob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      coverBlob: null,
      pageCount: 12,
      lastReadPage: 1,
      isDummy: true,
      fileSize: 8,
      createdAt: 1000,
      updatedAt: 1000,
    };

    const userBook: Book = {
      id: 'book-1',
      title: 'Anatomi Dasar',
      originalFileName: 'anatomi.pdf',
      fileBlob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      coverBlob: null,
      pageCount: 5,
      lastReadPage: 1,
      isDummy: false,
      fileSize: 8,
      createdAt: 2000,
      updatedAt: 2000,
    };

    await saveBook(dummy, testDb);
    await saveBook(userBook, testDb);

    await saveInsert(
      {
        id: 'ins-1',
        bookId: 'book-1',
        pageNumber: 2,
        type: 'image',
        contentBlob: new Blob(['img']),
        thumbnailBlob: null,
        position: { x: 0.8, y: 0.2, edge: 'right' },
        size: { width: 0.3, height: 0.3 },
        rotation: 0,
        zIndex: 1,
        createdAt: 2000,
        updatedAt: 2000,
      },
      testDb
    );

    await saveSearchIndexBatch(
      [
        {
          id: 'book-1:1',
          bookId: 'book-1',
          pageNumber: 1,
          extractedText: 'Proporsi tulang bahu dan lengan',
        },
      ],
      testDb
    );

    const matches = await searchBookText('book-1', 'bahu', testDb);
    expect(matches).toHaveLength(1);
    expect(matches[0].pageNumber).toBe(1);

    await renameBook('book-1', 'Anatomi Lanjut', testDb);
    const updated = await getBookById('book-1', testDb);
    expect(updated?.title).toBe('Anatomi Lanjut');

    await expect(deleteBookCascade('dummy-1', testDb)).rejects.toThrow();

    const { deletedInserts } = await deleteBookCascade('book-1', testDb);
    expect(deletedInserts).toBe(1);
    expect(await listInsertsForBook('book-1', testDb)).toHaveLength(0);
    expect(await listBooks(testDb)).toHaveLength(1);

    await testDb.delete();
  });
});
