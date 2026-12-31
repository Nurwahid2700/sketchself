import { describe, expect, it } from 'vitest';
import {
  isValidHexColor,
  normalizeHexColor,
  validatePageNumberInput,
  validatePasswordSetup,
} from '@/lib/validation';

describe('Validation utilities', () => {
  it('validates password length and confirmation match', () => {
    expect(validatePasswordSetup('12345', '12345').valid).toBe(false);
    expect(validatePasswordSetup('123456', '654321').valid).toBe(false);
    expect(validatePasswordSetup('123456', '123456').valid).toBe(true);
  });

  it('validates and normalizes HEX colors', () => {
    expect(isValidHexColor('#b8502f')).toBe(true);
    expect(isValidHexColor('invalid')).toBe(false);
    expect(isValidHexColor('#123')).toBe(false);
    expect(normalizeHexColor('b8502f')).toBe('#B8502F');
    expect(normalizeHexColor('#zzzzzz')).toBeNull();
  });

  it('validates page number jumps within 1..totalPages', () => {
    expect(validatePageNumberInput('1', 12)).toBe(1);
    expect(validatePageNumberInput('12', 12)).toBe(12);
    expect(validatePageNumberInput('0', 12)).toBeNull();
    expect(validatePageNumberInput('13', 12)).toBeNull();
    expect(validatePageNumberInput('abc', 12)).toBeNull();
  });
});
