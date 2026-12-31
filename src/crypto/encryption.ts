import {
  assertWebCryptoAvailable,
  base64ToBytes,
  bytesToBase64,
  generateRandomBytes,
  VAULT_CHUNK_SIZE,
} from '@/crypto/crypto-types';
import type {
  EncryptedBinaryChunk,
  EncryptedBinaryPayload,
  EncryptedStringPayload,
} from '@/types/models';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function encryptString(
  plaintext: string,
  dek: CryptoKey,
  context: string
): Promise<EncryptedStringPayload> {
  const subtle = assertWebCryptoAvailable();
  const iv = generateRandomBytes(12);
  const data = encoder.encode(plaintext);
  const additionalData = encoder.encode(context);

  const encrypted = await subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData },
    dek,
    data
  );

  return {
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
  };
}

export async function decryptString(
  payload: EncryptedStringPayload,
  dek: CryptoKey,
  context: string
): Promise<string> {
  const subtle = assertWebCryptoAvailable();
  const iv = base64ToBytes(payload.iv);
  const ciphertext = base64ToBytes(payload.ciphertext);
  const additionalData = encoder.encode(context);

  const decrypted = await subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData },
    dek,
    ciphertext
  );

  return decoder.decode(decrypted);
}

export async function encryptBinaryChunk(
  buffer: ArrayBuffer,
  dek: CryptoKey,
  context: string
): Promise<EncryptedBinaryChunk> {
  const subtle = assertWebCryptoAvailable();
  const iv = generateRandomBytes(12);
  const additionalData = encoder.encode(context);

  const encrypted = await subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData },
    dek,
    buffer
  );

  return {
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(encrypted)),
  };
}

export async function decryptBinaryChunk(
  chunk: EncryptedBinaryChunk,
  dek: CryptoKey,
  context: string
): Promise<ArrayBuffer> {
  const subtle = assertWebCryptoAvailable();
  const iv = base64ToBytes(chunk.iv);
  const additionalData = encoder.encode(context);
  const cipherBytes = base64ToBytes(chunk.data);

  return subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData },
    dek,
    cipherBytes
  );
}

export async function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  if (typeof Blob !== 'undefined' && blob instanceof Blob) {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error('Gagal membaca data biner.'));
        }
      };
      reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca Blob.'));
      reader.readAsArrayBuffer(blob);
    });
  }
  // Fallback for test environments (e.g. fake-indexeddb + jsdom) where Blob prototype is not preserved
  if (blob instanceof ArrayBuffer) {
    return blob;
  }
  if (ArrayBuffer.isView(blob)) {
    const view = blob as ArrayBufferView;
    return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer;
  }
  return new ArrayBuffer(0);
}

export async function encryptBlobChunked(
  blob: Blob,
  dek: CryptoKey,
  itemId: string,
  chunkSize: number = VAULT_CHUNK_SIZE
): Promise<EncryptedBinaryPayload> {
  const totalSize = blob.size;
  const totalChunks = Math.max(1, Math.ceil(totalSize / chunkSize));
  const chunks: EncryptedBinaryChunk[] = [];

  for (let i = 0; i < totalChunks; i++) {
    const start = i * chunkSize;
    const end = Math.min(totalSize, start + chunkSize);
    const slice = blob.slice(start, end);
    const buffer = await readBlobAsArrayBuffer(slice);
    const context = `vault-item-content:v1:${itemId}:${i}:${totalChunks}`;
    const encryptedChunk = await encryptBinaryChunk(buffer, dek, context);
    chunks.push(encryptedChunk);
  }

  return { chunks };
}

export async function decryptBlobChunked(
  payload: EncryptedBinaryPayload,
  dek: CryptoKey,
  itemId: string,
  mimeType: string
): Promise<Blob> {
  const totalChunks = payload.chunks.length;
  if (totalChunks === 0) {
    throw new Error('Data terenkripsi kosong atau rusak.');
  }

  const decryptedBuffers: ArrayBuffer[] = [];
  for (let i = 0; i < totalChunks; i++) {
    const chunk = payload.chunks[i];
    const context = `vault-item-content:v1:${itemId}:${i}:${totalChunks}`;
    const decrypted = await decryptBinaryChunk(chunk, dek, context);
    decryptedBuffers.push(decrypted);
  }

  return new Blob(decryptedBuffers, { type: mimeType || 'application/octet-stream' });
}
