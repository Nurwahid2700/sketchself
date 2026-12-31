export const DEFAULT_SWATCHES: readonly string[] = [
  '#24221F',
  '#FFFFFF',
  '#D64545',
  '#E8833A',
  '#F2C14E',
  '#5B9A68',
  '#3E7CB1',
  '#7A5BA6',
  '#F1C7A5',
  '#8D5A3B',
];

export const MAX_RECENT_COLORS = 8;

export function pushRecentColor(
  recent: string[],
  hex: string
): string[] {
  const normalized = hex.trim().toUpperCase();
  const filtered = recent.filter((c) => c.toUpperCase() !== normalized);
  return [normalized, ...filtered].slice(0, MAX_RECENT_COLORS);
}
