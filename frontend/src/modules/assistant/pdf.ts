// La version « legacy » fonctionne aussi sur les téléphones de quelques années
import { PDFWorker, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';

/** Dessine les premières pages d'un PDF. Le fichier ne quitte pas l'appareil pour cela. */
export async function drawPdf(file: File, most: number, maxSide: number) {
  const port = new PdfWorker();
  const worker = PDFWorker.create({ port });
  const task = getDocument({
    data: await file.arrayBuffer(),
    worker,
    // Factures scannées et caractères chinois : servis par l'application (voir vite.config.ts)
    wasmUrl: '/pdf/wasm/',
    cMapUrl: '/pdf/cmaps/',
    standardFontDataUrl: '/pdf/standard_fonts/',
    iccUrl: '/pdf/iccs/',
  });
  try {
    const pdf = await task.promise;
    const canvases: HTMLCanvasElement[] = [];
    for (let number = 1; number <= Math.min(pdf.numPages, most); number++) {
      const page = await pdf.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: maxSide / Math.max(width, height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      await page.render({ canvas, viewport }).promise;
      canvases.push(canvas);
    }
    return { canvases, skipped: pdf.numPages - canvases.length };
  } finally {
    await task.destroy();
    worker.destroy();
    port.terminate();
  }
}
