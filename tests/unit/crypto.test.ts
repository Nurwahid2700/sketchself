import { describe, expect, it } from 'vitest';
import {
  createVaultConfigFromPassword,
  unlockDekWithPassword,
} from '@/crypto/key-derivation';
import {
  decryptBlobChunked,
  decryptString,
  encryptBlobChunked,
  encryptString,
  readBlobAsArrayBuffer,
} from '@/crypto/encryption';

describe('Crypto & Envelope Encryption', () => {
  it('wraps and unwraps DEK with correct password and rejects wrong password', async () => {
    const config = await createVaultConfigFromPassword('rahasia123', 1000);
    expect(config.kdf.algorithm).toBe('PBKDF2');
    expect(config.kdf.salt).toBeTruthy();

    const dek = await unlockDekWithPassword('rahasia123', config);
    expect(dek).not.toBeNull();

    const wrongDek = await unlockDekWithPassword('salah-password', config);
    expect(wrongDek).toBeNull();
  });

  it('produces unique IVs for every string encryption and detects tampered ciphertext', async () => {
    const config = await createVaultConfigFromPassword('kunci-uji', 1000);
    const dek = await unlockDekWithPassword('kunci-uji', config);
    expect(dek).not.toBeNull();
    if (!dek) return;

    const p1 = await encryptString('folder-sketsa', dek, 'vault-folder:v1');
    const p2 = await encryptString('folder-sketsa', dek, 'vault-folder:v1');

    expect(p1.iv).not.toBe(p2.iv);
    expect(p1.ciphertext).not.toBe(p2.ciphertext);

    const dec = await decryptString(p1, dek, 'vault-folder:v1');
    expect(dec).toBe('folder-sketsa');

    // Wrong AAD context fails authentication
    await expect(
      decryptString(p1, dek, 'wrong-context')
    ).rejects.toThrow();
  });

  it('encrypts and decrypts binary blobs across chunks', async () => {
    const config = await createVaultConfigFromPassword('blob-uji', 1000);
    const dek = await unlockDekWithPassword('blob-uji', config);
    expect(dek).not.toBeNull();
    if (!dek) return;

    const raw = new Uint8Array(1024 * 5);
    for (let i = 0; i < raw.length; i++) raw[i] = i % 256;
    const blob = new Blob([raw], { type: 'application/octet-stream' });

    const encrypted = await encryptBlobChunked(blob, dek, 'item-1', 2048);
    expect(encrypted.chunks.length).toBe(3);
    expect(encrypted.chunks[0].iv).not.toBe(encrypted.chunks[1].iv);

    const decrypted = await decryptBlobChunked(
      encrypted,
      dek,
      'item-1',
      'application/octet-stream'
    );
    const out = new Uint8Array(await readBlobAsArrayBuffer(decrypted));
    expect(out).toEqual(raw);
  });
});
