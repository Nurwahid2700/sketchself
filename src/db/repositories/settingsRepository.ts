import { db, type SketchShelfDatabase } from '@/db/database';
import type { AppSettings, ThemeMode } from '@/types/models';

const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  theme: 'system',
  onboardingCompleted: false,
  storagePersistenceRequested: false,
  recentColors: [],
  updatedAt: 0,
};

export async function getSettings(
  database: SketchShelfDatabase = db
): Promise<AppSettings> {
  const existing = await database.appSettings.get('default');
  if (existing) {
    return existing;
  }
  const initial: AppSettings = { ...DEFAULT_SETTINGS, updatedAt: Date.now() };
  await database.appSettings.put(initial);
  return initial;
}

export async function updateSettings(
  patch: Partial<Omit<AppSettings, 'id'>>,
  database: SketchShelfDatabase = db
): Promise<AppSettings> {
  const current = await getSettings(database);
  const next: AppSettings = {
    ...current,
    ...patch,
    id: 'default',
    updatedAt: Date.now(),
  };
  await database.appSettings.put(next);
  return next;
}

export async function setThemeMode(
  theme: ThemeMode,
  database: SketchShelfDatabase = db
): Promise<AppSettings> {
  return updateSettings({ theme }, database);
}

export async function markOnboardingCompleted(
  database: SketchShelfDatabase = db
): Promise<AppSettings> {
  return updateSettings({ onboardingCompleted: true }, database);
}
