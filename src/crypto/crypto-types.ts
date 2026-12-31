export const CRYPTO_VERSION = 1;
export const PBKDF2_ITERATIONS = 310_000;
export const VAULT_CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB

export function assertWebCryptoAvailable(): SubtleCrypto {
  if (
    typeof globalThis.crypto === 'undefined' ||
    typeof globalThis.crypto.subtle === 'undefined' ||
    typeof globalThis.crypto.getRandomValues !== 'function'
  ) {
    throw new Error(
      'Web Crypto API tidak tersedia. Pastikan aplikasi dibuka melalui HTTPS atau localhost.'
    );
  }
  return globalThis.crypto.subtle;
}

export function generateRandomBytes(length: number): Uint8Array<ArrayBuffer> {
  assertWebCryptoAvailable();
  const buf = new ArrayBuffer(length);
  const bytes = new Uint8Array(buf);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buf = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
