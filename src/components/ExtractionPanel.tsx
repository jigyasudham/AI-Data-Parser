import { useState, useRef, useEffect, useMemo } from "react";
import type { ActiveView } from "@/pages/Index";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, FileText, Upload, Download, Loader2, Eye, EyeOff, ChevronDown, ChevronUp, CheckCircle2, XCircle, AlertTriangle, Copy, Wrench, BarChart3, DollarSign, Cpu, TrendingUp, Timer, Zap, Sparkles, FileJson, FileCode, GitCompareArrows } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { processDocuments, ProgressInfo, normalizeSchemaForOpenAIStrict } from "@/lib/extraction";
import { parseSchemaInput } from "@/lib/pythonToJson";
import { downloadAllImagesAsZip } from "@/lib/zipDownloader";
import { logger } from "@/lib/logger";
import { SchemaBuilder } from "@/components/SchemaBuilder";
import { ExtractionHistory } from "@/components/ExtractionHistory";
import { useCostTracker } from "@/hooks/useCostTracker";
import { formatCost, formatTokens, getModelPricing } from "@/lib/modelPricing";
import { RateLimitConfig, DEFAULT_RATE_LIMIT_CONFIG, loadRateLimitConfig, saveRateLimitConfig } from "@/lib/rateLimiter";
import { cleanJSONSchema, detectSchemaFormat } from "@/lib/schemaCleaner";
import {
  saveSessionState,
  loadSessionState,
  saveToHistory,
  createRunId,
  type CurrentExtractionState,
  type ExtractionRun
} from "@/lib/extractionHistory";
import { SCHEMA_TEMPLATES } from "@/lib/schemaTemplates";

// Model information with pricing and capabilities
export interface ModelInfo {
  value: string;
  label: string;
  family?: string;
  modality?: string;
  notes?: string;
}

// Pre-configured models for each provider
export const PROVIDER_MODELS: Record<string, ModelInfo[]> = {
  gemini: [
    { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash", family: "Gemini 2.5", modality: "Text/Multimodal", notes: "Fast & efficient (Recommended)" },
    { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro", family: "Gemini 2.5", modality: "Text/Multimodal", notes: "Stable & powerful" },
    { value: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite", family: "Gemini 2.5", modality: "Text/Multimodal", notes: "Lightweight" },
    { value: "gemini-3-pro-preview", label: "Gemini 3 Pro", family: "Gemini 3", modality: "Text/Multimodal", notes: "Flagship Gemini" },
    { value: "gemini-3-flash-preview", label: "Gemini 3 Flash", family: "Gemini 3", modality: "Text/Multimodal", notes: "Fast & efficient" },
    { value: "gemini-2.5-flash-preview-tts", label: "Gemini Flash TTS", family: "Audio", modality: "Text-to-Speech", notes: "Voice generation" },
  ],
  openai: [
    { value: "gpt-5.2", label: "GPT-5.2", family: "GPT-5", modality: "Text/Multimodal", notes: "Flagship reasoning model (Recommended)" },
    { value: "gpt-5.2-pro", label: "GPT-5.2 Pro", family: "GPT-5", modality: "Text/Multimodal", notes: "Highest reasoning depth" },
    { value: "gpt-5", label: "GPT-5", family: "GPT-5", modality: "Text/Multimodal", notes: "Stable flagship" },
    { value: "gpt-5-mini", label: "GPT-5 Mini", family: "GPT-5", modality: "Text/Multimodal", notes: "Fast & cost-efficient" },
    { value: "gpt-5-nano", label: "GPT-5 Nano", family: "GPT-5", modality: "Text/Multimodal", notes: "Ultra-lightweight" },
    { value: "gpt-5.1", label: "GPT-5.1", family: "GPT-5.1", modality: "Text/Multimodal", notes: "Previous generation" },
    { value: "gpt-5.1-codex", label: "GPT-5.1 Codex", family: "GPT-5.1", modality: "Code", notes: "Optimized for coding" },
    { value: "gpt-4.1", label: "GPT-4.1", family: "GPT-4.1", modality: "Text/Multimodal", notes: "Mature & reliable" },
    { value: "gpt-4.1-mini", label: "GPT-4.1 Mini", family: "GPT-4.1", modality: "Text/Multimodal", notes: "Lightweight GPT-4" },
    { value: "gpt-4o", label: "GPT-4o", family: "GPT-4o", modality: "Multimodal", notes: "Text+Image+Audio" },
    { value: "gpt-4o-mini", label: "GPT-4o Mini", family: "GPT-4o", modality: "Multimodal", notes: "Lower latency" },
    { value: "dall-e-3", label: "DALL·E 3", family: "Image", modality: "Image Generation", notes: "High-quality images" },
    { value: "gpt-image-1", label: "GPT-Image-1", family: "Image", modality: "Image Generation", notes: "Image generation & editing" },
    { value: "tts-1", label: "TTS-1", family: "Audio", modality: "Text-to-Speech", notes: "Standard voice output" },
    { value: "tts-1-hd", label: "TTS-1 HD", family: "Audio", modality: "Text-to-Speech", notes: "High-quality voice" },
    { value: "gpt-4o-audio", label: "GPT-4o Audio", family: "Audio", modality: "Audio Generation", notes: "Speech + reasoning" },
    { value: "gpt-4o-realtime", label: "GPT-4o Realtime", family: "Realtime", modality: "Realtime Multimodal", notes: "Low-latency streaming" },
  ],
  anthropic: [
    { value: "claude-opus-4-6", label: "Claude Opus 4.6", family: "Claude 4", modality: "Text/Multimodal", notes: "Most capable (Recommended)" },
    { value: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", family: "Claude 4", modality: "Text/Multimodal", notes: "Balanced speed & quality" },
    { value: "claude-haiku-4-5", label: "Claude Haiku 4.5", family: "Claude 4", modality: "Text/Multimodal", notes: "Fast & cost-efficient" },
    { value: "claude-sonnet-4-5-v2", label: "Claude Sonnet 4.5 v2", family: "Claude 4", modality: "Text/Multimodal", notes: "Updated Sonnet" },
  ],
};

export type LLMProvider = "gemini" | "openai" | "anthropic";
export type InputMode = "upload" | "csv";

export interface ExtractionConfig {
  provider: LLMProvider;
  apiKeys: string[]; // Support multiple API keys
  model: string;
  documentName: string;
  jsonSchema: string;
  systemPrompt: string;
  delayBetweenRequests: number; // in milliseconds
  batchSize: number; // Always 1 for sequential processing
  delayBetweenBatches: number; // Not used
  useVisionMode: boolean; // Use vision models for scanned/image-based PDFs
  useLocalQRDetection: boolean; // Enable/disable local QR code detection
  imageQuality: number; // 0.1 to 1.0
  imageFormat: 'png' | 'jpg'; // Image format for extracted images
}

export interface ProcessingResult {
  documentName: string;
  xidReraNo: string; // Display name (computed: XID > Rera No > Row_N)
  record_id: string;
  reraNo: string;
  status: "SUCCESS" | "ERROR" | "CORS_BLOCKED";
  extractedData: Record<string, any>;
  error?: string;
  extractedImages?: Array<{ imageId: string; imageDataUrl: string; filename: string; pageNumber: number }>;
  sourceDocument?: string;
  blockedUrl?: string; // Store the URL that was blocked by CORS
  inputTokens?: number;  // Actual input tokens from AI response
  outputTokens?: number; // Actual output tokens from AI response
}

interface ExtractionPanelProps {
  onNavigate?: (view: ActiveView) => void;
}

const ExtractionPanel = ({ onNavigate }: ExtractionPanelProps) => {
  const [config, setConfig] = useState<ExtractionConfig>({
    provider: "gemini",
    apiKeys: [""], // Support multiple API keys
    model: "",
    documentName: "",
    jsonSchema: "",
    delayBetweenRequests: 2000, // Default 2 seconds
    systemPrompt: "",
    batchSize: 1, // Process one at a time
    delayBetweenBatches: 0, // No batch delays
    useVisionMode: false,
    useLocalQRDetection: true, // Enable by default
    imageQuality: 0.92, // High quality
    imageFormat: 'jpg', // JPG by default
  });
  const [apiKeyInput, setApiKeyInput] = useState<string>(""); // Temp state for adding API keys

  const [inputMode, setInputMode] = useState<InputMode>("upload");
  const [pdfFiles, setPdfFiles] = useState<File[]>([]);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [results, setResults] = useState<ProcessingResult[]>([]);
  const [validationError, setValidationError] = useState<string>("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const isPausedRef = useRef(false);
  const [currentDocIndex, setCurrentDocIndex] = useState(0);
  const [totalDocs, setTotalDocs] = useState(0);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [estimatedTimeRemaining, setEstimatedTimeRemaining] = useState<string>("");
  const [expandedResults, setExpandedResults] = useState<Set<number>>(new Set());
  const [queueStatus, setQueueStatus] = useState<string>("");
  const [currentPhase, setCurrentPhase] = useState<string>("");
  const [phaseProgress, setPhaseProgress] = useState<number>(0);
  const [overallDocProgress, setOverallDocProgress] = useState<number>(0);
  const [useCustomModel, setUseCustomModel] = useState(false);
  const [showSchemaPreview, setShowSchemaPreview] = useState(false);
  const [normalizedSchemaPreview, setNormalizedSchemaPreview] = useState<string>("");
  const [schemaValidationErrors, setSchemaValidationErrors] = useState<string[]>([]);
  const [schemaValidationWarnings, setSchemaValidationWarnings] = useState<string[]>([]);
  const [showSchemaBuilder, setShowSchemaBuilder] = useState(false);
  const [currentTrackingId, setCurrentTrackingId] = useState<string | null>(null);
  const [rateLimitConfig, setRateLimitConfig] = useState<RateLimitConfig>(loadRateLimitConfig);
  const [showRateLimiter, setShowRateLimiter] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  // Cost tracking
  const { estimateCost, startTracking, updateTracking, completeTracking, summary } = useCostTracker();

  // Refs for unmount state save (avoids stale closures)
  const resultsRef = useRef<ProcessingResult[]>([]);
  const configRef = useRef(config);
  const isProcessingRef = useRef(false);

  useEffect(() => { resultsRef.current = results; }, [results]);
  useEffect(() => { configRef.current = config; }, [config]);
  useEffect(() => { isProcessingRef.current = isProcessing; }, [isProcessing]);

  // Warn before closing tab/refreshing during extraction
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isProcessingRef.current) {
        e.preventDefault();
        e.returnValue = "An extraction is running. Are you sure you want to leave?";
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // Save state on unmount (even during processing)
  useEffect(() => {
    return () => {
      if (resultsRef.current.length > 0) {
        const stateToSave: CurrentExtractionState = {
          timestamp: Date.now(),
          config: {
            apiProvider: configRef.current.provider,
            model: configRef.current.model,
            jsonSchema: configRef.current.jsonSchema,
            documentName: configRef.current.documentName,
            extractImages: false,
            imageExtractionPrompt: "",
          },
          results: resultsRef.current,
          isRunning: isProcessingRef.current,
        };
        saveSessionState(stateToSave);
      }
    };
  }, []);

  // Auto-restore previous state on mount (only within same session, not across app restarts)
  useEffect(() => {
    const savedState = loadSessionState();
    if (savedState && savedState.results.length > 0) {
      // Restore configuration - map fields correctly from saved state
      if (savedState.config.documentName) {
        setConfig(prev => ({
          ...prev,
          // Note: Don't restore API keys for security - user will need to re-enter
          provider: (savedState.config.apiProvider || prev.provider) as LLMProvider,
          model: savedState.config.model || prev.model,
          jsonSchema: savedState.config.jsonSchema || prev.jsonSchema,
          documentName: savedState.config.documentName || prev.documentName,
        }));
      }

      // Restore results
      setResults(savedState.results);

      // Show notification
      toast.info(`Restored previous extraction: ${savedState.results.length} documents`, {
        description: "Your previous work has been recovered",
        duration: 5000,
      });
    }
  }, []); // Run only on mount

  // Auto-save current state whenever results change (to session storage for tab switches)
  useEffect(() => {
    if (results.length > 0) {
      const stateToSave: CurrentExtractionState = {
        timestamp: Date.now(),
        config: {
          // Note: Don't save API keys for security
          apiProvider: config.provider,
          model: config.model,
          jsonSchema: config.jsonSchema,
          documentName: config.documentName,
          extractImages: false,
          imageExtractionPrompt: "",
        },
        results: results,
        isRunning: isProcessing,
      };
      saveSessionState(stateToSave);
    }
  }, [results, isProcessing, config]);

  // Calculate cost estimate based on current configuration
  const costEstimate = useMemo(() => {
    const documentCount = inputMode === "upload" ? pdfFiles.length : 0;
    if (!config.model || documentCount === 0) return null;
    
    const schemaLength = config.jsonSchema.length;
    const avgContentLength = 5000; // Approximate average content per document
    const avgPagesPerDoc = config.useVisionMode ? 3 : 1; // Estimate for vision mode
    
    return estimateCost(
      config.model,
      config.provider,
      documentCount,
      avgContentLength,
      schemaLength,
      config.useVisionMode,
      avgPagesPerDoc
    );
  }, [config.model, config.provider, config.jsonSchema, config.useVisionMode, pdfFiles.length, inputMode, estimateCost]);

  // Detect schema format (JSON or Python dict)
  const schemaFormat = useMemo(() => {
    if (!config.jsonSchema.trim()) return null;
    return detectSchemaFormat(config.jsonSchema);
  }, [config.jsonSchema]);

  const validateConfig = (): boolean => {
    if (config.apiKeys.length === 0 || config.apiKeys.every(key => !key.trim())) {
      setValidationError("At least one API Key is required");
      return false;
    }
    if ((config.provider === "gemini" || config.provider === "openai" || config.provider === "anthropic") && !config.model) {
      setValidationError("Model name is required for selected provider");
      return false;
    }
    if (!config.documentName) {
      setValidationError("Document name is required");
      return false;
    }
    if (config.delayBetweenRequests < 0) {
      setValidationError("Delay cannot be negative");
      return false;
    }
    if (!config.jsonSchema) {
      setValidationError("Schema is required");
      return false;
    }
    const schemaValidation = parseSchemaInput(config.jsonSchema);
    if (!schemaValidation.isValid) {
      setValidationError(
        `Invalid schema format: ${schemaValidation.error}. Supports both JSON and Python dict syntax.`
      );
      return false;
    }
    if (inputMode === "upload" && pdfFiles.length === 0) {
      setValidationError("Please upload at least one PDF file");
      return false;
    }
    if (inputMode === "csv" && !csvFile) {
      setValidationError("Please upload a CSV file");
      return false;
    }
    setValidationError("");
    return true;
  };

  const handleStartExtraction = async () => {
    if (!validateConfig()) {
      return;
    }

    const controller = new AbortController();
    const docCount = inputMode === "upload" ? pdfFiles.length : 0; // Will be updated from CSV
    
    setAbortController(controller);
    setIsProcessing(true);
    setIsPaused(false);
    isPausedRef.current = false;
    setResults([]);
    setCurrentDocIndex(0);
    setTotalDocs(docCount);
    setQueueStatus("Initializing...");
    setStartTime(Date.now());
    setEstimatedTimeRemaining("Calculating...");

    // Start cost tracking
    let trackingId: string | null = null;
    if (costEstimate) {
      trackingId = startTracking(
        config.provider,
        config.model,
        config.documentName,
        docCount,
        costEstimate.inputTokens,
        costEstimate.outputTokens
      );
      setCurrentTrackingId(trackingId);
    }

    try {
      const extractedResults = await processDocuments({
        config,
        inputMode,
        pdfFiles,
        csvFile,
        signal: controller.signal,
        isPausedRef,
        onProgress: (result, index, total, status, isComplete, progressInfo) => {
          // Only add to results when document processing is complete
          if (isComplete) {
            setResults((prev) => [...prev, result]);
          }
          setCurrentDocIndex(index + 1);
          setTotalDocs(total);
          setQueueStatus(status);

          // Update detailed progress
          if (progressInfo) {
            setCurrentPhase(progressInfo.phase);
            setPhaseProgress(progressInfo.phaseProgress);
            setOverallDocProgress(progressInfo.overallProgress);
          }
        },
      });

      if (!controller.signal.aborted) {
        // Save to history
        const successCount = extractedResults.filter(r => r.status === "SUCCESS").length;
        const errorCount = extractedResults.filter(r => r.status === "ERROR").length;
        const corsBlockedCount = extractedResults.filter(r => r.status === "CORS_BLOCKED").length;

        // Sum actual token counts captured from AI responses
        const totalActualInputTokens = extractedResults.reduce((sum, r) => sum + (r.inputTokens ?? 0), 0);
        const totalActualOutputTokens = extractedResults.reduce((sum, r) => sum + (r.outputTokens ?? 0), 0);
        const hasActualTokens = totalActualInputTokens > 0 || totalActualOutputTokens > 0;

        // Update cost tracker with actual tokens so summary reflects real usage
        if (trackingId && hasActualTokens) {
          updateTracking(trackingId, {
            inputTokens: totalActualInputTokens,
            outputTokens: totalActualOutputTokens,
          });
        }

        // Build cost info — for CSV/Excel mode costEstimate is null, so compute post-hoc
        let finalCostInfo: { estimatedCost: number; actualCost?: number; inputTokens: number; outputTokens: number } | undefined;
        if (costEstimate) {
          finalCostInfo = {
            estimatedCost: costEstimate.estimatedCost,
            actualCost: hasActualTokens ? summary.totalCost : undefined,
            inputTokens: hasActualTokens ? totalActualInputTokens : summary.totalInputTokens,
            outputTokens: hasActualTokens ? totalActualOutputTokens : summary.totalOutputTokens,
          };
        } else if (extractedResults.length > 0) {
          // CSV/Excel mode: use actual tokens if available, else estimate from doc count
          if (hasActualTokens) {
            const { calculateCost: calcCost } = await import("@/lib/modelPricing");
            const actualCost = calcCost(config.model, totalActualInputTokens, totalActualOutputTokens, 0);
            finalCostInfo = {
              estimatedCost: actualCost,
              actualCost,
              inputTokens: totalActualInputTokens,
              outputTokens: totalActualOutputTokens,
            };
          } else {
            const postHocEstimate = estimateCost(
              config.model,
              config.provider,
              extractedResults.length,
              5000,
              config.jsonSchema.length,
              config.useVisionMode,
              config.useVisionMode ? 3 : 1
            );
            if (postHocEstimate) {
              finalCostInfo = {
                estimatedCost: postHocEstimate.estimatedCost,
                inputTokens: postHocEstimate.inputTokens,
                outputTokens: postHocEstimate.outputTokens,
              };
            }
          }
        }

        const historyRun: ExtractionRun = {
          id: createRunId(),
          timestamp: Date.now(),
          documentName: config.documentName,
          provider: config.provider,
          model: config.model,
          totalDocuments: extractedResults.length,
          successCount,
          errorCount,
          corsBlockedCount,
          results: extractedResults,
          config: {
            // Note: Don't save API keys for security
            apiProvider: config.provider,
            model: config.model,
            jsonSchema: config.jsonSchema,
            documentName: config.documentName,
            extractImages: false,
            imageExtractionPrompt: "",
          },
          costInfo: finalCostInfo,
        };

        saveToHistory(historyRun);

        // Complete tracking with success
        if (trackingId) {
          completeTracking(trackingId, undefined, undefined, true);
        }

        // For CSV/Excel mode, register a tracking record so Cost Dashboard picks it up
        if (!trackingId && finalCostInfo) {
          const csvTrackingId = startTracking(
            config.provider,
            config.model,
            config.documentName,
            extractedResults.length,
            finalCostInfo.inputTokens,
            finalCostInfo.outputTokens
          );
          // If we have actual tokens, update before completing so the record is accurate
          if (hasActualTokens) {
            updateTracking(csvTrackingId, {
              inputTokens: totalActualInputTokens,
              outputTokens: totalActualOutputTokens,
            });
          }
          completeTracking(csvTrackingId, undefined, undefined, true);
        }
        toast.success(`Processing complete! ${extractedResults.length} documents processed.`);
      }
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        if (trackingId) {
          completeTracking(trackingId, undefined, undefined, false);
        }
        toast.info("Extraction cancelled");
      } else {
        if (trackingId) {
          completeTracking(trackingId, undefined, undefined, false);
        }
        toast.error("Processing failed: " + (error as Error).message);
      }
    } finally {
      setIsProcessing(false);
      setIsPaused(false);
      isPausedRef.current = false;
      setAbortController(null);
      setStartTime(null);
      setEstimatedTimeRemaining("");
      setQueueStatus("");
      setCurrentTrackingId(null);
    }
  };

  const handleCancelExtraction = () => {
    if (abortController) {
      abortController.abort();
      setIsProcessing(false);
      setIsPaused(false);
      isPausedRef.current = false;
      setAbortController(null);
      toast.info("Extraction cancelled");
    }
  };

  const handlePauseExtraction = () => {
    const newPausedState = !isPaused;
    setIsPaused(newPausedState);
    isPausedRef.current = newPausedState;
    toast.info(newPausedState ? "Extraction paused" : "Resuming extraction...");
  };

  // Calculate estimated time remaining
  useEffect(() => {
    if (isProcessing && startTime && currentDocIndex > 0 && totalDocs > 0) {
      const elapsed = Date.now() - startTime;
      const avgTimePerDoc = elapsed / currentDocIndex;
      const remaining = (totalDocs - currentDocIndex) * avgTimePerDoc;
      
      const minutes = Math.floor(remaining / 60000);
      const seconds = Math.floor((remaining % 60000) / 1000);
      
      if (minutes > 0) {
        setEstimatedTimeRemaining(`${minutes}m ${seconds}s`);
      } else {
        setEstimatedTimeRemaining(`${seconds}s`);
      }
    }
  }, [currentDocIndex, totalDocs, startTime, isProcessing]);

  const toggleResultExpansion = (index: number) => {
    setExpandedResults((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
  };

  // Handle provider change - reset model and custom model state
  const handleProviderChange = (value: LLMProvider) => {
    setConfig({ ...config, provider: value, model: "" });
    setUseCustomModel(false);
  };

  // Handle model selection from dropdown
  const handleModelSelect = (value: string) => {
    if (value === "custom") {
      setUseCustomModel(true);
      setConfig({ ...config, model: "" });
    } else {
      setUseCustomModel(false);
      setConfig({ ...config, model: value });
    }
  };

  // Validate schema for OpenAI strict mode
  const handleValidateSchema = () => {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!config.jsonSchema.trim()) {
      errors.push("Schema is empty");
      setSchemaValidationErrors(errors);
      setSchemaValidationWarnings([]);
      setNormalizedSchemaPreview("");
      setShowSchemaPreview(true);
      return;
    }

    const parsed = parseSchemaInput(config.jsonSchema);
    if (!parsed.isValid) {
      errors.push(`Parse error: ${parsed.error}`);
      setSchemaValidationErrors(errors);
      setSchemaValidationWarnings([]);
      setNormalizedSchemaPreview("");
      setShowSchemaPreview(true);
      return;
    }

    const schema = parsed.schema;

    // Check for issues that will be auto-fixed
    const checkObject = (obj: any, path: string = "root") => {
      if (!obj || typeof obj !== "object") return;

      if (obj.properties || obj.type === "object") {
        if (!obj.additionalProperties) {
          warnings.push(`${path}: "additionalProperties: false" will be added`);
        }
        if (obj.properties) {
          const allKeys = Object.keys(obj.properties);
          const existingRequired = obj.required || [];
          const missingRequired = allKeys.filter(k => !existingRequired.includes(k));
          if (missingRequired.length > 0) {
            warnings.push(`${path}: Properties [${missingRequired.join(", ")}] will be added to "required"`);
          }
          // Recurse into properties
          Object.entries(obj.properties).forEach(([key, value]) => {
            checkObject(value, `${path}.${key}`);
          });
        }
      }

      if (obj.items) {
        checkObject(obj.items, `${path}.items`);
      }
      if (obj.anyOf) {
        obj.anyOf.forEach((item: any, i: number) => checkObject(item, `${path}.anyOf[${i}]`));
      }
      if (obj.oneOf) {
        obj.oneOf.forEach((item: any, i: number) => checkObject(item, `${path}.oneOf[${i}]`));
      }
    };

    checkObject(schema);

    // Normalize and pretty-print
    const normalized = normalizeSchemaForOpenAIStrict(schema);
    setNormalizedSchemaPreview(JSON.stringify(normalized, null, 2));
    setSchemaValidationErrors(errors);
    setSchemaValidationWarnings(warnings);
    setShowSchemaPreview(true);
  };

  const copyNormalizedSchema = () => {
    navigator.clipboard.writeText(normalizedSchemaPreview);
    toast.success("Normalized schema copied to clipboard");
  };

  // Clean schema by fixing common formatting issues
  const handleCleanSchema = () => {
    if (!config.jsonSchema.trim()) {
      toast.error("Schema is empty");
      return;
    }

    const result = cleanJSONSchema(config.jsonSchema);

    if (result.wasModified) {
      setConfig({ ...config, jsonSchema: result.cleanedSchema });

      // Show what was fixed
      if (result.issues.length > 0) {
        const issuesList = result.issues.map((issue, i) => `${i + 1}. ${issue}`).join('\n');
        toast.success(`Schema cleaned successfully!\n\nFixed issues:\n${issuesList}`, {
          duration: 5000,
        });
      } else {
        toast.success("Schema cleaned and formatted");
      }
    } else {
      toast.info("Schema is already clean - no changes needed");
    }
  };

  const handleDownloadJSON = () => {
    if (results.length === 0) {
      toast.error("No results to export");
      return;
    }

    const jsonData = results.map(result => ({
      documentName: result.documentName,
      record_id: result.record_id || "",
      reraNo: result.reraNo || "",
      xidReraNo: result.xidReraNo,
      status: result.status,
      extractedData: result.extractedData,
      extractedImages: result.extractedImages?.map(img => ({
        imageId: img.imageId,
        pageNumber: img.pageNumber,
        filename: img.filename,
      })),
      sourceDocument: result.sourceDocument,
      error: result.error,
    }));

    const blob = new Blob([JSON.stringify(jsonData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${config.documentName || "extraction"}_results.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("JSON file downloaded successfully");
  };

  const handleDownloadAllImages = async () => {
    // Collect all images from all results
    const allImages = results.flatMap((result) =>
      result.extractedImages?.map((img) => ({
        filename: img.filename,
        imageDataUrl: img.imageDataUrl,
      })) || []
    );

    if (allImages.length === 0) {
      toast.error("No images to download");
      return;
    }

    try {
      await downloadAllImagesAsZip(allImages, `${config.documentName || "extraction"}_images.zip`);
      toast.success(`Downloaded ${allImages.length} images as ZIP file`);
    } catch (error) {
      toast.error("Failed to download images");
      logger.error(`Images ZIP download failed`, { error: (error as Error).message });
    }
  };

  // Recursive helper to flatten any value for CSV output
  const applyTemplate = (templateId: string) => {
    if (templateId === "custom") {
      setSelectedTemplateId(null);
      setConfig(prev => ({ ...prev, documentName: "", jsonSchema: "" }));
      return;
    }
    const template = SCHEMA_TEMPLATES.find(t => t.id === templateId);
    if (!template) return;
    setSelectedTemplateId(templateId);
    setConfig(prev => ({
      ...prev,
      documentName: template.name,
      jsonSchema: JSON.stringify(template.schema, null, 2),
      useLocalQRDetection: template.outputConfig.useLocalQRDetection,
      useVisionMode: template.outputConfig.useVisionMode,
      ...(template.outputConfig.systemPrompt ? { systemPrompt: template.outputConfig.systemPrompt } : {}),
    }));
    if (validationError === "Document name is required") {
      setValidationError("");
    }
  };

  const flattenValue = (val: any, depth = 0, arraySep = "\n"): string => {
    if (val === null || val === undefined) return "";
    if (typeof val !== "object") return String(val);

    if (Array.isArray(val)) {
      return val.map(item => flattenValue(item, depth, arraySep)).join(arraySep);
    }

    // Object - recursively flatten with key: value format
    return Object.entries(val)
      .map(([k, v]) => `${k}: ${flattenValue(v, depth + 1, arraySep)}`)
      .join("; ");
  };

  const handleDownloadCSV = () => {
    if (results.length === 0) {
      toast.error("No results to export");
      return;
    }

    // Determine column order and array separator from the active template (if any)
    const activeTemplate = selectedTemplateId
      ? SCHEMA_TEMPLATES.find(t => t.id === selectedTemplateId)
      : null;
    const arraySep = activeTemplate?.outputConfig.csvArraySeparator ?? "\n";

    let columnKeys: string[];
    if (activeTemplate && activeTemplate.outputConfig.csvColumns.length > 0) {
      // Use template-defined column order; union any extra keys from results at the end
      const templateCols = activeTemplate.outputConfig.csvColumns;
      const extraKeys = new Set<string>();
      results.forEach(result => {
        if (result.extractedData) {
          Object.keys(result.extractedData).forEach(key => {
            if (!templateCols.includes(key)) extraKeys.add(key);
          });
        }
      });
      columnKeys = [...templateCols, ...Array.from(extraKeys)];
    } else {
      // Custom / no template: auto-derive from results (original behaviour)
      const schemaKeys = new Set<string>();
      results.forEach(result => {
        if (result.extractedData) {
          Object.keys(result.extractedData).forEach(key => schemaKeys.add(key));
        }
      });
      columnKeys = Array.from(schemaKeys);
    }

    // Build CSV headers (add "Source Document" and "Extracted Images" columns)
    const headers = ["Doc Name", "XID", "Rera No", "Source Document", "Status", ...columnKeys, "Extracted Images"];

    // Build CSV rows
    const rows = results.map((result) => {
      const row = [
        result.documentName,
        result.record_id || "",
        result.reraNo || "",
        result.sourceDocument || "",
        result.status,
      ];

      columnKeys.forEach((key, idx) => {
        if (result.status === "ERROR" && idx === 0) {
          row.push(result.error || "Unknown error");
        } else if (result.extractedData && result.extractedData[key] !== undefined) {
          row.push(flattenValue(result.extractedData[key], 0, arraySep));
        } else {
          row.push("");
        }
      });
      
      // Add extracted image filenames (for reference to zip download)
      if (result.extractedImages && result.extractedImages.length > 0) {
        const imageFilenames = result.extractedImages
          .map((img) => img.filename)
          .join("\n");
        row.push(imageFilenames);
      } else {
        row.push("");
      }

      return row;
    });

    // Convert to CSV string with proper quoting
    const csvContent = [
      headers.map((h) => `"${h}"`).join(","),
      ...rows.map((row) =>
        row
          .map((cell) => {
            const stringCell = String(cell);
            // Escape quotes and wrap in quotes if contains special chars
            if (stringCell.includes('"') || stringCell.includes(",") || stringCell.includes("\n")) {
              return `"${stringCell.replace(/"/g, '""')}"`;
            }
            return `"${stringCell}"`;
          })
          .join(",")
      ),
    ].join("\n");

    // Download
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `extraction_results_${Date.now()}.csv`);
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Downloaded ${results.length} rows as CSV file`);
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <h1 className="text-3xl font-bold text-foreground">LLM Data Extraction Panel</h1>
            <p className="text-muted-foreground">
              Extract structured data from documents using AI with customizable schemas
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="gap-2" onClick={() => onNavigate?.("ai-comparison")}>
              <GitCompareArrows className="h-4 w-4" />
              AI Compare
            </Button>
            <Button variant="outline" className="gap-2" onClick={() => onNavigate?.("cost-dashboard")}>
              <BarChart3 className="h-4 w-4" />
              Cost Dashboard
              {summary.totalCost > 0 && (
                <Badge variant="secondary" className="ml-1">
                  {formatCost(summary.totalCost)}
                </Badge>
              )}
            </Button>
          </div>
        </div>

        {/* LLM Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              LLM Configuration
            </CardTitle>
            <CardDescription>Configure your AI provider and model settings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="provider">Provider *</Label>
                <Select
                  value={config.provider}
                  onValueChange={handleProviderChange}
                >
                  <SelectTrigger id="provider">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gemini">Gemini (Google)</SelectItem>
                    <SelectItem value="openai">OpenAI</SelectItem>
                    <SelectItem value="anthropic">Claude (Anthropic)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="apiKey">API Keys * (Multiple for failover)</Label>
                <div className="space-y-2">
                  <div className="relative">
                    <Input
                      id="apiKey"
                      type={showApiKey ? "text" : "password"}
                      placeholder="Enter API key and press Add"
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && apiKeyInput.trim()) {
                          const input = apiKeyInput.trim();
                          if (input.startsWith("sk-ant-") && input.includes(" : ")) {
                            const [key, model] = input.split(" : ").map(s => s.trim());
                            setConfig({ ...config, provider: "anthropic", model, apiKeys: [...config.apiKeys, key] });
                            setUseCustomModel(true);
                          } else {
                            setConfig({ ...config, apiKeys: [...config.apiKeys, input] });
                          }
                          setApiKeyInput("");
                        }
                      }}
                      className="pr-24"
                    />
                    <div className="absolute right-0 top-0 h-full flex items-center gap-1 pr-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2"
                        onClick={() => {
                          if (apiKeyInput.trim()) {
                            const input = apiKeyInput.trim();
                            if (input.startsWith("sk-ant-") && input.includes(" : ")) {
                              const [key, model] = input.split(" : ").map(s => s.trim());
                              setConfig({ ...config, provider: "anthropic", model, apiKeys: [...config.apiKeys, key] });
                              setUseCustomModel(true);
                            } else {
                              setConfig({ ...config, apiKeys: [...config.apiKeys, input] });
                            }
                            setApiKeyInput("");
                          }
                        }}
                      >
                        Add
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 hover:bg-transparent"
                        onClick={() => setShowApiKey(!showApiKey)}
                      >
                        {showApiKey ? (
                          <EyeOff className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <Eye className="h-4 w-4 text-muted-foreground" />
                        )}
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {config.apiKeys.filter(k => k.trim()).map((key, idx) => (
                      <div key={idx} className="flex items-center gap-1 bg-muted px-2 py-1 rounded text-sm">
                        <span className="font-mono">
                          {showApiKey ? key : '•'.repeat(Math.min(key.length, 20))}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-5 w-5 p-0 hover:bg-destructive hover:text-destructive-foreground"
                          onClick={() => {
                            const newKeys = [...config.apiKeys];
                            newKeys.splice(idx, 1);
                            setConfig({ ...config, apiKeys: newKeys });
                          }}
                        >
                          ×
                        </Button>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Add multiple keys for automatic failover on quota limits. Keys will be rotated if one fails.
                  </p>
                </div>
              </div>

              {(config.provider === "gemini" || config.provider === "openai" || config.provider === "anthropic") && (
                <div className="space-y-2">
                  <Label htmlFor="model">Model Name *</Label>
                  {!useCustomModel && PROVIDER_MODELS[config.provider]?.length > 0 ? (
                    <div className="space-y-2">
                      <Select
                        value={config.model || ""}
                        onValueChange={handleModelSelect}
                      >
                        <SelectTrigger id="model">
                          <SelectValue placeholder="Select a model..." />
                        </SelectTrigger>
                        <SelectContent className="max-h-[300px]">
                          {PROVIDER_MODELS[config.provider].map((model) => (
                            <SelectItem key={model.value} value={model.value}>
                              <div className="flex flex-col items-start">
                                <span className="font-medium">{model.label}</span>
                                {model.notes && (
                                  <span className="text-xs text-muted-foreground">{model.notes}</span>
                                )}
                              </div>
                            </SelectItem>
                          ))}
                          <SelectItem value="custom">Custom (type manually)</SelectItem>
                        </SelectContent>
                      </Select>
                      {config.model && !useCustomModel && (
                        <div className="text-xs text-muted-foreground bg-muted/50 rounded p-2">
                          {(() => {
                            const selectedModel = PROVIDER_MODELS[config.provider]?.find(m => m.value === config.model);
                            if (selectedModel) {
                              return (
                                <div className="flex flex-wrap gap-2">
                                  <span className="font-mono text-primary">{selectedModel.value}</span>
                                  {selectedModel.family && <span>• {selectedModel.family}</span>}
                                  {selectedModel.modality && <span>• {selectedModel.modality}</span>}
                                </div>
                              );
                            }
                            return null;
                          })()}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Input
                        id="model"
                        placeholder={config.provider === "gemini"
                          ? "e.g., gemini-2.5-flash"
                          : config.provider === "anthropic"
                          ? "e.g., claude-sonnet-4-5"
                          : "e.g., gpt-5.2"}
                        value={config.model}
                        onChange={(e) => setConfig({ ...config, model: e.target.value })}
                      />
                      {useCustomModel && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setUseCustomModel(false);
                            setConfig({ ...config, model: "" });
                          }}
                        >
                          ← Back to preset models
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label>Document Type</Label>
                <Select
                  value={selectedTemplateId ?? "custom"}
                  onValueChange={applyTemplate}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a template or use custom…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="custom">Custom (manual entry)</SelectItem>
                    {SCHEMA_TEMPLATES.filter(t => t.id !== "custom-blank").map(t => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="docName">Document Name *</Label>
                <Input
                  id="docName"
                  placeholder="e.g., Lease Agreement"
                  value={config.documentName}
                  onChange={(e) => {
                    setConfig({ ...config, documentName: e.target.value });
                    if (validationError === "Document name is required" && e.target.value.trim()) {
                      setValidationError("");
                    }
                  }}
                  className={validationError === "Document name is required" ? "border-destructive" : ""}
                />
                {validationError === "Document name is required" && (
                  <p className="text-xs text-destructive">Please enter a document name</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="delay">Delay Between Requests (seconds) *</Label>
                <Input
                  id="delay"
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="e.g., 2"
                  value={config.delayBetweenRequests / 1000}
                  onChange={(e) => setConfig({ ...config, delayBetweenRequests: parseFloat(e.target.value) * 1000 || 0 })}
                />
                <p className="text-xs text-muted-foreground">
                  Time to wait between API calls to avoid rate limits. Recommended: 2-5 seconds.
                </p>
              </div>

              <div className="space-y-2 md:col-span-2">
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="visionMode"
                    checked={config.useVisionMode}
                    onChange={(e) => setConfig({ ...config, useVisionMode: e.target.checked })}
                    className="rounded border-border"
                  />
                  <Label htmlFor="visionMode" className="cursor-pointer">
                    Use Vision Mode (for scanned/image-based PDFs)
                  </Label>
                </div>
                <p className="text-xs text-muted-foreground">
                  Enable this for scanned documents or image-based PDFs. Converts pages to images and uses vision-capable models for OCR and extraction. Works with Gemini and OpenAI vision models.
                </p>
              </div>

              <div className="space-y-2 md:col-span-2">
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="localQRDetection"
                    checked={config.useLocalQRDetection}
                    onChange={(e) => setConfig({ ...config, useLocalQRDetection: e.target.checked })}
                    className="rounded border-border"
                  />
                  <Label htmlFor="localQRDetection" className="cursor-pointer">
                    Use Local QR Code Detection
                  </Label>
                </div>
                <p className="text-xs text-muted-foreground">
                  Detect QR codes locally using jsQR library instead of LLM vision. Faster, more accurate, and saves API costs by excluding QR properties from schema when QR codes are found.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="imageFormat">Extracted Image Format</Label>
                <Select
                  value={config.imageFormat}
                  onValueChange={(value: 'png' | 'jpg') => setConfig({ ...config, imageFormat: value })}
                >
                  <SelectTrigger id="imageFormat">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="jpg">JPEG (.jpg)</SelectItem>
                    <SelectItem value="png">PNG (.png)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Format for extracted bounding box images. JPEG is smaller but lossy, PNG is lossless but larger.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="imageQuality">Image Quality: {Math.round(config.imageQuality * 100)}%</Label>
                <input
                  type="range"
                  id="imageQuality"
                  min="0.1"
                  max="1.0"
                  step="0.01"
                  value={config.imageQuality}
                  onChange={(e) => setConfig({ ...config, imageQuality: parseFloat(e.target.value) })}
                  className="w-full"
                />
                <p className="text-xs text-muted-foreground">
                  Quality of extracted images. Higher quality = larger file sizes. Recommended: 85-95%.
                </p>
              </div>

              {/* Rate Limiter Settings */}
              <div className="md:col-span-2 border rounded-lg p-4 bg-muted/30">
                <Collapsible open={showRateLimiter} onOpenChange={setShowRateLimiter}>
                  <CollapsibleTrigger asChild>
                    <div className="flex items-center justify-between cursor-pointer">
                      <div className="flex items-center gap-2">
                        <Timer className="h-4 w-4 text-primary" />
                        <Label className="cursor-pointer font-medium">Rate Limiter Settings</Label>
                        {rateLimitConfig.enabled && (
                          <Badge variant="secondary" className="text-xs">
                            <Zap className="h-3 w-3 mr-1" />
                            Active
                          </Badge>
                        )}
                      </div>
                      {showRateLimiter ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </div>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-4 space-y-4">
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="rateLimitEnabled"
                        checked={rateLimitConfig.enabled}
                        onChange={(e) => {
                          const newConfig = { ...rateLimitConfig, enabled: e.target.checked };
                          setRateLimitConfig(newConfig);
                          saveRateLimitConfig(newConfig);
                        }}
                        className="rounded border-border"
                      />
                      <Label htmlFor="rateLimitEnabled" className="cursor-pointer">
                        Enable Rate Limiting
                      </Label>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Automatically throttle API requests to prevent quota exceeded errors. Works alongside the delay setting above.
                    </p>

                    {rateLimitConfig.enabled && (
                      <div className="grid gap-4 md:grid-cols-2 pt-2 border-t">
                        <div className="space-y-2">
                          <Label htmlFor="requestsPerMinute">Requests Per Minute</Label>
                          <Input
                            id="requestsPerMinute"
                            type="number"
                            min="1"
                            max="100"
                            value={rateLimitConfig.requestsPerMinute}
                            onChange={(e) => {
                              const newConfig = { ...rateLimitConfig, requestsPerMinute: parseInt(e.target.value) || 10 };
                              setRateLimitConfig(newConfig);
                              saveRateLimitConfig(newConfig);
                            }}
                          />
                          <p className="text-xs text-muted-foreground">
                            Max API calls allowed per minute
                          </p>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="rateLimitDelay">Min Delay Between Requests (ms)</Label>
                          <Input
                            id="rateLimitDelay"
                            type="number"
                            min="0"
                            step="100"
                            value={rateLimitConfig.delayBetweenRequests}
                            onChange={(e) => {
                              const newConfig = { ...rateLimitConfig, delayBetweenRequests: parseInt(e.target.value) || 1000 };
                              setRateLimitConfig(newConfig);
                              saveRateLimitConfig(newConfig);
                            }}
                          />
                          <p className="text-xs text-muted-foreground">
                            Enforced delay between each request
                          </p>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="maxRetries">Max Retries</Label>
                          <Input
                            id="maxRetries"
                            type="number"
                            min="0"
                            max="10"
                            value={rateLimitConfig.maxRetries}
                            onChange={(e) => {
                              const newConfig = { ...rateLimitConfig, maxRetries: parseInt(e.target.value) || 3 };
                              setRateLimitConfig(newConfig);
                              saveRateLimitConfig(newConfig);
                            }}
                          />
                          <p className="text-xs text-muted-foreground">
                            Retry attempts on rate limit errors
                          </p>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="retryDelayBase">Retry Base Delay (ms)</Label>
                          <Input
                            id="retryDelayBase"
                            type="number"
                            min="500"
                            step="500"
                            value={rateLimitConfig.retryDelayBase}
                            onChange={(e) => {
                              const newConfig = { ...rateLimitConfig, retryDelayBase: parseInt(e.target.value) || 2000 };
                              setRateLimitConfig(newConfig);
                              saveRateLimitConfig(newConfig);
                            }}
                          />
                          <p className="text-xs text-muted-foreground">
                            Base delay for exponential backoff
                          </p>
                        </div>
                      </div>
                    )}

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setRateLimitConfig(DEFAULT_RATE_LIMIT_CONFIG);
                        saveRateLimitConfig(DEFAULT_RATE_LIMIT_CONFIG);
                      }}
                    >
                      Reset to Defaults
                    </Button>
                  </CollapsibleContent>
                </Collapsible>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Schema Configuration */}
        <Card>
          <CardHeader>
            <CardTitle>Extraction Schema & Prompt</CardTitle>
            <CardDescription>Define the structure and instructions for data extraction</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Label htmlFor="jsonSchema">Schema (JSON or Python Dict) *</Label>
                  {schemaFormat && (
                    schemaFormat.type === 'json' ? (
                      <Badge variant="outline" className="text-xs flex items-center gap-1">
                        <FileJson className="h-3 w-3" />
                        JSON
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs flex items-center gap-1 bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-800">
                        <FileCode className="h-3 w-3" />
                        Python Dict
                        {schemaFormat.variableName && (
                          <span className="text-muted-foreground ml-1">({schemaFormat.variableName})</span>
                        )}
                      </Badge>
                    )
                  )}
                </div>
                <div className="flex gap-2 flex-wrap">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowSchemaBuilder(true)}
                  >
                    <Wrench className="h-4 w-4 mr-1" />
                    Schema Builder
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCleanSchema}
                    disabled={!config.jsonSchema.trim()}
                    title="Fix trailing commas, comments, and formatting issues"
                  >
                    <Sparkles className="h-4 w-4 mr-1" />
                    Clean Schema
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleValidateSchema}
                    disabled={!config.jsonSchema.trim()}
                  >
                    <CheckCircle2 className="h-4 w-4 mr-1" />
                    Validate Schema
                  </Button>
                </div>
              </div>
              <Textarea
                id="jsonSchema"
                placeholder='{"type": "object", "properties": {...}} or Python dict format with True/False/None'
                className="font-mono text-sm min-h-[150px]"
                value={config.jsonSchema}
                onChange={(e) => setConfig({ ...config, jsonSchema: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Supports both JSON and Python dictionary syntax. Use "Clean Schema" to auto-fix trailing commas, comments, and formatting issues.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="systemPrompt">System/Instruction Prompt (Optional)</Label>
              <Textarea
                id="systemPrompt"
                placeholder="Act as a legal analyst and extract key information..."
                className="min-h-[100px]"
                value={config.systemPrompt}
                onChange={(e) => setConfig({ ...config, systemPrompt: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Document Input */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5" />
              Document Input
            </CardTitle>
            <CardDescription>Upload PDFs or provide a CSV with document links</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-4">
              <Button
                variant={inputMode === "upload" ? "default" : "outline"}
                onClick={() => {
                  setInputMode("upload");
                  setCsvFile(null);
                }}
              >
                PDF Upload
              </Button>
              <Button
                variant={inputMode === "csv" ? "default" : "outline"}
                onClick={() => {
                  setInputMode("csv");
                  setPdfFiles([]);
                }}
              >
                Spreadsheet Links
              </Button>
            </div>

            {inputMode === "upload" ? (
              <div className="space-y-2">
                <Label htmlFor="pdfUpload">Upload PDF Files *</Label>
                <div className="relative">
                  <div className="flex items-center justify-center w-full">
                    <label
                      htmlFor="pdfUpload"
                      className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer bg-muted/50 hover:bg-muted transition-colors border-border hover:border-primary"
                    >
                      <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        <Upload className="w-8 h-8 mb-2 text-muted-foreground" />
                        <p className="mb-2 text-sm text-foreground">
                          <span className="font-semibold">Click to upload</span> or drag and drop
                        </p>
                        <p className="text-xs text-muted-foreground">PDF files (multiple allowed)</p>
                      </div>
                      <Input
                        id="pdfUpload"
                        type="file"
                        accept=".pdf"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files) {
                            setPdfFiles(Array.from(e.target.files));
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
                {pdfFiles.length > 0 && (
                  <div className="flex items-center gap-2 p-2 bg-primary/10 rounded-md">
                    <FileText className="h-4 w-4 text-primary" />
                    <p className="text-sm text-foreground font-medium">{pdfFiles.length} file(s) selected</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="csvUpload">Upload Spreadsheet File (CSV, XLS, XLSX) *</Label>
                <div className="relative">
                  <div className="flex items-center justify-center w-full">
                    <label
                      htmlFor="csvUpload"
                      className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer bg-muted/50 hover:bg-muted transition-colors border-border hover:border-primary"
                    >
                      <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        <Upload className="w-8 h-8 mb-2 text-muted-foreground" />
                        <p className="mb-2 text-sm text-foreground">
                          <span className="font-semibold">Click to upload</span> or drag and drop
                        </p>
                        <p className="text-xs text-muted-foreground">CSV, XLS, or XLSX file with link column (and optional record_id, rera_no columns)</p>
                      </div>
                      <Input
                        id="csvUpload"
                        type="file"
                        accept=".csv,.xls,.xlsx"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files?.[0]) {
                            setCsvFile(e.target.files[0]);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
                {csvFile && (
                  <div className="flex items-center gap-2 p-2 bg-primary/10 rounded-md">
                    <FileText className="h-4 w-4 text-primary" />
                    <p className="text-sm text-foreground font-medium">{csvFile.name}</p>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Cost Estimator */}
        {costEstimate && !isProcessing && (
          <Card className="border-primary/20 bg-primary/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-primary" />
                Estimated Cost
                <Badge variant="outline" className="ml-auto text-xs">
                  {config.model}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Main cost display */}
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-primary">
                  {formatCost(costEstimate.estimatedCost)}
                </span>
                <span className="text-sm text-muted-foreground">
                  ({formatCost(costEstimate.pricePerDocument)}/doc)
                </span>
              </div>

              {/* Token breakdown */}
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-muted-foreground">Input:</span>
                  <span className="font-medium">{formatTokens(costEstimate.inputTokens)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-muted-foreground">Output:</span>
                  <span className="font-medium">{formatTokens(costEstimate.outputTokens)}</span>
                </div>
              </div>

              {/* Documents */}
              <div className="flex items-center gap-1.5 text-sm">
                <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">Documents:</span>
                <span className="font-medium">{pdfFiles.length}</span>
                {config.useVisionMode && (
                  <Badge variant="secondary" className="text-xs ml-2">Vision Mode</Badge>
                )}
              </div>

              {/* Pricing info */}
              <div className="pt-2 border-t text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>Input pricing:</span>
                  <span>${costEstimate.pricing.inputPer1M}/1M tokens</span>
                </div>
                <div className="flex justify-between">
                  <span>Output pricing:</span>
                  <span>${costEstimate.pricing.outputPer1M}/1M tokens</span>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Validation Error */}
        {validationError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{validationError}</AlertDescription>
          </Alert>
        )}

        {/* Progress Tracking */}
        {isProcessing && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Loader2 className="h-5 w-5 animate-spin" />
                Processing Documents
              </CardTitle>
              <CardDescription>
                Document {currentDocIndex} of {totalDocs}
                {estimatedTimeRemaining && ` • Est. time remaining: ${estimatedTimeRemaining}`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Overall Progress */}
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Overall Progress</span>
                  <span>{Math.round((currentDocIndex / totalDocs) * 100)}%</span>
                </div>
                <Progress value={(currentDocIndex / totalDocs) * 100} />
              </div>
              
              {/* Current Document Phase Progress */}
              <div className="space-y-2 p-3 bg-muted/50 rounded-lg">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">Current Document Progress</span>
                  <span>{overallDocProgress}%</span>
                </div>
                <Progress value={overallDocProgress} className="h-2" />
                
                {/* Phase Indicators */}
                <div className="flex gap-2 mt-3">
                  <div className={`flex-1 text-center p-2 rounded text-xs ${currentPhase === 'qr_detection' ? 'bg-primary text-primary-foreground' : currentPhase === 'llm_extraction' || currentPhase === 'image_extraction' || currentPhase === 'complete' ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'}`}>
                    QR Detection
                    {currentPhase === 'qr_detection' && <span className="block">{phaseProgress}%</span>}
                  </div>
                  <div className={`flex-1 text-center p-2 rounded text-xs ${currentPhase === 'llm_extraction' ? 'bg-primary text-primary-foreground' : currentPhase === 'image_extraction' || currentPhase === 'complete' ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'}`}>
                    LLM Extraction
                    {currentPhase === 'llm_extraction' && <span className="block">Processing...</span>}
                  </div>
                  <div className={`flex-1 text-center p-2 rounded text-xs ${currentPhase === 'image_extraction' ? 'bg-primary text-primary-foreground' : currentPhase === 'complete' ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'}`}>
                    Image Extract
                    {currentPhase === 'image_extraction' && <span className="block">{phaseProgress}%</span>}
                  </div>
                </div>
              </div>
              
              {queueStatus && (
                <p className="text-sm text-muted-foreground">{queueStatus}</p>
              )}
              {isPaused && (
                <p className="text-sm text-warning flex items-center gap-2">
                  <AlertCircle className="h-4 w-4" />
                  Extraction paused
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Action Buttons */}
        <div className="flex gap-4">
          {!isProcessing ? (
            <Button
              size="lg"
              onClick={handleStartExtraction}
              className="flex-1"
            >
              Start Extraction
            </Button>
          ) : (
            <>
              <Button
                size="lg"
                variant="outline"
                onClick={handlePauseExtraction}
                className="flex-1"
              >
                {isPaused ? "Resume" : "Pause"}
              </Button>
              <Button
                size="lg"
                variant="destructive"
                onClick={handleCancelExtraction}
                className="flex-1"
              >
                Cancel
              </Button>
            </>
          )}
          <Button
            size="lg"
            variant="outline"
            onClick={handleDownloadCSV}
            disabled={results.length === 0 || isProcessing}
          >
            <Download className="mr-2 h-4 w-4" />
            CSV
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={handleDownloadAllImages}
            disabled={results.length === 0 || isProcessing || !results.some(r => r.extractedImages && r.extractedImages.length > 0)}
          >
            <Download className="mr-2 h-4 w-4" />
            Images ZIP
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={handleDownloadJSON}
            disabled={results.length === 0 || isProcessing}
          >
            <Download className="mr-2 h-4 w-4" />
            JSON
          </Button>
        </div>

        {/* CORS Blocked URLs Summary */}
        {results.filter((r) => r.status === "CORS_BLOCKED").length > 0 && (
          <Card className="border-warning/50 bg-warning/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-warning">
                <AlertCircle className="h-5 w-5" />
                Cannot Fetch URLs ({results.filter((r) => r.status === "CORS_BLOCKED").length})
              </CardTitle>
              <CardDescription>
                These URLs cannot be fetched automatically. This is typically due to CORS restrictions, but could also be network issues. Download them manually and use file upload mode instead.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {results
                  .filter((r) => r.status === "CORS_BLOCKED")
                  .map((result, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 p-2 bg-background rounded border">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{result.xidReraNo}</p>
                        <p className="text-xs font-mono text-muted-foreground truncate">{result.blockedUrl}</p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => window.open(result.blockedUrl, '_blank')}
                        >
                          <Download className="h-3 w-3" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(result.blockedUrl || '')
                              .then(() => toast.success('URL copied'))
                              .catch(() => toast.error('Failed to copy URL'));
                          }}
                        >
                          Copy
                        </Button>
                      </div>
                    </div>
                  ))}
              </div>
              <Button
                variant="outline"
                className="w-full mt-4"
                onClick={() => {
                  const urls = results
                    .filter((r) => r.status === "CORS_BLOCKED")
                    .map((r) => `${r.xidReraNo}: ${r.blockedUrl}`)
                    .join('\n');
                  navigator.clipboard.writeText(urls)
                    .then(() => toast.success('All CORS-blocked URLs copied to clipboard'))
                    .catch(() => toast.error('Failed to copy URLs'));
                }}
              >
                Copy All URLs
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Results Preview */}
        {results.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Processing Results</CardTitle>
              <CardDescription>
                {results.filter((r) => r.status === "SUCCESS").length} successful,{" "}
                {results.filter((r) => r.status === "ERROR").length} errors,{" "}
                {results.filter((r) => r.status === "CORS_BLOCKED").length} network/CORS blocked
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {results.map((result, idx) => (
                  <Collapsible key={idx} open={expandedResults.has(idx)}>
                    <div
                      className={`rounded-md border ${
                        result.status === "SUCCESS"
                          ? "bg-success/5 border-success/20"
                          : result.status === "CORS_BLOCKED"
                          ? "bg-warning/5 border-warning/20"
                          : "bg-destructive/5 border-destructive/20"
                      }`}
                    >
                      <CollapsibleTrigger
                        onClick={() => toggleResultExpansion(idx)}
                        className="w-full p-3 flex items-center justify-between hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-medium">{result.xidReraNo}</span>
                          <span
                            className={`text-xs px-2 py-1 rounded ${
                              result.status === "SUCCESS"
                                ? "bg-success text-success-foreground"
                                : result.status === "CORS_BLOCKED"
                                ? "bg-warning text-warning-foreground"
                                : "bg-destructive text-destructive-foreground"
                            }`}
                          >
                            {result.status}
                          </span>
                        </div>
                        {expandedResults.has(idx) ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </CollapsibleTrigger>
                       <CollapsibleContent>
                         <div className="px-3 pb-3 pt-2 border-t">
                           {result.status === "CORS_BLOCKED" && result.blockedUrl ? (
                             <div className="space-y-3">
                               <p className="text-sm text-warning font-medium">
                                 Cannot fetch this URL automatically (likely CORS restriction or network issue).
                               </p>
                               <div className="text-xs font-mono bg-muted p-2 rounded break-all">
                                 {result.blockedUrl}
                               </div>
                               <div className="flex gap-2">
                                 <Button
                                   variant="outline"
                                   size="sm"
                                   onClick={() => window.open(result.blockedUrl, '_blank')}
                                 >
                                   <Download className="mr-2 h-3 w-3" />
                                   Open URL to Download
                                 </Button>
                                 <Button
                                   variant="outline"
                                   size="sm"
                                   onClick={(e) => {
                                     e.stopPropagation();
                                     navigator.clipboard.writeText(result.blockedUrl || '')
                                       .then(() => toast.success('URL copied to clipboard'))
                                       .catch(() => toast.error('Failed to copy URL'));
                                   }}
                                 >
                                   Copy URL
                                 </Button>
                               </div>
                               <p className="text-xs text-muted-foreground">
                                 After downloading the PDF manually, you can re-run the extraction with the file upload mode.
                               </p>
                             </div>
                           ) : result.error ? (
                             <p className="text-sm text-destructive">{result.error}</p>
                           ) : (
                             <>
                               <pre className="text-xs bg-muted p-2 rounded overflow-auto max-h-96">
                                 {JSON.stringify(result.extractedData, null, 2)}
                               </pre>
                               {result.extractedImages && result.extractedImages.length > 0 && (
                                 <div className="mt-4 space-y-2">
                                   <p className="text-sm font-medium">Extracted Images:</p>
                                   <div className="grid grid-cols-2 gap-2">
                                     {result.extractedImages.map((img, imgIdx) => (
                                       <div key={imgIdx} className="border rounded p-2">
                                         <img 
                                           src={img.imageDataUrl} 
                                           alt={`${img.imageId}`}
                                           className="w-full h-auto"
                                         />
                                         <p className="text-xs text-muted-foreground mt-1">
                                           {img.imageId} (Page {img.pageNumber})
                                         </p>
                                 <Button
                                   variant="outline"
                                   size="sm"
                                   className="w-full mt-2"
                                   onClick={() => {
                                     const link = document.createElement('a');
                                     link.href = img.imageDataUrl;
                                     link.download = img.filename;
                                     link.click();
                                   }}
                                 >
                                   Download
                                 </Button>
                                       </div>
                                     ))}
                                   </div>
                                 </div>
                               )}
                             </>
                           )}
                         </div>
                       </CollapsibleContent>
                    </div>
                  </Collapsible>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Extraction History */}
        <ExtractionHistory onLoadResults={(loadedResults) => setResults(loadedResults)} />

        {/* Schema Validation Dialog */}
        <Dialog open={showSchemaPreview} onOpenChange={setShowSchemaPreview}>
          <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {schemaValidationErrors.length > 0 ? (
                  <>
                    <XCircle className="h-5 w-5 text-destructive" />
                    Schema Validation Failed
                  </>
                ) : schemaValidationWarnings.length > 0 ? (
                  <>
                    <AlertTriangle className="h-5 w-5 text-warning" />
                    Schema Valid (with auto-normalizations)
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-success" />
                    Schema Valid for OpenAI Strict Mode
                  </>
                )}
              </DialogTitle>
              <DialogDescription>
                Preview how your schema will be normalized for OpenAI's strict JSON schema mode
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 overflow-y-auto space-y-4">
              {/* Errors */}
              {schemaValidationErrors.length > 0 && (
                <Alert variant="destructive">
                  <XCircle className="h-4 w-4" />
                  <AlertDescription>
                    <ul className="list-disc list-inside space-y-1">
                      {schemaValidationErrors.map((error, i) => (
                        <li key={i}>{error}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}

              {/* Warnings */}
              {schemaValidationWarnings.length > 0 && (
                <Alert className="border-warning/50 bg-warning/10">
                  <AlertTriangle className="h-4 w-4 text-warning" />
                  <AlertDescription>
                    <p className="font-medium mb-2">The following will be auto-normalized:</p>
                    <ul className="list-disc list-inside space-y-1 text-sm">
                      {schemaValidationWarnings.map((warning, i) => (
                        <li key={i}>{warning}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}

              {/* Normalized Schema Preview */}
              {normalizedSchemaPreview && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Normalized Schema Preview:</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={copyNormalizedSchema}
                    >
                      <Copy className="h-4 w-4 mr-1" />
                      Copy
                    </Button>
                  </div>
                  <pre className="bg-muted p-4 rounded-md overflow-auto max-h-[300px] text-sm font-mono">
                    {normalizedSchemaPreview}
                  </pre>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Schema Builder Dialog */}
        <SchemaBuilder
          open={showSchemaBuilder}
          onOpenChange={setShowSchemaBuilder}
          onApply={(schema) => {
            setConfig({ ...config, jsonSchema: schema });
            toast.success("Schema applied successfully");
          }}
          initialSchema={config.jsonSchema}
          provider={config.provider}
          apiKey={config.apiKeys[0] || ""}
          model={config.model}
        />
      </div>
    </div>
  );
};

export default ExtractionPanel;
