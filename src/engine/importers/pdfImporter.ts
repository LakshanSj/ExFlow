/**
 * Client-side PDF Floor-Plan Importer (lazy-loaded so pdfjs-dist stays out of the visitor bundle).
 * Reads page count, renders a selected page onto an offscreen canvas at high resolution
 * (capped to prevent OOM on large architectural sheets), and exports a crisp PNG Blob.
 */

export interface PdfInspectionResult {
  numPages: number;
}

export interface PdfRenderedPage {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  pageNumber: number;
  numPages: number;
}

let workerConfigured = false;

async function getPdfJs() {
  const pdfjsLib = await import('pdfjs-dist');
  if (!workerConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
    workerConfigured = true;
  }
  return pdfjsLib;
}

export async function inspectPdfDocument(file: File): Promise<PdfInspectionResult> {
  const pdfjsLib = await getPdfJs();
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const numPages = pdf.numPages;
  await pdf.cleanup();
  return { numPages };
}

export async function renderPdfPageToPng(
  file: File,
  pageNumber = 1,
  maxDimensionPx = 2400
): Promise<PdfRenderedPage> {
  const pdfjsLib = await getPdfJs();
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const safePage = Math.max(1, Math.min(pageNumber, pdf.numPages));
  const page = await pdf.getPage(safePage);

  const baseViewport = page.getViewport({ scale: 1.0 });
  const maxBase = Math.max(baseViewport.width, baseViewport.height, 1);
  // Target ~2x architectural detail, capped at maxDimensionPx to keep memory bounded
  const scale = Math.min(2.5, maxDimensionPx / maxBase);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    await pdf.cleanup();
    throw new Error('Unable to acquire 2D canvas context for PDF rendering.');
  }

  // Fill white background so transparent PDFs remain crisp on satellite/street layers
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode rendered PDF page as PNG.'))),
      'image/png',
      0.95
    );
  });

  const numPages = pdf.numPages;
  await pdf.cleanup();

  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    width: canvas.width,
    height: canvas.height,
    pageNumber: safePage,
    numPages,
  };
}
