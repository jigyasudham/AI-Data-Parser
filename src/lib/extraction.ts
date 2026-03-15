import type { ExtractionConfig, ProcessingResult, InputMode } from "@/components/ExtractionPanel";
import { parsePythonDict } from "./pythonToJson";
import { detectBoundingBoxes, extractImagesFromPdf } from "./boundingBoxExtractor";
import { extractPdfAsImages } from "./pdfToImages";
import { detectQRCodesInPdf } from "./qrDetector";
import { parseExcelFile, isExcelFile, type SpreadsheetRow } from "./excelParser";
import { logger } from "./logger";

/**
 * Converts a data URL to a Blob for creating download links
 */
function dataURLtoBlob(dataURL: string): Blob {
  const parts = dataURL.split(',');
  const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
  const bstr = atob(parts[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
}

export interface ProgressInfo {
  phase: 'preparing' | 'qr_detection' | 'llm_extraction' | 'image_extraction' | 'complete' | 'error';
  phaseProgress: number; // 0-100 for current phase
  overallProgress: number; // 0-100 for entire document
  message: string;
}

interface ProcessDocumentsParams {
  config: ExtractionConfig;
  inputMode: InputMode;
  pdfFiles: File[];
  csvFile: File | null;
  signal?: AbortSignal;
  isPausedRef?: React.MutableRefObject<boolean>;
  onProgress?: (
    result: ProcessingResult, 
    index: number, 
    total: number, 
    status: string, 
    isComplete: boolean,
    progressInfo?: ProgressInfo
  ) => void;
}

interface DocumentInput {
  content: string;
  record_id: string;
  reraNo: string;
  displayName: string; // Computed: XID > Rera No > fallback
  file?: File; // Store original file for bounding box extraction
  imagePages?: string[]; // Base64 encoded images of PDF pages for vision mode
  sourceDocument?: string; // Source document URL or filename
}

/**
 * Compute display name with priority: XID > Rera No > fallback
 */
function computeDisplayName(record_id: string, reraNo: string, fallback: string): string {
  if (record_id.trim()) return record_id.trim();
  if (reraNo.trim()) return reraNo.trim();
  return fallback;
}

export async function processDocuments({
  config,
  inputMode,
  pdfFiles,
  csvFile,
  signal,
  isPausedRef,
  onProgress,
}: ProcessDocumentsParams): Promise<ProcessingResult[]> {
  const results: ProcessingResult[] = [];
  const schema = parsePythonDict(config.jsonSchema);
  let currentApiKeyIndex = 0;
  const validApiKeys = config.apiKeys.filter(key => key && key.trim());

  // STREAM PROCESSING: Process one document at a time instead of loading all first
  if (inputMode === "upload") {
    const totalDocs = pdfFiles.length;
    
    for (let i = 0; i < pdfFiles.length; i++) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      
      // Wait while paused
      while (isPausedRef?.current) {
        await new Promise(resolve => setTimeout(resolve, 100));
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      }
      
      const file = pdfFiles[i];
      const displayName = file.name.replace(/\.pdf$/i, "");
      const sourceDocument = file.name;

      // Report loading progress
      onProgress?.(
        { documentName: config.documentName, xidReraNo: displayName, record_id: "", reraNo: "", status: "SUCCESS", extractedData: {} },
        i, totalDocs,
        `[Loading] Document ${i + 1}/${totalDocs}: ${file.name}`,
        false,
        { phase: 'preparing', phaseProgress: 0, overallProgress: 0, message: `Loading ${file.name}...` }
      );

      // Load and process single document
      let doc: DocumentInput;
      try {
        if (config.useVisionMode) {
          const imagePages = await extractPdfAsImages(file);
          const content = `[Vision Mode: ${imagePages.length} pages extracted as images]`;
          doc = { content, record_id: "", reraNo: "", displayName, file, imagePages, sourceDocument };
        } else {
          const content = await extractPdfText(file);
          const isScanned = await isScannedPdf(file, content);

          if (isScanned) {
            logger.info(`Scanned PDF detected: ${file.name} — switching to vision mode`);
            const imagePages = await extractPdfAsImages(file);
            const visionContent = `[Auto Vision Mode: ${imagePages.length} pages extracted as images (scanned PDF detected)]`;
            doc = { content: visionContent, record_id: "", reraNo: "", displayName, file, imagePages, sourceDocument };
          } else {
            doc = { content, record_id: "", reraNo: "", displayName, file, sourceDocument };
          }
        }
      } catch (error) {
        // Handle load error
        const result: ProcessingResult = {
          documentName: config.documentName,
          xidReraNo: displayName,
          record_id: "",
          reraNo: "",
          status: "ERROR",
          extractedData: {},
          error: `Failed to load: ${(error as Error).message}`,
          sourceDocument,
        };
        results.push(result);
        onProgress?.(result, i, totalDocs, `Error loading: ${displayName}`, true,
          { phase: 'error', phaseProgress: 0, overallProgress: 100, message: (error as Error).message });
        
        if (i < pdfFiles.length - 1 && config.delayBetweenRequests > 0) {
          await new Promise(resolve => setTimeout(resolve, config.delayBetweenRequests));
        }
        continue;
      }
      
      // Process document
      const result = await processSingleDocument(doc, config, schema, validApiKeys, currentApiKeyIndex, i, totalDocs, signal, onProgress);
      if (result.apiKeyIndex !== undefined) {
        currentApiKeyIndex = result.apiKeyIndex;
      }
      results.push(result.result);
      
      // Add delay between requests
      if (i < pdfFiles.length - 1 && config.delayBetweenRequests > 0) {
        await new Promise(resolve => setTimeout(resolve, config.delayBetweenRequests));
      }
    }
  } else {
    // CSV/Excel mode: Parse spreadsheet first (fast), then fetch and process one URL at a time
    onProgress?.(
      { documentName: config.documentName, xidReraNo: "", record_id: "", reraNo: "", status: "SUCCESS", extractedData: {} },
      0, 0,
      `[Parsing] Reading spreadsheet file...`,
      false,
      { phase: 'preparing', phaseProgress: 0, overallProgress: 0, message: 'Parsing spreadsheet...' }
    );

    let spreadsheetData: SpreadsheetRow[];
    try {
      if (isExcelFile(csvFile!)) {
        spreadsheetData = await parseExcelFile(csvFile!);
      } else {
        spreadsheetData = await parseCsv(csvFile!);
      }
    } catch (error) {
      throw new Error(`Failed to parse spreadsheet: ${(error as Error).message}`);
    }

    const totalDocs = spreadsheetData.length;
    logger.info(`Spreadsheet parsed: ${totalDocs} document links found`);

    onProgress?.(
      { documentName: config.documentName, xidReraNo: "", record_id: "", reraNo: "", status: "SUCCESS", extractedData: {} },
      0, totalDocs,
      `[Parsed] Found ${totalDocs} document links`,
      false,
      { phase: 'preparing', phaseProgress: 100, overallProgress: 0, message: `Found ${totalDocs} links` }
    );
    
    // Process each URL one at a time
    for (let i = 0; i < spreadsheetData.length; i++) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      
      // Wait while paused
      while (isPausedRef?.current) {
        await new Promise(resolve => setTimeout(resolve, 100));
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      }
      
      const row = spreadsheetData[i];
      const sourceDocument = row.doc_link;
      const rowDisplayName = computeDisplayName(row.record_id, row.rera_no, `Row_${i + 1}`);

      // Report fetching progress
      onProgress?.(
        { documentName: config.documentName, xidReraNo: rowDisplayName, record_id: row.record_id, reraNo: row.rera_no, status: "SUCCESS", extractedData: {} },
        i, totalDocs,
        `[Fetching] ${i + 1}/${totalDocs}: ${row.doc_link.substring(0, 50)}...`,
        false,
        { phase: 'preparing', phaseProgress: 0, overallProgress: 0, message: `Fetching PDF from URL...` }
      );

      // Fetch and process single document
      let doc: DocumentInput;
      try {
        const { content, file } = await fetchPdfFromUrl(row.doc_link, signal);

        if (config.useVisionMode) {
          const imagePages = await extractPdfAsImages(file);
          const visionContent = `[Vision Mode: ${imagePages.length} pages extracted as images]`;
          doc = { content: visionContent, record_id: row.record_id, reraNo: row.rera_no, displayName: rowDisplayName, file, imagePages, sourceDocument };
        } else {
          const isScanned = await isScannedPdf(file, content);

          if (isScanned) {
            logger.info(`Scanned PDF detected from URL — switching to vision mode`, { url: row.doc_link });
            const imagePages = await extractPdfAsImages(file);
            const visionContent = `[Auto Vision Mode: ${imagePages.length} pages extracted as images (scanned PDF detected)]`;
            doc = { content: visionContent, record_id: row.record_id, reraNo: row.rera_no, displayName: rowDisplayName, file, imagePages, sourceDocument };
          } else {
            doc = { content, record_id: row.record_id, reraNo: row.rera_no, displayName: rowDisplayName, file, sourceDocument };
          }
        }
      } catch (error) {
        const errorMessage = (error as Error).message;

        // Check if this is a CORS error - mark it specially instead of treating as regular error
        if (errorMessage.includes('CORS_BLOCKED')) {
          logger.warn(`CORS blocked — proxy also failed`, { url: row.doc_link, doc: rowDisplayName });
          const result: ProcessingResult = {
            documentName: config.documentName,
            xidReraNo: rowDisplayName,
            record_id: row.record_id,
            reraNo: row.rera_no,
            status: "CORS_BLOCKED",
            extractedData: {},
            error: `CORS blocked - manual download required`,
            sourceDocument,
            blockedUrl: row.doc_link,
          };
          results.push(result);
          onProgress?.(result, i, totalDocs, `CORS blocked: ${rowDisplayName}`, true,
            { phase: 'error', phaseProgress: 0, overallProgress: 100, message: 'CORS blocked - will need manual download' });
        } else {
          logger.error(`Failed to fetch PDF`, { url: row.doc_link, doc: rowDisplayName, error: (error as Error).message });
          const result: ProcessingResult = {
            documentName: config.documentName,
            xidReraNo: rowDisplayName,
            record_id: row.record_id,
            reraNo: row.rera_no,
            status: "ERROR",
            extractedData: {},
            error: `Failed to fetch: ${errorMessage}`,
            sourceDocument,
          };
          results.push(result);
          onProgress?.(result, i, totalDocs, `Error fetching: ${rowDisplayName}`, true,
            { phase: 'error', phaseProgress: 0, overallProgress: 100, message: errorMessage });
        }

        if (i < spreadsheetData.length - 1 && config.delayBetweenRequests > 0) {
          await new Promise(resolve => setTimeout(resolve, config.delayBetweenRequests));
        }
        continue;
      }
      
      // Process document
      const result = await processSingleDocument(doc, config, schema, validApiKeys, currentApiKeyIndex, i, totalDocs, signal, onProgress);
      if (result.apiKeyIndex !== undefined) {
        currentApiKeyIndex = result.apiKeyIndex;
      }
      results.push(result.result);
      
      // Add delay between requests
      if (i < spreadsheetData.length - 1 && config.delayBetweenRequests > 0) {
        await new Promise(resolve => setTimeout(resolve, config.delayBetweenRequests));
      }
    }
  }

  return results;
}

/**
 * Process a single document through QR detection, LLM extraction, and image extraction
 */
async function processSingleDocument(
  doc: DocumentInput,
  config: ExtractionConfig,
  schema: Record<string, any>,
  validApiKeys: string[],
  currentApiKeyIndex: number,
  docIndex: number,
  totalDocs: number,
  signal?: AbortSignal,
  onProgress?: ProcessDocumentsParams['onProgress']
): Promise<{ result: ProcessingResult; apiKeyIndex?: number }> {
  let lastError: Error | null = null;
  let extractedData: Record<string, any> | null = null;
  let actualInputTokens = 0;
  let actualOutputTokens = 0;
  
  // Check if schema has QR-related properties
  const hasQRInSchema = schema.qrCode || schema.qr_code || schema.QRCode || schema.qr ||
    (schema.properties && (schema.properties.qrCode || schema.properties.qr_code || schema.properties.QRCode || schema.properties.qr));
  
  // First, try to detect QR codes locally if schema has QR property
  let qrDetections: any[] = [];
  let localQRFailed = false;
  
  if (doc.file && config.useLocalQRDetection && hasQRInSchema) {
    try {
      onProgress?.(
        { documentName: config.documentName, xidReraNo: doc.displayName, record_id: doc.record_id, reraNo: doc.reraNo, status: "SUCCESS", extractedData: {} },
        docIndex, totalDocs,
        `[QR Detection] Scanning ${doc.displayName}...`,
        false,
        { phase: 'qr_detection', phaseProgress: 0, overallProgress: 10, message: 'Scanning for QR codes...' }
      );
      
      qrDetections = await detectQRCodesInPdf(doc.file, 5, (page, total) => {
        const phaseProgress = Math.round((page / total) * 100);
        onProgress?.(
          { documentName: config.documentName, xidReraNo: doc.displayName, record_id: doc.record_id, reraNo: doc.reraNo, status: "SUCCESS", extractedData: {} },
          docIndex, totalDocs,
          `[QR Detection] Page ${page}/${total}`,
          false,
          { phase: 'qr_detection', phaseProgress, overallProgress: 10 + (phaseProgress * 0.1), message: `Scanning page ${page} of ${total}` }
        );
      });
      
      if (qrDetections.length > 0) {
        logger.info(`Local QR detection success`, { doc: doc.displayName, count: qrDetections.length });
      } else {
        localQRFailed = true;
        logger.info(`No QR codes detected locally — AI will handle QR detection`, { doc: doc.displayName });
      }
    } catch (error) {
      localQRFailed = true;
      logger.warn(`Local QR detection failed — falling back to AI`, { doc: doc.displayName, error: (error as Error).message });
    }
  }
  
  // Prepare schema: remove QR properties if QR codes were detected locally
  let schemaForLLM = JSON.parse(JSON.stringify(schema));
  if (qrDetections.length > 0 && !localQRFailed) {
    delete schemaForLLM.qrCode;
    delete schemaForLLM.qr_code;
    delete schemaForLLM.QRCode;
    delete schemaForLLM.qr;
    if (schemaForLLM.properties) {
      delete schemaForLLM.properties.qrCode;
      delete schemaForLLM.properties.qr_code;
      delete schemaForLLM.properties.QRCode;
      delete schemaForLLM.properties.qr;
      if (Array.isArray(schemaForLLM.required)) {
        schemaForLLM.required = schemaForLLM.required.filter(
          (r: string) => !['qrCode', 'qr_code', 'QRCode', 'qr'].includes(r)
        );
      }
    }
    logger.debug(`QR fields stripped from schema — will be merged from local detection`, { doc: doc.displayName });
  }
  
  // Try each API key until one succeeds
  for (let keyAttempt = 0; keyAttempt < validApiKeys.length; keyAttempt++) {
    const apiKey = validApiKeys[currentApiKeyIndex];
    
    try {
      onProgress?.(
        { documentName: config.documentName, xidReraNo: doc.displayName, record_id: doc.record_id, reraNo: doc.reraNo, status: "SUCCESS", extractedData: {} },
        docIndex, totalDocs,
        `[LLM Extraction] Processing ${doc.displayName}...`,
        false,
        { phase: 'llm_extraction', phaseProgress: 0, overallProgress: 30, message: 'Sending to LLM...' }
      );
      
      logger.info(`AI call started`, {
        doc: doc.displayName,
        provider: config.provider,
        model: config.model,
        mode: doc.imagePages ? `vision (${doc.imagePages.length} pages)` : `text (${doc.content.length} chars)`,
        keyIndex: currentApiKeyIndex + 1,
        attempt: keyAttempt + 1,
      });

      const llmResult = await callLLMWithUsage({
        provider: config.provider,
        apiKey,
        model: config.model,
        content: doc.content,
        schema: schemaForLLM,
        systemPrompt: config.systemPrompt,
        signal,
        imagePages: doc.imagePages,
        file: doc.file,
      });
      extractedData = llmResult.result;
      actualInputTokens = llmResult.inputTokens;
      actualOutputTokens = llmResult.outputTokens;

      logger.info(`AI call succeeded`, {
        doc: doc.displayName,
        provider: config.provider,
        model: config.model,
        inputTokens: llmResult.inputTokens,
        outputTokens: llmResult.outputTokens,
      });

      lastError = null;
      break;
    } catch (error) {
      lastError = error as Error;

      logger.error(`AI call failed`, {
        doc: doc.displayName,
        provider: config.provider,
        model: config.model,
        keyIndex: currentApiKeyIndex + 1,
        attempt: keyAttempt + 1,
        error: lastError.message,
      });

      if (lastError.message.includes("429") || lastError.message.includes("quota") || lastError.message.includes("rate limit") || lastError.message.includes("PERMISSION_DENIED")) {
        logger.warn(`API key ${currentApiKeyIndex + 1} rate-limited — trying next key`, { provider: config.provider });
        currentApiKeyIndex = (currentApiKeyIndex + 1) % validApiKeys.length;

        if (keyAttempt === validApiKeys.length - 1) {
          logger.warn(`All API keys exhausted — waiting 10 s before retry`, { provider: config.provider });
          await new Promise(resolve => setTimeout(resolve, 10000));
        }
      } else {
        break;
      }
    }
  }
  
  if (extractedData) {
    // Merge local QR detections into extracted data
    if (qrDetections.length > 0) {
      const firstQR = qrDetections[0];
      const qrFieldName = schema.qrCode ? 'qrCode' : schema.qr_code ? 'qr_code' : schema.QRCode ? 'QRCode' : schema.qr ? 'qr' : null;
      
      if (qrFieldName) {
        extractedData[qrFieldName] = {
          imageId: firstQR.imageId,
          boundingBoxLTRB: firstQR.boundingBoxLTRB,
          pageNumber: firstQR.pageNumber,
          data: firstQR.data,
        };
        logger.info(`Local QR data merged into extraction result`, { doc: doc.displayName, field: qrFieldName, data: extractedData[qrFieldName]?.data });
      }
    }
    
    // Extract images from bounding boxes
    let extractedImages: Array<{ imageId: string; imageDataUrl: string; filename: string; pageNumber: number }> | undefined;
    
    if (doc.file) {
      const llmBoundingBoxes = detectBoundingBoxes(extractedData)
        .filter(bbox => {
          const id = (bbox.imageId || '').toLowerCase();
          return !id.includes('qr') && !id.includes('qrcode');
        });
      
      const deduplicatedLLMBoxes = llmBoundingBoxes.filter(llmBox => {
        const llmPage = typeof llmBox.pageNumber === 'string' ? parseInt(llmBox.pageNumber) : llmBox.pageNumber;
        const hasLocalQROnSamePage = qrDetections.some(qr => qr.pageNumber === llmPage);
        return true;
      });
      
      const renamedQRDetections = qrDetections.map((qr: any, i: number) => ({
        ...qr,
        imageId: qrDetections.length > 1 ? `QR_${i + 1}` : 'QR',
      }));
      const allBoundingBoxes = [...renamedQRDetections, ...deduplicatedLLMBoxes];
      
      if (allBoundingBoxes.length > 0) {
        try {
          onProgress?.(
            { documentName: config.documentName, xidReraNo: doc.displayName, record_id: doc.record_id, reraNo: doc.reraNo, status: "SUCCESS", extractedData: {} },
            docIndex, totalDocs,
            `[Image Extraction] Extracting ${allBoundingBoxes.length} images...`,
            false,
            { phase: 'image_extraction', phaseProgress: 0, overallProgress: 80, message: `Extracting ${allBoundingBoxes.length} images...` }
          );
          
          const images = await extractImagesFromPdf(
            doc.file,
            allBoundingBoxes,
            doc.displayName,
            config.imageFormat,
            config.imageQuality
          );
          extractedImages = images;
          
          onProgress?.(
            { documentName: config.documentName, xidReraNo: doc.displayName, record_id: doc.record_id, reraNo: doc.reraNo, status: "SUCCESS", extractedData: {} },
            docIndex, totalDocs,
            `[Image Extraction] Complete`,
            false,
            { phase: 'image_extraction', phaseProgress: 100, overallProgress: 95, message: 'Images extracted' }
          );
        } catch (error) {
          logger.error(`Image extraction from bounding boxes failed`, { doc: doc.displayName, error: (error as Error).message });
        }
      }
    }
    
    const result: ProcessingResult = {
      documentName: config.documentName,
      xidReraNo: doc.displayName,
      record_id: doc.record_id,
      reraNo: doc.reraNo,
      status: "SUCCESS",
      extractedData,
      extractedImages,
      sourceDocument: doc.sourceDocument,
      inputTokens: actualInputTokens,
      outputTokens: actualOutputTokens,
    };

    onProgress?.(result, docIndex, totalDocs, `Completed ${docIndex + 1}/${totalDocs}`, true,
      { phase: 'complete', phaseProgress: 100, overallProgress: 100, message: 'Document complete' });

    return { result, apiKeyIndex: currentApiKeyIndex };
  } else {
    const result: ProcessingResult = {
      documentName: config.documentName,
      xidReraNo: doc.displayName,
      record_id: doc.record_id,
      reraNo: doc.reraNo,
      status: "ERROR",
      extractedData: {},
      error: lastError?.message || "Unknown error",
      sourceDocument: doc.sourceDocument,
    };

    onProgress?.(result, docIndex, totalDocs, `Error: ${doc.displayName}`, true,
      { phase: 'error', phaseProgress: 0, overallProgress: 100, message: lastError?.message || 'Unknown error' });
    
    return { result, apiKeyIndex: currentApiKeyIndex };
  }
}

async function fetchPdfViaProxy(url: string, signal?: AbortSignal): Promise<{ content: string; file: File }> {
  const response = await fetch('/api/fetch-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
    signal,
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: response.statusText }));
    throw new Error(`CORS_BLOCKED: ${url} (proxy also failed: ${err.error})`);
  }

  const blob = await response.blob();
  if (blob.size === 0) {
    throw new Error(`CORS_BLOCKED: ${url} (proxy returned empty response)`);
  }

  const filename = new URL(url).pathname.split('/').pop() || 'document.pdf';
  const file = new File([blob], filename, { type: 'application/pdf' });
  const content = await extractPdfText(file);
  return { content, file };
}

async function fetchPdfFromUrl(url: string, signal?: AbortSignal): Promise<{ content: string; file: File }> {
  // Validate URL format
  const trimmedUrl = url.trim();
  if (!trimmedUrl) {
    throw new Error("Empty URL provided");
  }

  if (!trimmedUrl.startsWith('http://') && !trimmedUrl.startsWith('https://')) {
    throw new Error(`Invalid URL format (must start with http:// or https://): ${trimmedUrl}`);
  }

  // Validate URL structure
  try {
    new URL(trimmedUrl);
  } catch {
    throw new Error(`Malformed URL: ${trimmedUrl}`);
  }

  // Create timeout controller (30 second timeout)
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), 30000);

  try {
    // Combine signals if external signal provided
    const fetchOptions: RequestInit = {
      mode: 'cors',
    };

    if (signal) {
      // Listen to external abort signal
      signal.addEventListener('abort', () => timeoutController.abort());
    }
    fetchOptions.signal = timeoutController.signal;

    const response = await fetch(trimmedUrl, fetchOptions);
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText} for ${trimmedUrl}`);
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('pdf') && !contentType.includes('octet-stream')) {
      logger.warn(`URL response may not be a PDF`, { url: trimmedUrl, contentType });
    }

    const blob = await response.blob();

    if (blob.size === 0) {
      throw new Error(`Empty response from URL: ${trimmedUrl}`);
    }

    // Extract filename from URL or use default
    const urlPath = new URL(trimmedUrl).pathname;
    const filename = urlPath.split('/').pop() || 'document.pdf';

    const file = new File([blob], filename, { type: "application/pdf" });
    const content = await extractPdfText(file);
    return { content, file };
  } catch (error) {
    clearTimeout(timeoutId);

    const err = error as Error;

    // Check for abort/timeout
    if (err.name === 'AbortError') {
      if (signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      throw new Error(`Request timed out after 30 seconds: ${trimmedUrl}`);
    }

    // Detect CORS/network errors and retry via server-side proxy.
    // Browser fetch() gives limited error info for security reasons — TypeError "Failed to fetch"
    // covers CORS blocks, DNS failures and offline scenarios. We attempt the proxy regardless;
    // if the resource truly doesn't exist the proxy call will surface a proper HTTP error.
    const isCorsOrNetworkError =
      (err instanceof TypeError && err.message === 'Failed to fetch') ||
      err.message?.includes('CORS') ||
      err.message?.includes('NetworkError') ||
      err.message?.includes('DNS');

    if (isCorsOrNetworkError) {
      // Retry via Node.js server proxy (server-to-server, no CORS restrictions)
      return await fetchPdfViaProxy(trimmedUrl, signal);
    }

    // All other errors (invalid URL, server errors, etc.)
    throw new Error(`Failed to fetch PDF: ${err.message}`);
  }
}

/**
 * Detects if a PDF is scanned (image-based) by checking text content ratio
 */
async function isScannedPdf(file: File, extractedText: string): Promise<boolean> {
  try {
    // Check text length - scanned PDFs typically have very little or no extractable text
    const textLength = extractedText.trim().length;
    
    // If text is extremely short (< 100 chars), likely scanned
    if (textLength < 100) {
      return true;
    }
    
    // Get file size to calculate text density
    const fileSizeKB = file.size / 1024;
    const textDensity = textLength / fileSizeKB;
    
    // Scanned PDFs have very low text density (< 10 chars per KB)
    // Regular text PDFs typically have 100+ chars per KB
    if (textDensity < 10) {
      return true;
    }
    
    return false;
  } catch (error) {
    logger.error(`Error detecting scanned PDF`, { error: (error as Error).message });
    return false; // On error, assume it's not scanned
  }
}

export async function extractPdfText(file: File): Promise<string> {
  try {
    // Using pdf.js to extract text from PDF
    const pdfjsLib = await import("pdfjs-dist");
    
    // Set worker source using Vite's import.meta.url (works with bundler)
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.mjs",
      import.meta.url
    ).toString();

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
            verbosity: 0, // Suppress warnings
          });
          
          const pdf = await loadingTask.promise;
          
          let fullText = "";
          
          // Extract text from all pages
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items
              .map((item: any) => item.str)
              .join(" ");
            fullText += pageText + "\n\n";
          }
          
          resolve(fullText.trim());
        } catch (error) {
          logger.error(`PDF text extraction error`, { error: (error as Error).message });
          reject(new Error(`Failed to extract PDF text: ${(error as Error).message}`));
        }
      };
      reader.onerror = () => reject(new Error("Failed to read PDF file"));
      reader.readAsArrayBuffer(file);
    });
  } catch (error) {
    logger.error(`PDF.js library import failed`, { error: (error as Error).message });
    throw new Error(`Failed to load PDF library: ${(error as Error).message}`);
  }
}

async function parseCsv(file: File): Promise<SpreadsheetRow[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split("\n").filter((line) => line.trim());
      
      // Parse CSV properly handling quoted values
      const parseCsvLine = (line: string): string[] => {
        const result: string[] = [];
        let current = "";
        let inQuotes = false;
        
        for (let i = 0; i < line.length; i++) {
          const char = line[i];
          
          if (char === '"') {
            inQuotes = !inQuotes;
          } else if (char === ',' && !inQuotes) {
            result.push(current.trim());
            current = "";
          } else {
            current += char;
          }
        }
        result.push(current.trim());
        return result;
      };
      
      const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase().replace(/"/g, ''));

      // Find document link column
      const docLinkIdx = headers.findIndex((h) =>
        h.includes("doc_link") || h.includes("doclink") || h.includes("link") || h.includes("url") || h.includes("documents") || h.includes("doc")
      );

      // Find separate XID and Rera No columns
      const xidIdx = headers.findIndex((h) => h === "xid" || h.includes("xid") || h === "record_id" || h.includes("record_id"));
      const reraIdx = headers.findIndex((h, idx) => {
        if (idx === xidIdx) return false;
        return h === "rera no" || h === "rerano" || h === "rera_no" || h.includes("rera no") || h.includes("rera_no") || h.includes("rera");
      });

      // Fallback: if neither XID nor Rera found, look for generic "id" column
      const fallbackIdIdx = (xidIdx === -1 && reraIdx === -1)
        ? headers.findIndex((h) => h === "id" || h.includes("_id"))
        : -1;
      const effectiveXidIdx = xidIdx !== -1 ? xidIdx : fallbackIdIdx;

      if (docLinkIdx === -1) {
        reject(new Error("CSV must contain a document link column (doc_link, link, url, documents, doc)"));
        return;
      }

      const data = lines.slice(1).map((line) => {
        const values = parseCsvLine(line).map((v) => v.trim().replace(/^"|"$/g, ''));
        return {
          doc_link: values[docLinkIdx] || "",
          record_id: effectiveXidIdx !== -1 ? (values[effectiveXidIdx] || "") : "",
          rera_no: reraIdx !== -1 ? (values[reraIdx] || "") : "",
        };
      }).filter(row => row.doc_link); // Only require doc_link

      resolve(data);
    };
    reader.onerror = () => reject(new Error("Failed to read CSV file"));
    reader.readAsText(file);
  });
}

export interface CallLLMParams {
  provider: string;
  apiKey: string;
  model: string;
  content: string;
  schema: any;
  systemPrompt: string;
  signal?: AbortSignal;
  imagePages?: string[]; // Base64 encoded images for vision mode
  file?: File;
}

interface LLMResult {
  result: Record<string, any>;
  inputTokens: number;
  outputTokens: number;
}

// Internal version that returns token counts alongside the data
async function callLLMWithUsage({
  provider,
  apiKey,
  model,
  content,
  schema,
  systemPrompt,
  signal,
  imagePages,
}: CallLLMParams): Promise<LLMResult> {
  if (provider === "gemini") {
    return callGemini({ apiKey, model, content, schema, systemPrompt, signal, imagePages });
  } else if (provider === "openai") {
    return callOpenAI({ apiKey, model, content, schema, systemPrompt, signal, imagePages });
  } else if (provider === "anthropic") {
    return callAnthropic({ apiKey, model, content, schema, systemPrompt, signal, imagePages });
  }
  throw new Error("Unsupported provider");
}

// Public API kept backward-compatible — returns only the extracted data
export async function callLLM(params: CallLLMParams): Promise<Record<string, any>> {
  const { result } = await callLLMWithUsage(params);
  return result;
}

/**
 * Clean schema recursively for Gemini compatibility:
 * - Remove additionalProperties (not supported)
 * - Convert anyOf nullable patterns to Gemini's nullable: true format
 */
function cleanSchemaForGemini(schema: any): any {
  if (!schema || typeof schema !== 'object') return schema;

  const cleaned = Array.isArray(schema) ? [...schema] : { ...schema };

  // Remove additionalProperties at current level
  if ('additionalProperties' in cleaned) {
    delete cleaned.additionalProperties;
  }

  // Convert anyOf: [{type: X}, {type: "null"}] → {type: X, nullable: true}
  if (cleaned.anyOf && Array.isArray(cleaned.anyOf)) {
    const nonNull = cleaned.anyOf.filter((s: any) => s.type !== 'null');
    const hasNull = cleaned.anyOf.some((s: any) => s.type === 'null');
    if (hasNull && nonNull.length === 1) {
      const resolved = { ...nonNull[0], nullable: true };
      delete cleaned.anyOf;
      Object.assign(cleaned, resolved);
    }
  }

  // Recursively clean nested objects
  for (const key in cleaned) {
    if (cleaned[key] && typeof cleaned[key] === 'object') {
      cleaned[key] = cleanSchemaForGemini(cleaned[key]);
    }
  }

  return cleaned;
}

async function callGemini({
  apiKey,
  model,
  content,
  schema,
  systemPrompt,
  signal,
  imagePages,
}: Omit<CallLLMParams, "provider">): Promise<LLMResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  // Strip out fields not supported by Gemini API
  let cleanedSchema = { ...schema };
  delete cleanedSchema.$schema;
  delete cleanedSchema.title;
  delete cleanedSchema.description;

  // Recursively clean schema for Gemini compatibility
  cleanedSchema = cleanSchemaForGemini(cleanedSchema);

  // Check if schema is too complex for responseSchema (e.g., large enums)
  const schemaString = JSON.stringify(cleanedSchema);
  const usePromptSchema = schemaString.length > 5000;

  // Build parts array based on vision mode
  const parts: any[] = [];

  const schemaInstruction = usePromptSchema
    ? `\n\nReturn your response as valid JSON matching this schema exactly:\n${schemaString}`
    : '';

  if (imagePages && imagePages.length > 0) {
    parts.push({
      text: `${systemPrompt}${schemaInstruction}\n\nExtract information from these document pages:`,
    });

    imagePages.forEach((imageData) => {
      parts.push({
        inlineData: {
          mimeType: "image/png",
          data: imageData,
        },
      });
    });
  } else {
    parts.push({
      text: `${systemPrompt}${schemaInstruction}\n\nExtract information from this document:\n${content}`,
    });
  }

  const generationConfig: any = {
    responseMimeType: "application/json",
  };

  // Only use responseSchema for simple schemas; complex ones go in the prompt
  if (!usePromptSchema) {
    generationConfig.responseSchema = cleanedSchema;
  }

  const requestBody = {
    contents: [
      {
        parts,
      },
    ],
    generationConfig,
  };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
    signal,
  });

  if (!response.ok) {
    const errorText = await response.text();
    logger.error(`Gemini API error`, { status: response.status, model, body: errorText.substring(0, 500) });
    throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) {
    logger.error(`Gemini API returned empty response`, { model, finishReason: data.candidates?.[0]?.finishReason });
    throw new Error("No response from Gemini API");
  }

  const inputTokens = data.usageMetadata?.promptTokenCount ?? 0;
  const outputTokens = data.usageMetadata?.candidatesTokenCount ?? 0;
  logger.debug(`Gemini API response received`, { model, inputTokens, outputTokens, responseChars: text.length });

  return {
    result: JSON.parse(text),
    inputTokens,
    outputTokens,
  };
}

/**
 * Recursively normalizes a JSON schema for OpenAI strict mode.
 * OpenAI requires:
 * 1. All object schemas must have `additionalProperties: false`
 * 2. All object schemas must have `required` array containing ALL property keys
 */
export function normalizeSchemaForOpenAIStrict(schema: any): any {
  if (!schema || typeof schema !== "object") {
    return schema;
  }

  // Handle arrays
  if (Array.isArray(schema)) {
    return schema.map(normalizeSchemaForOpenAIStrict);
  }

  const normalized: any = { ...schema };

  // If this is an object schema (has properties or type: "object")
  if (normalized.properties || normalized.type === "object") {
    // Set additionalProperties to false (required by OpenAI strict mode)
    normalized.additionalProperties = false;

    // Ensure required includes ALL property keys
    if (normalized.properties) {
      const allKeys = Object.keys(normalized.properties);
      normalized.required = allKeys;

      // Recursively normalize each property
      normalized.properties = Object.fromEntries(
        Object.entries(normalized.properties).map(([key, value]) => [
          key,
          normalizeSchemaForOpenAIStrict(value),
        ])
      );
    }
  }

  // Handle array items
  if (normalized.items) {
    normalized.items = normalizeSchemaForOpenAIStrict(normalized.items);
  }

  // Handle anyOf, oneOf, allOf
  if (normalized.anyOf) {
    normalized.anyOf = normalized.anyOf.map(normalizeSchemaForOpenAIStrict);
  }
  if (normalized.oneOf) {
    normalized.oneOf = normalized.oneOf.map(normalizeSchemaForOpenAIStrict);
  }
  if (normalized.allOf) {
    normalized.allOf = normalized.allOf.map(normalizeSchemaForOpenAIStrict);
  }

  return normalized;
}

async function callOpenAI({
  apiKey,
  model,
  content,
  schema,
  systemPrompt,
  signal,
  imagePages,
}: Omit<CallLLMParams, "provider">): Promise<LLMResult> {
  const url = "https://api.openai.com/v1/chat/completions";

  // Strip out $schema, title, description from top level for OpenAI API
  const cleanedSchema = { ...schema };
  delete cleanedSchema.$schema;
  delete cleanedSchema.title;
  delete cleanedSchema.description;

  // Normalize schema for OpenAI strict mode (ensures all required arrays and additionalProperties)
  const normalizedSchema = normalizeSchemaForOpenAIStrict(cleanedSchema);

  // Build user message based on vision mode
  let userMessage: any;
  
  if (imagePages && imagePages.length > 0) {
    // Vision mode: use content array with text and images
    const contentArray: any[] = [
      {
        type: "text",
        text: "Extract information from these document pages according to the schema:",
      },
    ];
    
    imagePages.forEach((imageData) => {
      contentArray.push({
        type: "image_url",
        image_url: {
          url: `data:image/png;base64,${imageData}`,
        },
      });
    });
    
    userMessage = {
      role: "user",
      content: contentArray,
    };
  } else {
    // Text mode
    userMessage = {
      role: "user",
      content: `Extract information from this document according to the schema:\n${content}`,
    };
  }

  const requestBody = {
    model,
    messages: [
      {
        role: "system",
        content: systemPrompt || "You are a helpful assistant that extracts structured data.",
      },
      userMessage,
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "extraction",
        schema: normalizedSchema,
        strict: true,
      },
    },
  };

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(requestBody),
      signal,
    });
  } catch (error) {
    if (error instanceof TypeError && error.message === "Failed to fetch") {
      throw new Error(
        "Failed to connect to OpenAI API. This may be due to CORS restrictions in desktop app mode, " +
        "network connectivity issues, or an invalid API key. Please verify your API key and network connection."
      );
    }
    throw error;
  }

  if (!response.ok) {
    const errorText = await response.text();
    logger.error(`OpenAI API error`, { status: response.status, model, body: errorText.substring(0, 500) });
    let errorMessage = `OpenAI API error: ${response.status}`;
    
    switch (response.status) {
      case 400:
        // Check for schema validation errors
        if (errorText.includes("Invalid schema for response_format")) {
          errorMessage = "OpenAI schema validation failed. The schema may have unsupported features. " +
            "This is auto-normalized, but if it persists, check for complex nested structures. " +
            `Details: ${errorText}`;
        } else {
          errorMessage = `OpenAI bad request: ${errorText}`;
        }
        break;
      case 401:
        errorMessage = "Invalid OpenAI API key. Please check your API key.";
        break;
      case 404:
        errorMessage = "OpenAI model not found. Check for typos (e.g., use 'gpt-4o-mini' not 'gpt-4.0-mini'). " +
          `Details: ${errorText}`;
        break;
      case 429:
        errorMessage = "OpenAI rate limit exceeded. Please try again later or reduce batch size.";
        break;
      case 500:
      case 502:
      case 503:
        errorMessage = "OpenAI server error. Please try again later.";
        break;
      default:
        errorMessage = `OpenAI API error: ${response.status} - ${errorText}`;
    }
    throw new Error(errorMessage);
  }

  const data = await response.json();
  const messageContent = data.choices?.[0]?.message?.content;

  if (!messageContent) {
    logger.error(`OpenAI API returned empty response`, { model, finishReason: data.choices?.[0]?.finish_reason });
    throw new Error("No response from OpenAI API");
  }

  const inputTokens = data.usage?.prompt_tokens ?? 0;
  const outputTokens = data.usage?.completion_tokens ?? 0;
  logger.debug(`OpenAI API response received`, { model, inputTokens, outputTokens, responseChars: messageContent.length });

  return {
    result: JSON.parse(messageContent),
    inputTokens,
    outputTokens,
  };
}

async function callAnthropic({
  apiKey,
  model,
  content,
  schema,
  systemPrompt,
  signal,
  imagePages,
}: Omit<CallLLMParams, "provider">): Promise<LLMResult> {
  // Claude API has CORS restrictions — use proxy
  const schemaStr = JSON.stringify(schema, null, 2);

  // Build user content based on vision mode
  let userContent: any;

  if (imagePages && imagePages.length > 0) {
    // Vision mode: send images + text
    const contentParts: any[] = [];
    imagePages.forEach((imageData) => {
      contentParts.push({
        type: "image",
        source: {
          type: "base64",
          media_type: "image/png",
          data: imageData,
        },
      });
    });
    contentParts.push({
      type: "text",
      text: `Extract information from these document pages.\n\nReturn a JSON object matching this schema:\n${schemaStr}\n\nRespond ONLY with valid JSON, no other text.`,
    });
    userContent = contentParts;
  } else {
    userContent = `Extract information from this document:\n\n${content}\n\nReturn a JSON object matching this schema:\n${schemaStr}\n\nRespond ONLY with valid JSON, no other text.`;
  }

  const requestBody = {
    model,
    max_tokens: 4096,
    system: systemPrompt || "You are a helpful assistant that extracts structured data from documents. Always respond with valid JSON only.",
    messages: [
      {
        role: "user",
        content: userContent,
      },
    ],
  };

  let response: Response;
  let usedProxy = false;

  try {
    // Try proxy first (Claude API has CORS restrictions)
    response = await fetch("/api/anthropic", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey, ...requestBody }),
      signal,
    });
    usedProxy = true;
  } catch {
    // Proxy not available — try direct (works in Tauri)
    try {
      response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify(requestBody),
        signal,
      });
    } catch (error) {
      if (error instanceof TypeError && error.message === "Failed to fetch") {
        throw new Error(
          "Failed to connect to Claude API.\n\n" +
          "Claude API requires the Node.js proxy server.\n\n" +
          "Run in a separate terminal:\n" +
          "  npm run server\n\n" +
          "This starts the proxy on port 3000 that forwards Claude requests."
        );
      }
      throw error;
    }
  }

  if (!response.ok) {
    const errorText = await response.text();
    logger.error(`Anthropic API error`, { status: response.status, model, viaProxy: usedProxy, body: errorText.substring(0, 500) });
    let errorMessage = `Claude API error: ${response.status}`;

    if (usedProxy) {
      try {
        const proxyError = JSON.parse(errorText);
        if (proxyError.error) {
          errorMessage = typeof proxyError.error === "object"
            ? proxyError.error.message || JSON.stringify(proxyError.error)
            : proxyError.error;
        }
      } catch { /* not JSON */ }
    }

    switch (response.status) {
      case 401:
        errorMessage = "Invalid Claude API key. Please check your Anthropic API key.";
        break;
      case 403:
        errorMessage = "Access denied. Your API key may not have access to this model.";
        break;
      case 429:
        errorMessage = "Claude rate limit exceeded. Please try again later.";
        break;
      case 529:
        errorMessage = "Claude API is overloaded. Please try again later.";
        break;
    }

    throw new Error(errorMessage);
  }

  const data = await response.json();
  const textBlock = data.content?.find((block: any) => block.type === "text");

  if (!textBlock?.text) {
    logger.error(`Anthropic API returned empty response`, { model, stopReason: data.stop_reason, contentBlocks: data.content?.length });
    throw new Error("No response from Claude API");
  }

  // Parse JSON from response (Claude may wrap it in markdown code blocks)
  let jsonText = textBlock.text.trim();
  const codeBlockMatch = jsonText.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    jsonText = codeBlockMatch[1].trim();
  }

  const inputTokens = data.usage?.input_tokens ?? 0;
  const outputTokens = data.usage?.output_tokens ?? 0;
  logger.debug(`Anthropic API response received`, { model, inputTokens, outputTokens, responseChars: jsonText.length, viaProxy: usedProxy });

  return {
    result: JSON.parse(jsonText),
    inputTokens,
    outputTokens,
  };
}
