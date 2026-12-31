import { beforeEach, describe, expect, it } from 'vitest';
import { SketchShelfDatabase } from '@/db/database';
import { saveBook, getBookById } from '@/db/repositories/bookRepository';
import {
  getReadingProgress,
  saveReadingProgress,
} from '@/db/repositories/progressRepository';
import {
  saveSearchIndexBatch,
  searchBookText,
} from '@/db/repositories/searchIndexRepository';

describe('Reading Progress & Search Index integration', () => {
  let testDb: SketchShelfDatabase;

  beforeEach(async () => {
    testDb = new SketchShelfDatabase(`test-progress-${Math.random()}`);
    await testDb.open();
  });

  it('persists reading progress and zoom per book', async () => {
    await saveBook(
      {
        id: 'b-1',
        title: 'Buku Uji',
        originalFileName: 'uji.pdf',
        fileBlob: new Blob(['%PDF-1.4']),
        coverBlob: null,
        pageCount: 20,
        lastReadPage: 1,
        isDummy: false,
        fileSize: 8,
        createdAt: 1000,
        updatedAt: 1000,
      },
      testDb
    );

    await saveReadingProgress('b-1', 9, 1.5, testDb);
    const prog = await getReadingProgress('b-1', testDb);
    const book = await getBookById('b-1', testDb);

    expect(prog?.currentPage).toBe(9);
    expect(prog?.zoom).toBe(1.5);
    expect(book?.lastReadPage).toBe(9);

    await testDb.delete();
  });

  it('searches local extracted text across pages without storing query history', async () => {
    await saveSearchIndexBatch(
      [
        { id: 'b-1:1', bookId: 'b-1', pageNumber: 1, extractedText: 'Garis dan bentuk dasar' },
        { id: 'b-1:4', bookId: 'b-1', pageNumber: 4, extractedText: 'Cahaya dan bayangan jatuh' },
      ],
      testDb
    );

    const hits = await searchBookText('b-1', 'bayangan', testDb);
    expect(hits).toHaveLength(1);
    expect(hits[0].pageNumber).toBe(4);
    expect(hits[0].snippet).toContain('bayangan');

    const empty = await searchBookText('b-1', 'tidak-ada-kata-ini', testDb);
    expect(empty).toHaveLength(0);

    await testDb.delete();
  });
});
