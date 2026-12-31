import { beforeEach, describe, expect, it } from 'vitest';
import { SketchShelfDatabase } from '@/db/database';
import {
  deleteInsert,
  listInsertsForBook,
  listInsertsForPage,
  saveInsert,
  updateInsert,
} from '@/db/repositories/insertRepository';
import {
  deletePalette,
  listPalettes,
  savePalette,
} from '@/db/repositories/paletteRepository';
import { pushRecentColor } from '@/features/canvas/paletteConstants';

describe('Inserts & Color Palettes integration', () => {
  let testDb: SketchShelfDatabase;

  beforeEach(async () => {
    testDb = new SketchShelfDatabase(`test-inserts-${Math.random()}`);
    await testDb.open();
  });

  it('saves, updates position/size, moves page, and deletes an insert', async () => {
    await saveInsert(
      {
        id: 'ins-a',
        bookId: 'book-1',
        pageNumber: 2,
        type: 'drawing',
        contentBlob: new Blob(['png-bytes'], { type: 'image/png' }),
        thumbnailBlob: null,
        position: { x: 0.7, y: 0.25, edge: 'right' },
        size: { width: 0.35, height: 0.35 },
        rotation: 0,
        zIndex: 1,
        createdAt: 1000,
        updatedAt: 1000,
      },
      testDb
    );

    expect(await listInsertsForPage('book-1', 2, testDb)).toHaveLength(1);

    await updateInsert(
      'ins-a',
      {
        pageNumber: 5,
        position: { x: 0.2, y: 0.4, edge: 'left' },
        size: { width: 0.5, height: 0.45 },
      },
      testDb
    );

    expect(await listInsertsForPage('book-1', 2, testDb)).toHaveLength(0);
    const page5 = await listInsertsForPage('book-1', 5, testDb);
    expect(page5).toHaveLength(1);
    expect(page5[0].size.width).toBe(0.5);

    await deleteInsert('ins-a', testDb);
    expect(await listInsertsForBook('book-1', testDb)).toHaveLength(0);

    await testDb.delete();
  });

  it('persists custom drawing palettes and maintains 8 recent colors', async () => {
    await savePalette(
      {
        id: 'pal-1',
        name: 'Kulit Hangat',
        colors: ['#F1C7A5', '#8D5A3B'],
        createdAt: 1000,
        updatedAt: 1000,
      },
      testDb
    );

    const palettes = await listPalettes(testDb);
    expect(palettes).toHaveLength(1);
    expect(palettes[0].name).toBe('Kulit Hangat');

    let recent: string[] = [];
    for (let i = 0; i < 10; i++) {
      recent = pushRecentColor(recent, `#00000${i}`);
    }
    expect(recent).toHaveLength(8);
    expect(recent[0]).toBe('#000009');

    await deletePalette('pal-1', testDb);
    expect(await listPalettes(testDb)).toHaveLength(0);

    await testDb.delete();
  });
});
