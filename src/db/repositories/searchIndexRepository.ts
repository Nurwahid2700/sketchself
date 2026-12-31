import { db, type SketchShelfDatabase } from '@/db/database';
import type { SearchIndexEntry } from '@/types/models';

export interface SearchMatch {
  pageNumber: number;
  snippet: string;
}

export async function saveSearchIndexBatch(
  entries: SearchIndexEntry[],
  database: SketchShelfDatabase = db
): Promise<void> {
  if (entries.length === 0) return;
  await database.searchIndex.bulkPut(entries);
}

export async function getBookSearchIndexCount(
  bookId: string,
  database: SketchShelfDatabase = db
): Promise<number> {
  return database.searchIndex.where('bookId').equals(bookId).count();
}

export async function searchBookText(
  bookId: string,
  query: string,
  database: SketchShelfDatabase = db
): Promise<SearchMatch[]> {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  const entries = await database.searchIndex
    .where('bookId')
    .equals(bookId)
    .toArray();

  const matches: SearchMatch[] = [];
  for (const entry of entries.sort((a, b) => a.pageNumber - b.pageNumber)) {
    const idx = entry.extractedText.toLowerCase().indexOf(normalized);
    if (idx !== -1) {
      const start = Math.max(0, idx - 32);
      const end = Math.min(entry.extractedText.length, idx + normalized.length + 48);
      const prefix = start > 0 ? '...' : '';
      const suffix = end < entry.extractedText.length ? '...' : '';
      matches.push({
        pageNumber: entry.pageNumber,
        snippet: `${prefix}${entry.extractedText.slice(start, end).trim()}${suffix}`,
      });
    }
  }
  return matches;
}
