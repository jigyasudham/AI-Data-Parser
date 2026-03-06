import { useState, useEffect, useCallback } from 'react';
import {
  UsageRecord,
  CostSummary,
  calculateSummary,
  calculateCost,
  estimateTokens,
  estimateImageTokens,
  getModelPricing,
} from '@/lib/modelPricing';

const STORAGE_KEY = 'llm_cost_tracker';
const MAX_RECORDS = 1000; // Limit stored records

interface CostTrackerState {
  records: UsageRecord[];
  summary: CostSummary;
}

export interface EstimatedCostResult {
  inputTokens: number;
  outputTokens: number;
  estimatedCost: number;
  pricePerDocument: number;
  pricing: {
    inputPer1M: number;
    outputPer1M: number;
  };
}

export function useCostTracker() {
  const [state, setState] = useState<CostTrackerState>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const records = JSON.parse(stored) as UsageRecord[];
        return {
          records,
          summary: calculateSummary(records),
        };
      } catch {
        return { records: [], summary: calculateSummary([]) };
      }
    }
    return { records: [], summary: calculateSummary([]) };
  });

  // Persist to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records));
  }, [state.records]);

  // Estimate cost before running
  const estimateCost = useCallback((
    model: string,
    provider: string,
    documentCount: number,
    avgContentLength: number,
    schemaLength: number,
    useVisionMode: boolean = false,
    avgPagesPerDoc: number = 1
  ): EstimatedCostResult => {
    const pricing = getModelPricing(model);
    
    // Estimate input tokens per document
    const contentTokens = estimateTokens(String(avgContentLength));
    const schemaTokens = estimateTokens(String(schemaLength));
    const systemPromptTokens = 500; // Approximate system prompt
    const visionTokens = useVisionMode ? estimateImageTokens(avgPagesPerDoc) : 0;
    
    const inputTokensPerDoc = contentTokens + schemaTokens + systemPromptTokens + visionTokens;
    
    // Estimate output tokens (typically schema size + some overhead)
    const outputTokensPerDoc = Math.max(500, schemaTokens * 2);
    
    const totalInputTokens = inputTokensPerDoc * documentCount;
    const totalOutputTokens = outputTokensPerDoc * documentCount;
    
    const estimatedCost = calculateCost(model, totalInputTokens, totalOutputTokens);
    
    return {
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      estimatedCost,
      pricePerDocument: estimatedCost / documentCount,
      pricing: {
        inputPer1M: pricing.inputPer1M,
        outputPer1M: pricing.outputPer1M,
      },
    };
  }, []);

  // Start tracking a new extraction run
  const startTracking = useCallback((
    provider: string,
    model: string,
    documentName: string,
    documentCount: number,
    estimatedInputTokens: number,
    estimatedOutputTokens: number
  ): string => {
    const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const estimatedCost = calculateCost(model, estimatedInputTokens, estimatedOutputTokens);
    
    const record: UsageRecord = {
      id,
      timestamp: Date.now(),
      provider,
      model,
      documentName,
      documentCount,
      inputTokens: estimatedInputTokens,
      outputTokens: estimatedOutputTokens,
      imageCount: 0,
      estimatedCost,
      status: 'pending',
    };

    setState(prev => {
      const newRecords = [record, ...prev.records].slice(0, MAX_RECORDS);
      return {
        records: newRecords,
        summary: calculateSummary(newRecords),
      };
    });

    return id;
  }, []);

  // Update tracking with actual usage
  const updateTracking = useCallback((
    id: string,
    updates: Partial<Pick<UsageRecord, 'inputTokens' | 'outputTokens' | 'imageCount' | 'actualCost' | 'status' | 'documentCount'>>
  ) => {
    setState(prev => {
      const newRecords = prev.records.map(record => {
        if (record.id === id) {
          const updated = { ...record, ...updates };
          // Recalculate actual cost if tokens updated
          if (updates.inputTokens !== undefined || updates.outputTokens !== undefined) {
            updated.actualCost = calculateCost(
              record.model,
              updates.inputTokens ?? record.inputTokens,
              updates.outputTokens ?? record.outputTokens,
              updates.imageCount ?? record.imageCount
            );
          }
          return updated;
        }
        return record;
      });
      return {
        records: newRecords,
        summary: calculateSummary(newRecords),
      };
    });
  }, []);

  // Complete tracking
  const completeTracking = useCallback((
    id: string,
    actualInputTokens?: number,
    actualOutputTokens?: number,
    success: boolean = true
  ) => {
    updateTracking(id, {
      status: success ? 'completed' : 'failed',
      ...(actualInputTokens !== undefined && { inputTokens: actualInputTokens }),
      ...(actualOutputTokens !== undefined && { outputTokens: actualOutputTokens }),
    });
  }, [updateTracking]);

  // Clear all records
  const clearRecords = useCallback(() => {
    setState({ records: [], summary: calculateSummary([]) });
  }, []);

  // Get records for a specific date range
  const getRecordsByDateRange = useCallback((startDate: Date, endDate: Date) => {
    return state.records.filter(record => {
      const recordDate = new Date(record.timestamp);
      return recordDate >= startDate && recordDate <= endDate;
    });
  }, [state.records]);

  // Get recent records
  const getRecentRecords = useCallback((limit: number = 10) => {
    return state.records.slice(0, limit);
  }, [state.records]);

  return {
    records: state.records,
    summary: state.summary,
    estimateCost,
    startTracking,
    updateTracking,
    completeTracking,
    clearRecords,
    getRecordsByDateRange,
    getRecentRecords,
  };
}
