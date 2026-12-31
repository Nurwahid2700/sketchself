import { PageFlip } from 'page-flip';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfLazyRenderer } from '@/pdf/pdf-renderer';

export interface PageFlipAdapterOptions {
  container: HTMLElement;
  pdf: PDFDocumentProxy;
  initialPage: number;
  pageWidth: number;
  pageHeight: number;
  isPortrait: boolean;
  onPageChange: (pageNumber: number) => void;
  onInitError?: (error: Error) => void;
}

export class PageFlipAdapter {
  private pageFlip: PageFlip | null = null;
  private renderer: PdfLazyRenderer;
  private pageCanvases = new Map<number, HTMLCanvasElement>();
  private renderedPages = new Set<number>();
  private options: PageFlipAdapterOptions;
  private interactionLocked = false;
  private destroyed = false;

  constructor(options: PageFlipAdapterOptions) {
    this.options = options;
    this.renderer = new PdfLazyRenderer(options.pdf, 7);
    this.init();
  }

  private init(): void {
    const { container, pdf, initialPage, pageWidth, pageHeight, isPortrait, onPageChange, onInitError } =
      this.options;

    container.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'ss-flipbook';

    for (let i = 1; i <= pdf.numPages; i++) {
      const pageEl = document.createElement('div');
      pageEl.className = 'ss-page bg-white flex items-center justify-center overflow-hidden';
      pageEl.dataset.page = String(i);

      const canvas = document.createElement('canvas');
      canvas.className = 'block max-w-full max-h-full';
      canvas.setAttribute('aria-label', `Halaman ${i}`);
      pageEl.appendChild(canvas);
      wrapper.appendChild(pageEl);
      this.pageCanvases.set(i, canvas);
    }

    container.appendChild(wrapper);

    try {
      const flip = new PageFlip(wrapper, {
        width: Math.max(200, Math.floor(pageWidth)),
        height: Math.max(280, Math.floor(pageHeight)),
        size: 'fixed',
        minWidth: 200,
        maxWidth: 1400,
        minHeight: 280,
        maxHeight: 1800,
        maxShadowOpacity: 0.25,
        showCover: false,
        mobileScrollSupport: false,
        usePortrait: isPortrait,
        startPage: Math.max(0, initialPage - 1),
        flippingTime: 450,
        useMouseEvents: true,
        swipeDistance: 30,
        clickEventForward: true,
        disableFlipByClick: true,
      });

      const pageElements = wrapper.querySelectorAll<HTMLElement>('.ss-page');
      flip.loadFromHTML(pageElements);

      flip.on('flip', (e: { data: number | string }) => {
        if (this.destroyed) return;
        const pageNum = Number(e.data) + 1;
        onPageChange(pageNum);
        void this.renderWindowAround(pageNum);
      });

      this.pageFlip = flip;
      void this.renderWindowAround(initialPage);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Gagal menginisialisasi pembaca halaman.');
      onInitError?.(error);
    }
  }

  private async renderWindowAround(centerPage: number): Promise<void> {
    if (this.destroyed) return;
    const total = this.options.pdf.numPages;
    const targets = [
      centerPage,
      centerPage + 1,
      centerPage - 1,
      centerPage + 2,
      centerPage - 2,
    ].filter((p) => p >= 1 && p <= total);

    for (const p of targets) {
      if (this.destroyed) return;
      const canvas = this.pageCanvases.get(p);
      if (!canvas) continue;
      // A bounded cache may have cleared an evicted canvas. Re-render it
      // even if the page was previously marked as rendered.
      if (this.renderedPages.has(p) && canvas.width > 0 && canvas.height > 0) continue;
      if (canvas.width === 0 || canvas.height === 0) {
        this.renderedPages.delete(p);
      }
      this.renderedPages.add(p);
      try {
        await this.renderer.renderIntoCanvas(
          p,
          canvas,
          this.options.pageWidth,
          this.options.pageHeight
        );
      } catch {
        this.renderedPages.delete(p);
      }
    }
  }

  setInteractionLocked(locked: boolean): void {
    this.interactionLocked = locked;
    const wrapper = this.options.container.querySelector<HTMLElement>('.ss-flipbook');
    if (wrapper) {
      wrapper.style.pointerEvents = locked ? 'none' : 'auto';
    }
  }

  isInteractionLocked(): boolean {
    return this.interactionLocked;
  }

  flipNext(): void {
    if (this.interactionLocked || !this.pageFlip) return;
    this.pageFlip.flipNext();
  }

  flipPrev(): void {
    if (this.interactionLocked || !this.pageFlip) return;
    this.pageFlip.flipPrev();
  }

  flipToPage(pageNumber: number): void {
    if (!this.pageFlip) return;
    const clamped = Math.max(1, Math.min(this.options.pdf.numPages, pageNumber));
    this.pageFlip.turnToPage(clamped - 1);
    void this.renderWindowAround(clamped);
  }

  destroy(): void {
    this.destroyed = true;
    this.renderer.destroy();
    if (this.pageFlip) {
      try {
        this.pageFlip.destroy();
      } catch {
        // Ignore cleanup errors on already-detached DOM
      }
      this.pageFlip = null;
    }
    this.pageCanvases.clear();
    this.renderedPages.clear();
    this.options.container.innerHTML = '';
  }
}
