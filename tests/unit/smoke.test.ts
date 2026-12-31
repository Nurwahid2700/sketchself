import { describe, expect, it } from 'vitest';

describe('Environment smoke test', () => {
  it('has Web Crypto API available', () => {
    expect(globalThis.crypto).toBeDefined();
    expect(typeof globalThis.crypto.getRandomValues).toBe('function');
  });

  it('has IndexedDB available via fake-indexeddb', () => {
    expect(globalThis.indexedDB).toBeDefined();
  });
});
