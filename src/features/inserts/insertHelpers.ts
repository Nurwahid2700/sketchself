import { createUuid } from '@/lib/format';
import type { InsertEdge, InsertItem, InsertType } from '@/types/models';

export function clampRatio(val: number, min = 0.04, max = 0.92): number {
  return Math.max(min, Math.min(max, val));
}

export function createNewInsertRecord(params: {
  bookId: string;
  pageNumber: number;
  type: InsertType;
  contentBlob: Blob;
  existingCountOnPage: number;
}): InsertItem {
  const now = Date.now();
  const offset = (params.existingCountOnPage % 5) * 0.09;
  const edges: InsertEdge[] = ['right', 'left', 'right', 'top', 'bottom'];
  const edge = edges[params.existingCountOnPage % edges.length];

  return {
    id: createUuid(),
    bookId: params.bookId,
    pageNumber: params.pageNumber,
    type: params.type,
    contentBlob: params.contentBlob,
    thumbnailBlob: null,
    position: {
      x: edge === 'left' ? 0.06 : 0.56,
      y: clampRatio(0.14 + offset, 0.06, 0.65),
      edge,
    },
    size: {
      width: 0.36,
      height: 0.32,
    },
    rotation: 0,
    zIndex: params.existingCountOnPage + 1,
    createdAt: now,
    updatedAt: now,
  };
}
