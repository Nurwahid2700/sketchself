import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

interface CachedCanvasEntry {
  pageNumber: number;
  canvas: HTMLCanvasElement;
  lastUsed: number;
}

export class PdfLazyRenderer {
  private pdf: PDFDocumentProxy;
  private cache = new Map<number, CachedCanvasEntry>();
  private activeTasks = new Map<number, RenderTask>();
  private maxCachedPages: number;
  private destroyed = false;

  constructor(pdf: PDFDocumentProxy, maxCachedPages = 7) {
    this.pdf = pdf;
    this.maxCachedPages = maxCachedPages;
  }

  async renderIntoCanvas(
    pageNumber: number,
    targetCanvas: HTMLCanvasElement,
    targetWidth: number,
    targetHeight: number
  ): Promise<void> {
    if (this.destroyed || pageNumber < 1 || pageNumber > this.pdf.numPages) {
      return;
    }

    const existingTask = this.activeTasks.get(pageNumber);
    if (existingTask) {
      existingTask.cancel();
      this.activeTasks.delete(pageNumber);
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.floor(targetWidth * dpr));
    const pixelHeight = Math.max(1, Math.floor(targetHeight * dpr));

    const page = await this.pdf.getPage(pageNumber);
    if (this.destroyed) {
      page.cleanup();
      return;
    }

    const baseViewport = page.getViewport({ scale: 1 });
    const scaleX = pixelWidth / Math.max(1, baseViewport.width);
    const scaleY = pixelHeight / Math.max(1, baseViewport.height);
    const scale = Math.min(scaleX, scaleY);
    const viewport = page.getViewport({ scale });

    targetCanvas.width = Math.max(1, Math.floor(viewport.width));
    targetCanvas.height = Math.max(1, Math.floor(viewport.height));
    targetCanvas.style.width = `${targetWidth}px`;
    targetCanvas.style.height = `${targetHeight}px`;

    const ctx = targetCanvas.getContext('2d');
    if (!ctx) {
      page.cleanup();
      return;
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);

    const renderTask = page.render({ canvasContext: ctx, viewport });
    this.activeTasks.set(pageNumber, renderTask);

    try {
      await renderTask.promise;
      this.cache.set(pageNumber, {
        pageNumber,
        canvas: targetCanvas,
        lastUsed: Date.now(),
      });
      this.evictFarPages(pageNumber);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name !== 'RenderingCancelledException') {
        throw err;
      }
    } finally {
      this.activeTasks.delete(pageNumber);
      page.cleanup();
    }
  }

  private evictFarPages(centerPage: number): void {
    if (this.cache.size <= this.maxCachedPages) return;
    const entries = Array.from(this.cache.values()).sort((a, b) => {
      const distA = Math.abs(a.pageNumber - centerPage);
      const distB = Math.abs(b.pageNumber - centerPage);
      if (distA !== distB) return distB - distA;
      return a.lastUsed - b.lastUsed;
    });

    while (this.cache.size > this.maxCachedPages && entries.length > 0) {
      const victim = entries.shift();
      if (!victim) break;
      victim.canvas.width = 0;
      victim.canvas.height = 0;
      this.cache.delete(victim.pageNumber);
    }
  }

  destroy(): void {
    this.destroyed = true;
    for (const task of this.activeTasks.values()) {
      task.cancel();
    }
    this.activeTasks.clear();
    for (const entry of this.cache.values()) {
      entry.canvas.width = 0;
      entry.canvas.height = 0;
    }
    this.cache.clear();
  }
}
