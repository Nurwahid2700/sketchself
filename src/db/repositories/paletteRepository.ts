import { db, type SketchShelfDatabase } from '@/db/database';
import type { DrawingPalette } from '@/types/models';

export async function listPalettes(
  database: SketchShelfDatabase = db
): Promise<DrawingPalette[]> {
  return database.drawingPalettes.orderBy('updatedAt').reverse().toArray();
}

export async function savePalette(
  palette: DrawingPalette,
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.drawingPalettes.put(palette);
}

export async function deletePalette(
  id: string,
  database: SketchShelfDatabase = db
): Promise<void> {
  await database.drawingPalettes.delete(id);
}
