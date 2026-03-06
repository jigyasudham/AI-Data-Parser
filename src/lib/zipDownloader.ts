import JSZip from "jszip";
import { saveAs } from "file-saver";
import { logger } from "./logger";

interface ImageToZip {
  filename: string;
  imageDataUrl: string;
}

/**
 * Downloads all extracted images as a single ZIP file
 */
export async function downloadAllImagesAsZip(
  images: ImageToZip[],
  zipFilename: string = "extracted_images.zip"
): Promise<void> {
  if (images.length === 0) {
    throw new Error("No images to download");
  }

  const zip = new JSZip();

  // Add each image to the zip
  for (const image of images) {
    try {
      // Convert data URL to blob
      const base64Data = image.imageDataUrl.split(",")[1];
      const blob = await fetch(image.imageDataUrl).then((res) => res.blob());
      
      // Add to zip with the specified filename
      zip.file(image.filename, blob);
    } catch (error) {
      logger.error(`Failed to add image to ZIP`, { filename: image.filename, error: (error as Error).message });
    }
  }

  // Generate zip file and trigger download
  try {
    const zipBlob = await zip.generateAsync({ type: "blob" });
    saveAs(zipBlob, zipFilename);
  } catch (error) {
    logger.error(`ZIP generation failed`, { error: (error as Error).message });
    throw new Error("Failed to create zip file");
  }
}
