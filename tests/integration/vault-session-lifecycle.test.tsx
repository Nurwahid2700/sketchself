import '@testing-library/jest-dom/vitest';
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/feedback/Toast';
import { vaultSession } from '@/crypto/vault-session';
import { createVaultConfigFromPassword } from '@/crypto/key-derivation';
import { db } from '@/db/database';
import {
  createEncryptedVaultFolder,
  decryptVaultItemBlob,
  uploadEncryptedVaultFile,
} from '@/features/private-vault/vaultService';
import { PrivateVaultPage } from '@/features/private-vault/PrivateVaultPage';

const TEST_PASSWORD = 'isolated-vault-test-password';
const createObjectUrlDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
const revokeObjectUrlDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new TextDecoder().decode(reader.result));
      } else {
        reject(new Error('Unexpected FileReader result.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read test blob.'));
    reader.readAsArrayBuffer(blob);
  });
}

function renderVault() {
  function TestRoutes() {
    const navigate = useNavigate();
    return (
      <Routes>
        <Route path="/vault" element={<PrivateVaultPage />} />
        <Route
          path="/"
          element={
            <>
              <h1>Rak Buku Test</h1>
              <button type="button" onClick={() => navigate('/vault')}>
                Buka Vault Test
              </button>
            </>
          }
        />
      </Routes>
    );
  }

  return render(
    <StrictMode>
      <ToastProvider>
        <MemoryRouter initialEntries={['/vault']}>
          <TestRoutes />
        </MemoryRouter>
      </ToastProvider>
    </StrictMode>
  );
}

describe('Private Vault session lifecycle', () => {
  beforeEach(async () => {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:test-vault-item'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
    await db.transaction(
      'rw',
      [db.vaultConfig, db.vaultFolders, db.vaultItems],
      async () => {
        await db.vaultConfig.clear();
        await db.vaultFolders.clear();
        await db.vaultItems.clear();
      }
    );
    vaultSession.lock();
  });

  afterEach(async () => {
    cleanup();
    vaultSession.lock();
    if (createObjectUrlDescriptor) {
      Object.defineProperty(URL, 'createObjectURL', createObjectUrlDescriptor);
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL');
    }
    if (revokeObjectUrlDescriptor) {
      Object.defineProperty(URL, 'revokeObjectURL', revokeObjectUrlDescriptor);
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
    await db.transaction(
      'rw',
      [db.vaultConfig, db.vaultFolders, db.vaultItems],
      async () => {
        await db.vaultConfig.clear();
        await db.vaultFolders.clear();
        await db.vaultItems.clear();
      }
    );
  });

  it('keeps the verified session and existing encrypted records accessible through StrictMode mount, navigation, and viewer actions', async () => {
    const config = await createVaultConfigFromPassword(TEST_PASSWORD, 1000);
    await db.vaultConfig.put(config);

    expect(await vaultSession.verifyAndUnlock('wrong-password')).toBe(false);
    expect(vaultSession.isUnlocked()).toBe(false);
    expect(await vaultSession.verifyAndUnlock(TEST_PASSWORD)).toBe(true);

    const dek = vaultSession.getDek();
    expect(dek).not.toBeNull();
    if (!dek) throw new Error('Vault DEK was not available after unlock.');

    const parent = await createEncryptedVaultFolder('Folder lama', null, dek);
    const child = await createEncryptedVaultFolder('Subfolder lama', parent.id, dek);
    const item = await uploadEncryptedVaultFile(
      new Blob(['legacy-private-payload'], { type: 'text/plain' }),
      'catatan-lama.txt',
      child.id,
      dek
    );

    const before = {
      config: JSON.stringify(await db.vaultConfig.get('default')),
      folders: JSON.stringify(await db.vaultFolders.toArray()),
      items: JSON.stringify(await db.vaultItems.toArray()),
    };

    const { container } = renderVault();

    expect(await screen.findByRole('heading', { name: 'Galeri Privat' })).toBeVisible();
    expect(await screen.findByRole('button', { name: /^Folder lama$/ })).toBeVisible();
    expect(vaultSession.isUnlocked()).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /^Folder lama$/ }));
    expect(await screen.findByRole('button', { name: /^Subfolder lama$/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Subfolder lama$/ }));
    expect(await screen.findByText('catatan-lama.txt')).toBeVisible();

    const itemTile = screen.getByText('plain').closest('button');
    expect(itemTile).not.toBeNull();
    await act(async () => {
      fireEvent.click(itemTile!);
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    expect(await screen.findByRole('dialog', { name: 'Penampil item privat' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup penampil' }));
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 200));
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Penampil item privat' })).not.toBeInTheDocument();
    });
    expect(vaultSession.isUnlocked()).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Naik ke folder induk' }));
    expect(await screen.findByRole('heading', { name: 'Folder lama' })).toBeVisible();
    expect(vaultSession.isUnlocked()).toBe(true);

    act(() => {
      fireEvent(window, new Event('popstate'));
    });
    expect(await screen.findByRole('heading', { name: 'Keluar dari Ruang Privasi?' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Tetap di Ruang Privasi' }));
    expect(screen.queryByRole('heading', { name: 'Keluar dari Ruang Privasi?' })).not.toBeInTheDocument();
    expect(vaultSession.isUnlocked()).toBe(true);

    const { blob } = await decryptVaultItemBlob(item.id, dek);
    expect(await readBlobText(blob)).toBe('legacy-private-payload');

    fireEvent.click(screen.getByRole('button', { name: 'Kunci dan keluar' }));
    expect(await screen.findByRole('heading', { name: 'Keluar dari Ruang Privasi?' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Keluar dari Ruang Privasi$/ }));
    expect(await screen.findByRole('heading', { name: 'Rak Buku Test' })).toBeVisible();
    await waitFor(() => expect(vaultSession.isUnlocked()).toBe(false));

    expect(await vaultSession.verifyAndUnlock(TEST_PASSWORD)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Buka Vault Test' }));
    expect(await screen.findByRole('heading', { name: 'Galeri Privat' })).toBeVisible();
    expect(await screen.findByRole('button', { name: /^Folder lama$/ })).toBeVisible();
    expect(vaultSession.isUnlocked()).toBe(true);

    expect({
      config: JSON.stringify(await db.vaultConfig.get('default')),
      folders: JSON.stringify(await db.vaultFolders.toArray()),
      items: JSON.stringify(await db.vaultItems.toArray()),
    }).toEqual(before);
    expect(container).toBeInTheDocument();
  });
});
