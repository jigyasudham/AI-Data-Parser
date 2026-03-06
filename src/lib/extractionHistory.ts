/**
 * Extraction History Management
 * Handles auto-save/restore of extraction state and browsing of past runs
 */

import { ProcessingResult } from "@/components/ExtractionPanel";
import { logger } from "./logger";

export interface ExtractionConfig {
  apiProvider: "openai" | "gemini" | "anthropic";
  model: string;
  jsonSchema: string;
  documentName: string;
  extractImages: boolean;
  imageExtractionPrompt: string;
}

export interface ExtractionRun {
  id: string;
  timestamp: number;
  documentName: string;
  provider: string;
  model: string;
  totalDocuments: number;
  successCount: number;
  errorCount: number;
  corsBlockedCount: number;
  results: ProcessingResult[];
  config: Partial<ExtractionConfig>;
  costInfo?: {
    estimatedCost: number;
    actualCost?: number;
    inputTokens: number;
    outputTokens: number;
  };
}

export interface CurrentExtractionState {
  timestamp: number;
  config: Partial<ExtractionConfig>;
  results: ProcessingResult[];
  isRunning: boolean;
  currentProgress?: number;
}

const STORAGE_KEY_CURRENT = "extraction_current";
const STORAGE_KEY_HISTORY = "extraction_history";
const STORAGE_KEY_SESSION = "extraction_session";
const MAX_HISTORY_ITEMS = 50;

/**
 * Save current extraction state (for auto-restore)
 */
export function saveCurrentState(state: CurrentExtractionState): void {
  try {
    localStorage.setItem(STORAGE_KEY_CURRENT, JSON.stringify(state));
  } catch (error) {
    logger.error(`Failed to save extraction state to localStorage`, { error: (error as Error).message });
  }
}

/**
 * Load current extraction state (for auto-restore)
 */
export function loadCurrentState(): CurrentExtractionState | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_CURRENT);
    if (!saved) return null;

    const state = JSON.parse(saved) as CurrentExtractionState;

    // Only restore if it's less than 24 hours old
    const ageInHours = (Date.now() - state.timestamp) / (1000 * 60 * 60);
    if (ageInHours > 24) {
      clearCurrentState();
      return null;
    }

    return state;
  } catch (error) {
    logger.error(`Failed to load extraction state from localStorage`, { error: (error as Error).message });
    return null;
  }
}

/**
 * Clear current extraction state
 */
export function clearCurrentState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_CURRENT);
  } catch (error) {
    logger.error(`Failed to clear extraction state from localStorage`, { error: (error as Error).message });
  }
}

/**
 * Save current state to session storage (for tab switches only, cleared on app restart)
 */
export function saveSessionState(state: CurrentExtractionState): void {
  try {
    sessionStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(state));
  } catch (error) {
    logger.error(`Failed to save session state to sessionStorage`, { error: (error as Error).message });
  }
}

/**
 * Load session state (cleared on app restart)
 */
export function loadSessionState(): CurrentExtractionState | null {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY_SESSION);
    if (!saved) return null;

    const state = JSON.parse(saved) as CurrentExtractionState;

    // Only restore if less than 24 hours old (safety check)
    const ageInHours = (Date.now() - state.timestamp) / (1000 * 60 * 60);
    if (ageInHours > 24) {
      clearSessionState();
      return null;
    }

    return state;
  } catch (error) {
    logger.error(`Failed to load session state from sessionStorage`, { error: (error as Error).message });
    return null;
  }
}

/**
 * Clear session state
 */
export function clearSessionState(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY_SESSION);
  } catch (error) {
    logger.error(`Failed to clear session state from sessionStorage`, { error: (error as Error).message });
  }
}

/**
 * Save completed extraction to history
 */
export function saveToHistory(run: ExtractionRun): void {
  try {
    const history = getHistory();

    // Add new run at the beginning
    history.unshift(run);

    // Keep only the most recent MAX_HISTORY_ITEMS
    const trimmedHistory = history.slice(0, MAX_HISTORY_ITEMS);

    localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(trimmedHistory));

    // Clear both localStorage and sessionStorage since extraction is complete
    clearCurrentState();
    clearSessionState();
  } catch (error) {
    logger.error(`Failed to save extraction run to history`, { error: (error as Error).message });
  }
}

/**
 * Get all extraction history
 */
export function getHistory(): ExtractionRun[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_HISTORY);
    if (!saved) return [];

    return JSON.parse(saved) as ExtractionRun[];
  } catch (error) {
    logger.error(`Failed to load extraction history from localStorage`, { error: (error as Error).message });
    return [];
  }
}

/**
 * Get a specific extraction run by ID
 */
export function getHistoryItem(id: string): ExtractionRun | null {
  const history = getHistory();
  return history.find(run => run.id === id) || null;
}

/**
 * Delete a specific extraction run from history
 */
export function deleteFromHistory(id: string): void {
  try {
    const history = getHistory();
    const filtered = history.filter(run => run.id !== id);
    localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(filtered));
  } catch (error) {
    logger.error(`Failed to delete extraction run from history`, { error: (error as Error).message });
  }
}

/**
 * Clear all extraction history
 */
export function clearAllHistory(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_HISTORY);
  } catch (error) {
    logger.error(`Failed to clear extraction history`, { error: (error as Error).message });
  }
}

/**
 * Get storage usage statistics
 */
export function getStorageStats(): {
  currentStateSize: number;
  historySize: number;
  historyCount: number;
  totalSize: number;
} {
  const currentState = localStorage.getItem(STORAGE_KEY_CURRENT);
  const history = localStorage.getItem(STORAGE_KEY_HISTORY);

  const currentStateSize = currentState ? new Blob([currentState]).size : 0;
  const historySize = history ? new Blob([history]).size : 0;
  const historyCount = getHistory().length;

  return {
    currentStateSize,
    historySize,
    historyCount,
    totalSize: currentStateSize + historySize,
  };
}

/**
 * Create a unique ID for an extraction run
 */
export function createRunId(): string {
  return `run_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Format bytes to human-readable size
 */
export function formatBytes(bytes: number): string {
  if (bytes < 0) return "0 Bytes";
  if (bytes === 0) return "0 Bytes";

  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB", "PB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}
