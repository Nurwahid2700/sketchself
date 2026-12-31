import {
  assertWebCryptoAvailable,
  base64ToBytes,
  bytesToBase64,
  CRYPTO_VERSION,
  generateRandomBytes,
  PBKDF2_ITERATIONS,
} from '@/crypto/crypto-types';
import type { VaultConfig } from '@/types/models';

export async function deriveWrappingKey(
  password: string,
  saltBytes: Uint8Array<ArrayBuffer>,
  iterations: number = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const subtle = assertWebCryptoAvailable();
  const encoder = new TextEncoder();
  const passwordKey = await subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    passwordKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['wrapKey', 'unwrapKey']
  );
}

export async function createVaultConfigFromPassword(
  password: string,
  iterations: number = PBKDF2_ITERATIONS
): Promise<VaultConfig> {
  const subtle = assertWebCryptoAvailable();
  const salt = generateRandomBytes(16);
  const iv = generateRandomBytes(12);
  const wrappingKey = await deriveWrappingKey(password, salt, iterations);

  const dek = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );

  const wrappedBuffer = await subtle.wrapKey('raw', dek, wrappingKey, {
    name: 'AES-GCM',
    iv,
  });

  const now = Date.now();
  return {
    id: 'default',
    cryptoVersion: CRYPTO_VERSION,
    kdf: {
      algorithm: 'PBKDF2',
      hash: 'SHA-256',
      iterations,
      salt: bytesToBase64(salt),
    },
    wrappedDek: {
      ciphertext: bytesToBase64(new Uint8Array(wrappedBuffer)),
      iv: bytesToBase64(iv),
    },
    createdAt: now,
    updatedAt: now,
  };
}

export async function unlockDekWithPassword(
  password: string,
  config: VaultConfig
): Promise<CryptoKey | null> {
  const subtle = assertWebCryptoAvailable();
  const salt = base64ToBytes(config.kdf.salt);
  const iv = base64ToBytes(config.wrappedDek.iv);
  const wrapped = base64ToBytes(config.wrappedDek.ciphertext);

  try {
    const wrappingKey = await deriveWrappingKey(
      password,
      salt,
      config.kdf.iterations
    );

    const dek = await subtle.unwrapKey(
      'raw',
      wrapped,
      wrappingKey,
      { name: 'AES-GCM', iv },
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    return dek;
  } catch {
    return null;
  }
}
