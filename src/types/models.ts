export type ThemeMode = 'light' | 'dark' | 'system';

export interface Book {
  id: string;
  title: string;
  originalFileName: string;
  fileBlob: Blob;
  coverBlob: Blob | null;
  pageCount: number;
  lastReadPage: number;
  isDummy: boolean;
  fileSize: number;
  createdAt: number;
  updatedAt: number;
}

export type InsertType = 'image' | 'drawing';
export type InsertEdge = 'left' | 'right' | 'top' | 'bottom';

export interface InsertPosition {
  x: number; // 0..1 ratio relative to page width
  y: number; // 0..1 ratio relative to page height
  edge: InsertEdge;
}

export interface InsertSize {
  width: number; // 0.08..0.95 ratio relative to page width
  height: number; // 0.08..0.95 ratio relative to page height
}

export interface InsertItem {
  id: string;
  bookId: string;
  pageNumber: number;
  type: InsertType;
  contentBlob: Blob;
  thumbnailBlob: Blob | null;
  position: InsertPosition;
  size: InsertSize;
  rotation: number;
  zIndex: number;
  createdAt: number;
  updatedAt: number;
}

export interface ReadingProgress {
  bookId: string;
  currentPage: number;
  zoom: number;
  updatedAt: number;
}

export interface AppSettings {
  id: 'default';
  theme: ThemeMode;
  onboardingCompleted: boolean;
  storagePersistenceRequested: boolean;
  lastBackupAt?: number;
  recentColors: string[];
  updatedAt: number;
}

export interface DrawingPalette {
  id: string;
  name: string;
  colors: string[];
  createdAt: number;
  updatedAt: number;
}

export interface SearchIndexEntry {
  id: string; // `${bookId}:${pageNumber}`
  bookId: string;
  pageNumber: number;
  extractedText: string;
}

export interface EncryptedStringPayload {
  ciphertext: string; // base64
  iv: string; // base64
}

export interface EncryptedBinaryChunk {
  iv: string; // base64
  data: string; // base64
}

export interface EncryptedBinaryPayload {
  iv?: string; // base64 for single-chunk or metadata
  chunks: EncryptedBinaryChunk[];
}

export interface VaultConfig {
  id: 'default';
  cryptoVersion: number;
  kdf: {
    algorithm: 'PBKDF2';
    hash: 'SHA-256';
    iterations: number;
    salt: string; // base64
  };
  wrappedDek: EncryptedStringPayload;
  createdAt: number;
  updatedAt: number;
}

export interface VaultFolder {
  id: string;
  parentId: string | null;
  cryptoVersion: number;
  encryptedName: EncryptedStringPayload;
  createdAt: number;
  updatedAt: number;
}

export interface VaultItem {
  id: string;
  folderId: string | null;
  cryptoVersion: number;
  encryptedMetadata: EncryptedStringPayload;
  encryptedContent: EncryptedBinaryPayload;
  encryptedThumbnail: EncryptedBinaryChunk | null;
  createdAt: number;
  updatedAt: number;
}

export interface DecryptedVaultItemMetadata {
  name: string;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  createdAt: number;
}

export interface DecryptedVaultFolder {
  id: string;
  parentId: string | null;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface DecryptedVaultItem {
  id: string;
  folderId: string | null;
  metadata: DecryptedVaultItemMetadata;
  thumbnailUrl: string | null;
  createdAt: number;
  updatedAt: number;
}
