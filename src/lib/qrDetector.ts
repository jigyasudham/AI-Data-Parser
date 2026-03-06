import * as pdfjsLib from 'pdfjs-dist';
import jsQR from 'jsqr';
import { logger } from "./logger";

// Use CDN-hosted worker for reliable loading across all environments (localhost, Tauri, etc.)
const PDFJS_WORKER_URL = "https://unpkg.com/pdfjs-dist@5.4.394/build/pdf.worker.min.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;

export interface QRCodeDetection {
  imageId: string;
  boundingBoxLTRB: number[];
  pageNumber: number;
  data?: string; // QR code content
}

/**
 * Fast QR code detection - uses single scale first, only tries higher scales if needed
 * @param pdfFile - The PDF file to scan
 * @param maxPages - Maximum pages to scan (default: 5, QR codes are usually on first pages)
 * @returns Array of detected QR code bounding boxes (normalized 0-1 coordinates)
 */
export async function detectQRCodesInPdf(
  pdfFile: File, 
  maxPages: number = 5,
  onProgress?: (page: number, totalPages: number) => void
): Promise<QRCodeDetection[]> {
  const detections: QRCodeDetection[] = [];
  
  try {
    const arrayBuffer = await pdfFile.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ 
      data: arrayBuffer,
      useWorkerFetch: false,
      isEvalSupported: false,
      useSystemFonts: true,
    }).promise;
    
    const pagesToScan = Math.min(pdf.numPages, maxPages);
    logger.info(`QR scan started`, { pagesToScan, totalPages: pdf.numPages });
    
    for (let pageNum = 1; pageNum <= pagesToScan; pageNum++) {
      onProgress?.(pageNum, pagesToScan);
      
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2.0 }); // Single scale - fast
      
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      
      if (!context) continue;
      
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      
      await page.render({
        canvasContext: context,
        viewport: viewport,
        canvas: canvas,
      }).promise;
      
      const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
      const qrCode = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: "attemptBoth",
      });
      
      if (qrCode) {
        logger.info(`QR code found`, { pageNum, data: qrCode.data });
        
        const { topLeftCorner, topRightCorner, bottomLeftCorner, bottomRightCorner } = qrCode.location;
        
        const left = Math.min(topLeftCorner.x, bottomLeftCorner.x);
        const top = Math.min(topLeftCorner.y, topRightCorner.y);
        const right = Math.max(topRightCorner.x, bottomRightCorner.x);
        const bottom = Math.max(bottomLeftCorner.y, bottomRightCorner.y);
        
        // Add padding (5%)
        const qrWidth = right - left;
        const qrHeight = bottom - top;
        const paddingX = qrWidth * 0.05;
        const paddingY = qrHeight * 0.05;
        
        // Normalized coordinates (0-1)
        const boundingBox = [
          Math.max(0, (left - paddingX) / viewport.width),
          Math.max(0, (top - paddingY) / viewport.height),
          Math.min(1, (right + paddingX) / viewport.width),
          Math.min(1, (bottom + paddingY) / viewport.height)
        ];
        
        detections.push({
          imageId: `qr_page${pageNum}`,
          boundingBoxLTRB: boundingBox,
          pageNumber: pageNum,
          data: qrCode.data
        });
      }
      
      // Clean up
      canvas.width = 0;
      canvas.height = 0;
    }
    
    logger.info(`QR scan complete`, { detections: detections.length });
    return detections;
    
  } catch (error) {
    logger.error(`QR code detection failed`, { error: (error as Error).message });
    return [];
  }
}
