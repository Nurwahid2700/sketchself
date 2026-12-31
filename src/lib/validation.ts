export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PDF_FILE_SIZE_BYTES = 150 * 1024 * 1024; // 150 MB

export interface PasswordValidationResult {
  valid: boolean;
  error: string | null;
}

export function validatePasswordSetup(
  password: string,
  confirmPassword: string
): PasswordValidationResult {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `Password minimal ${MIN_PASSWORD_LENGTH} karakter.`,
    };
  }
  if (password !== confirmPassword) {
    return {
      valid: false,
      error: 'Konfirmasi password tidak cocok.',
    };
  }
  return { valid: true, error: null };
}

export function isValidHexColor(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value.trim());
}

export function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (!/^#[0-9A-Fa-f]{6}$/.test(withHash)) {
    return null;
  }
  return withHash.toUpperCase();
}

export function validatePageNumberInput(
  input: string,
  totalPages: number
): number | null {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const page = Number.parseInt(trimmed, 10);
  if (Number.isNaN(page) || page < 1 || page > totalPages) {
    return null;
  }
  return page;
}

export function isPdfFileCandidate(file: File): boolean {
  const hasPdfExt = file.name.toLowerCase().endsWith('.pdf');
  const hasPdfMime =
    file.type === 'application/pdf' || file.type === '' || file.type === 'application/x-pdf';
  return hasPdfExt && hasPdfMime;
}
