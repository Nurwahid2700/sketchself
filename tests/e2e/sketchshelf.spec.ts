import { expect, test } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';

async function createSamplePdfBuffer(text = 'Latihan Garis Perspektif'): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) {
    const page = doc.addPage([400, 560]);
    page.drawText(`Halaman ${i}: ${text}`, { x: 40, y: 480, size: 16, font });
  }
  const bytes = await doc.save();
  return Buffer.from(bytes);
}

test.describe('SketchShelf End-to-End Flows', () => {
  test('Alur A–F: Onboarding, Library, Reader, Inserts, Private Vault, Backup/Restore & Offline', async ({
    page,
    context,
  }) => {
    test.setTimeout(90_000);
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    // Accelerate idle lock timer for deterministic E2E test
    await page.addInitScript(() => {
      (window as Window & { __SKETCHSHELF_VAULT_IDLE_MS__?: number }).__SKETCHSHELF_VAULT_IDLE_MS__ = 1500;
    });

    // --- ALUR A: Pengguna baru (Welcome Screen + Onboarding) ---
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Selamat Datang di SketchShelf' })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Mulai Sekarang' }).click();
    await expect(
      page.getByRole('heading', { name: 'Amankan Ruang Kerja Lokal' })
    ).toBeVisible();

    const secretPass = 'uji-sketsa-2026';
    await page.getByLabel('Password (minimal 6 karakter)').fill(secretPass);
    await page.getByLabel('Konfirmasi Password', { exact: true }).fill('tidak-cocok');
    await page.getByRole('button', { name: 'Mulai Gunakan SketchShelf' }).click();
    await expect(page.getByRole('alert')).toContainText('Konfirmasi password tidak cocok');

    await page.getByLabel('Konfirmasi Password', { exact: true }).fill(secretPass);
    await page.getByRole('button', { name: 'Mulai Gunakan SketchShelf' }).click();

    await expect(page.getByRole('heading', { name: 'Rak Buku' })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Buka buku Panduan Sketsa Dasar' })
    ).toBeVisible();

    // Ensure no horizontal overflow
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasOverflow).toBe(false);

    // Reload should NOT show onboarding again
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Rak Buku' })).toBeVisible();

    // --- ALUR B: Upload PDF, Reader, Search, Jump, Zoom, Rename, Delete ---
    const samplePdf = await createSamplePdfBuffer('Sketsa Kubus Tiga Dimensi');
    const fileInput = page.locator('input[type="file"][accept=".pdf,application/pdf"]');
    await fileInput.setInputFiles({
      name: 'modul-kubus.pdf',
      mimeType: 'application/pdf',
      buffer: samplePdf,
    });
    await expect(
      page.getByRole('button', { name: 'Buka buku modul-kubus' })
    ).toBeVisible({ timeout: 15000 });

    // Open uploaded book
    await page.getByRole('button', { name: 'Buka buku modul-kubus' }).click();
    await expect(page.getByText(/Hal\. 1 \/ 3/)).toBeVisible({ timeout: 10000 });

    // Search & Jump
    await page.getByRole('button', { name: 'Cari atau lompat halaman' }).click();
    await page.getByLabel(/Nomor halaman/).fill('2');
    await page.getByRole('button', { name: 'Cari', exact: true }).click();
    await expect(page.getByText(/Hal\. 2 \/ 3/)).toBeVisible();

    // Zoom
    await page.getByRole('button', { name: 'Perbesar tampilan' }).click();
    await page.getByRole('button', { name: 'Kembali ke Rak Buku' }).click();
    await expect(page.getByText(/Hal\. 2 dari 3/)).toBeVisible();

    // --- ALUR C: Selipan & Kanvas ---
    await page.getByRole('button', { name: 'Buka buku modul-kubus' }).click();
    await expect(page.getByText(/Hal\. 2 \/ 3/)).toBeVisible();
    await page.getByRole('button', { name: 'Gambar selipan di kanvas' }).click();
    await expect(page.getByRole('dialog', { name: 'Kanvas Catatan Visual' })).toBeVisible();
    const canvas = page.locator('canvas').last();
    const box = await canvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + 40, box.y + 40);
      await page.mouse.down();
      await page.mouse.move(box.x + 120, box.y + 100);
      await page.mouse.up();
    }
    await page.getByRole('button', { name: 'Simpan Selipan' }).click();
    await expect(page.getByRole('button', { name: 'Buka selipan 1' })).toBeVisible();

    // Back to Library, rename & delete user book
    await page.getByRole('button', { name: 'Kembali ke Rak Buku' }).click();
    await page.getByRole('button', { name: 'Ganti nama modul-kubus' }).click();
    await page.getByLabel('Judul Baru').fill('Modul Kubus Lanjut');
    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('button', { name: 'Modul Kubus Lanjut', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Hapus Modul Kubus Lanjut' }).click();
    await expect(page.getByText(/1 selipan visual yang juga akan ikut terhapus/)).toBeVisible();
    await page.getByRole('button', { name: 'Hapus Permanen' }).click();
    await expect(page.getByText('Modul Kubus Lanjut')).toHaveCount(0);

    // --- ALUR D: Ruang Privat Tersembunyi ---
    await page.getByRole('button', { name: 'Buka buku Panduan Sketsa Dasar' }).click();
    await expect(page.getByText(/Hal\. 1 \/ 12/)).toBeVisible({ timeout: 10000 });

    // Non-password search does NOT open vault
    await page.getByRole('button', { name: 'Cari atau lompat halaman' }).click();
    await page.getByLabel(/Nomor halaman/).fill('katayangtidakada');
    await page.getByRole('button', { name: 'Cari', exact: true }).click();
    await expect(page.getByText('Tidak ditemukan')).toBeVisible();

    // Exact password triggers neutral dialog
    await page.getByLabel(/Nomor halaman/).fill(secretPass);
    await page.getByRole('button', { name: 'Cari', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Buka ruang privasi?' })).toBeVisible();
    await page.getByRole('button', { name: 'Tidak' }).click();
    await expect(page.getByRole('heading', { name: 'Buka ruang privasi?' })).toHaveCount(0);

    // Open vault with Ya
    await page.getByRole('button', { name: 'Cari atau lompat halaman' }).click();
    await page.getByLabel(/Nomor halaman/).fill(secretPass);
    await page.getByRole('button', { name: 'Cari', exact: true }).click();
    await page.getByRole('button', { name: 'Ya', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Galeri Privat' })).toBeVisible();

    // Create folder, enter folder, upload private file, & test exit confirmation
    await page.getByRole('button', { name: 'Folder Baru' }).click();
    await page.getByLabel('Nama Folder').fill('Referensi Rahasia');
    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByText('Referensi Rahasia')).toBeVisible();

    // Enter folder and upload multiple files with Upload Manager
    await page.getByRole('button', { name: 'Referensi Rahasia', exact: true }).click();
    const vaultInput = page.locator('input[type="file"][aria-label="Unggah file ke ruang privat"]');
    await vaultInput.setInputFiles([
      { name: 'ref-1.txt', mimeType: 'text/plain', buffer: Buffer.from('sketsa-1') },
      { name: 'ref-2.txt', mimeType: 'text/plain', buffer: Buffer.from('sketsa-2') },
    ]);
    await expect(page.getByText('ref-1.txt')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('ref-2.txt')).toBeVisible({ timeout: 10000 });

    // Back to root of vault & test 3-option folder deletion (move contents to parent)
    await page.getByRole('button', { name: 'Naik ke folder induk' }).click();
    await page.getByRole('button', { name: 'Hapus folder Referensi Rahasia' }).click();
    await expect(page.getByRole('heading', { name: 'Hapus Folder?' })).toBeVisible();
    await page.getByRole('button', { name: /Pindahkan seluruh isi ke folder sebelumnya/ }).click();
    await expect(page.getByText('ref-1.txt')).toBeVisible();

    // Test exit confirmation dialog (cancel stays in Vault)
    await page.getByRole('button', { name: 'Kunci dan keluar' }).click();
    await expect(page.getByRole('heading', { name: 'Keluar dari Ruang Privasi?' })).toBeVisible();
    await page.getByRole('button', { name: 'Tetap di Ruang Privasi' }).click();
    await expect(page.getByRole('heading', { name: 'Galeri Privat' })).toBeVisible();

    // Test auto-lock after 1.5s accelerated idle timer
    await page.waitForTimeout(2000);
    await expect(page.getByRole('heading', { name: 'Sesi Terkunci' })).toBeVisible();
    await expect(page.getByText('ref-1.txt')).toHaveCount(0);
    await page.getByRole('button', { name: 'Kembali ke Rak Buku' }).click();

    // --- ALUR E: Backup Export & Storage Info ---
    await page.getByRole('link', { name: 'Pengaturan' }).click();
    await expect(page.getByRole('heading', { name: 'Pengaturan' })).toBeVisible();
    await expect(page.getByText('Rincian Data SketchShelf')).toBeVisible();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Ekspor Cadangan/ }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^sketchshelf-backup-\d{4}-\d{2}-\d{2}\.zip$/);

    // --- ALUR F: Offline Mode ---
    await context.setOffline(true);
    await page.getByRole('link', { name: 'Rak Buku' }).click();
    await expect(
      page.getByRole('button', { name: 'Buka buku Panduan Sketsa Dasar' })
    ).toBeVisible();
    await context.setOffline(false);

    expect(consoleErrors).toEqual([]);
  });
});
