import * as pdfjsLib from "pdfjs-dist";
import { logger } from "./logger";

// Use CDN-hosted worker for reliable loading across all environments (localhost, Tauri, etc.)
const PDFJS_WORKER_URL = "https://unpkg.com/pdfjs-dist@5.4.394/build/pdf.worker.min.mjs";

export interface BoundingBoxData {
  imageId?: string;
  boundingBoxLTRB?: string | number[];
  pageNumber?: string | number;
  category?: string;
  subcategory?: string;
}

interface ExtractedImage {
  imageId: string;
  imageDataUrl: string;
  pageNumber: number;
  filename: string; // Local filename for zip download
}

export type { ExtractedImage };

/**
 * Detects bounding box data in extraction results.
 * Supports two formats:
 *   1. Legacy: { boundingBoxLTRB: [L,T,R,B], pageNumber }
 *   2. XYWH:  { bounding_box: {x, y, width, height}, page_number }
 */
export function detectBoundingBoxes(data: Record<string, any>): BoundingBoxData[] {
  const boundingBoxes: BoundingBoxData[] = [];

  const checkObject = (obj: any) => {
    if (obj && typeof obj === 'object') {
      // Format 1: Legacy boundingBoxLTRB + pageNumber
      if (obj.boundingBoxLTRB && obj.pageNumber) {
        boundingBoxes.push({
          imageId: obj.imageId || obj.image_id || `img_${Date.now()}`,
          boundingBoxLTRB: obj.boundingBoxLTRB,
          pageNumber: obj.pageNumber,
          category: obj.content_category || obj.image_type || obj.category || undefined,
        });
      }
      // Format 2: bounding_box {x, y, width, height} + page_number
      else if (obj.bounding_box && typeof obj.bounding_box === 'object') {
        const bb = obj.bounding_box;
        if (bb.x !== undefined && bb.y !== undefined && bb.width !== undefined && bb.height !== undefined) {
          const pageNum = obj.page_number ?? obj.pageNumber ?? 1;
          // Convert {x, y, width, height} to LTRB format [left, top, right, bottom]
          const left = bb.x;
          const top = bb.y;
          const right = bb.x + bb.width;
          const bottom = bb.y + bb.height;
          boundingBoxes.push({
            imageId: obj.image_id || obj.imageId || `img_${Date.now()}`,
            boundingBoxLTRB: [left, top, right, bottom],
            pageNumber: pageNum,
            category: obj.content_category || obj.image_type || obj.category || undefined,
            subcategory: obj.content_subcategory || obj.subcategory || undefined,
          });
        }
      }

      // Recursively check nested objects and arrays
      Object.values(obj).forEach((value) => {
        if (typeof value === 'object') {
          checkObject(value);
        }
      });
    }
  };

  checkObject(data);
  return boundingBoxes;
}

/**
 * Extracts images from PDF based on bounding box coordinates
 */
export async function extractImagesFromPdf(
  pdfFile: File,
  boundingBoxes: BoundingBoxData[],
  filenamePrefix: string = "document",
  imageFormat: 'png' | 'jpg' = 'jpg',
  imageQuality: number = 0.92
): Promise<ExtractedImage[]> {
  if (boundingBoxes.length === 0) return [];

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
        });
        
        const pdf = await loadingTask.promise;
        const extractedImages: ExtractedImage[] = [];
        const usedFilenames = new Map<string, number>();
        
        for (const bbox of boundingBoxes) {
          try {
            const pageNum = typeof bbox.pageNumber === 'string' 
              ? parseInt(bbox.pageNumber, 10) 
              : bbox.pageNumber || 1;
            
            if (pageNum < 1 || pageNum > pdf.numPages) {
              logger.warn(`Bounding box page out of range`, { pageNum, totalPages: pdf.numPages });
              continue;
            }
            
            const page = await pdf.getPage(pageNum);
            const viewport = page.getViewport({ scale: 2.0 }); // Higher scale for better quality
            
            // Parse bounding box coordinates
            let coords: number[];
            if (typeof bbox.boundingBoxLTRB === 'string') {
              // Parse string format: "[0.1, 0.2, 0.3, 0.4]" or "[100, 200, 300, 400]"
              const cleanStr = bbox.boundingBoxLTRB.replace(/[\[\]]/g, '');
              coords = cleanStr.split(',').map(s => parseFloat(s.trim()));
            } else if (Array.isArray(bbox.boundingBoxLTRB)) {
              coords = bbox.boundingBoxLTRB;
            } else {
              logger.warn(`Invalid bounding box format`, { bbox });
              continue;
            }
            
            if (coords.length !== 4) {
              logger.warn(`Bounding box must have 4 coordinates`, { coords });
              continue;
            }
            
            let [left, top, right, bottom] = coords;
            
            // Detect if coordinates are normalized (0-1) or pixel-based
            // If all values are between 0 and 1, assume normalized
            // Otherwise, assume pixel coordinates and normalize them
            const allNormalized = coords.every(c => c >= 0 && c <= 1);
            
            if (!allNormalized) {
              // Coordinates are in pixels - normalize them using viewport dimensions
              // Note: LLM might return pixel coords based on different scales, so we normalize to viewport
              const maxCoord = Math.max(...coords);
              if (maxCoord > 1) {
                logger.debug(`Converting pixel coords to normalized`, { coords });
                // Assume coords are based on a reference page size - normalize against viewport
                left = left / viewport.width;
                top = top / viewport.height;
                right = right / viewport.width;
                bottom = bottom / viewport.height;
                
                // Clamp to valid range
                left = Math.max(0, Math.min(1, left));
                top = Math.max(0, Math.min(1, top));
                right = Math.max(0, Math.min(1, right));
                bottom = Math.max(0, Math.min(1, bottom));
              }
            }
            
            // Convert normalized coordinates to pixel coordinates
            const x = left * viewport.width;
            const y = top * viewport.height;
            const width = (right - left) * viewport.width;
            const height = (bottom - top) * viewport.height;
            
            logger.debug(`Extracting image crop`, { pageNum, normalizedCoords: [left, top, right, bottom], pixelRect: { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) } });
            
            // Render full page to canvas
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const context = canvas.getContext('2d');
            
            if (!context) {
              logger.warn(`Failed to get 2d canvas context for page render`);
              continue;
            }
            
            await page.render({
              canvasContext: context,
              viewport: viewport,
              canvas: canvas,
            }).promise;
            
            // Validate extracted region dimensions
            const validWidth = Math.max(1, Math.round(width));
            const validHeight = Math.max(1, Math.round(height));
            const validX = Math.max(0, Math.round(x));
            const validY = Math.max(0, Math.round(y));
            
            // Skip if region is too small or invalid
            if (validWidth < 10 || validHeight < 10) {
              logger.warn(`Bounding box region too small — skipping`, { validWidth, validHeight });
              continue;
            }
            
            // Extract the region
            const croppedCanvas = document.createElement('canvas');
            croppedCanvas.width = validWidth;
            croppedCanvas.height = validHeight;
            const croppedContext = croppedCanvas.getContext('2d');
            
            if (!croppedContext) {
              logger.warn(`Failed to get 2d canvas context for crop`);
              continue;
            }
            
            // Fill with white background for JPG (JPG doesn't support transparency)
            if (imageFormat === 'jpg') {
              croppedContext.fillStyle = '#FFFFFF';
              croppedContext.fillRect(0, 0, validWidth, validHeight);
            }
            
            croppedContext.drawImage(
              canvas,
              validX, validY, validWidth, validHeight,  // Source rectangle
              0, 0, validWidth, validHeight   // Destination rectangle
            );
            
            // Convert to data URL with proper quality
            const mimeType = imageFormat === 'jpg' ? 'image/jpeg' : 'image/png';
            const quality = imageFormat === 'jpg' ? imageQuality : undefined; // PNG ignores quality
            const imageDataUrl = croppedCanvas.toDataURL(mimeType, quality);
            
            // Validate the generated image
            if (!imageDataUrl || imageDataUrl === 'data:,' || imageDataUrl.length < 100) {
              logger.warn(`Generated image data URL is invalid or empty`);
              continue;
            }
            
            // Generate filename using category-based or fallback naming
            const extension = imageFormat === 'jpg' ? 'jpg' : 'png';
            const imageId = bbox.imageId || `img_p${pageNum}`;
            // Sanitize prefix: replace path separators and other invalid chars so ZIP doesn't create nested folders
            const safePrefix = filenamePrefix.replace(/[/\\]/g, '_').replace(/[^a-zA-Z0-9_\-\.]/g, '_');

            let baseName: string;
            if (bbox.category) {
              const cat = bbox.category.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
              baseName = `${safePrefix}_${cat}`;
            } else {
              baseName = `${safePrefix}_${imageId}_Page${pageNum}`;
            }

            const count = (usedFilenames.get(baseName) || 0) + 1;
            usedFilenames.set(baseName, count);
            const filename = count > 1 ? `${baseName}_${count}.${extension}` : `${baseName}.${extension}`;

            extractedImages.push({
              imageId,
              imageDataUrl,
              pageNumber: pageNum,
              filename,
            });
          } catch (error) {
            logger.error(`Error extracting image from bounding box`, { error: (error as Error).message });
          }
        }
        
        resolve(extractedImages);
      } catch (error) {
        reject(error);
      }
    };
    
    reader.onerror = () => reject(new Error('Failed to read PDF file'));
    reader.readAsArrayBuffer(pdfFile);
  });
}

/**
 * Creates a downloadable blob URL from data URL
 */
export function createDownloadLink(dataUrl: string, filename: string): string {
  // For now, return the data URL directly
  // In a real implementation, you might want to upload to cloud storage
  return dataUrl;
}
