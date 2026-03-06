import * as pdfjsLib from "pdfjs-dist";
import { logger } from "./logger";

// Use CDN-hosted worker for reliable loading across all environments (localhost, Tauri, etc.)
const PDFJS_WORKER_URL = "https://unpkg.com/pdfjs-dist@5.4.394/build/pdf.worker.min.mjs";

/**
 * Extracts all pages from a PDF as base64-encoded PNG images
 * Used for vision mode to process scanned/image-based PDFs
 */
export async function extractPdfAsImages(file: File): Promise<string[]> {
  // Set worker source from CDN
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = async (e) => {
      try {
        const typedArray = new Uint8Array(e.target?.result as ArrayBuffer);
        const loadingTask = pdfjsLib.getDocument({
          data: typedArray,
          useWorkerFetch: false,
          isEvalSupported: false,
          useSystemFonts: true,
          verbosity: 0,
        });
        
        const pdf = await loadingTask.promise;
        const images: string[] = [];
        
        // Process all pages (no limit)
        const maxPages = pdf.numPages;
        
        for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
          const page = await pdf.getPage(pageNum);
          
          // Use 2x scale for good quality without being too large
          const viewport = page.getViewport({ scale: 2.0 });
          
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const context = canvas.getContext('2d')!;
          
          await page.render({
            canvasContext: context,
            viewport: viewport,
            canvas: canvas,
          }).promise;
          
          // Convert to base64 (remove the data:image/png;base64, prefix)
          const dataUrl = canvas.toDataURL('image/png');
          const base64 = dataUrl.split(',')[1];
          images.push(base64);
        }
        
        resolve(images);
      } catch (error) {
        logger.error(`PDF to images conversion failed`, { error: (error as Error).message });
        reject(new Error(`Failed to convert PDF to images: ${(error as Error).message}`));
      }
    };
    
    reader.onerror = () => reject(new Error("Failed to read PDF file"));
    reader.readAsArrayBuffer(file);
  });
}
