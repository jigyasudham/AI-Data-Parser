// Model pricing data per 1M tokens (input/output)
// Prices in USD

export interface ModelPricing {
  inputPer1M: number;  // Cost per 1M input tokens
  outputPer1M: number; // Cost per 1M output tokens
  imagePerRequest?: number; // For image models, cost per image
}

export interface ModelInfo {
  code: string;
  name: string;
  provider: 'openai' | 'gemini' | 'anthropic';
  family: string;
  modality: string;
  pricing: ModelPricing;
}

// Token estimation: ~4 characters per token for English text
export const CHARS_PER_TOKEN = 4;

// Pricing data (as of 2024 - update as needed)
export const MODEL_PRICING: Record<string, ModelPricing> = {
  // OpenAI GPT-5 Family
  'gpt-5.2': { inputPer1M: 5.00, outputPer1M: 15.00 },
  'gpt-5.2-pro': { inputPer1M: 10.00, outputPer1M: 30.00 },
  'gpt-5': { inputPer1M: 5.00, outputPer1M: 15.00 },
  'gpt-5-mini': { inputPer1M: 0.40, outputPer1M: 1.60 },
  'gpt-5-nano': { inputPer1M: 0.10, outputPer1M: 0.40 },
  'gpt-5.1': { inputPer1M: 2.50, outputPer1M: 10.00 },
  'gpt-5.1-codex': { inputPer1M: 2.50, outputPer1M: 10.00 },
  
  // OpenAI GPT-4 Family
  'gpt-4.1': { inputPer1M: 2.00, outputPer1M: 8.00 },
  'gpt-4.1-mini': { inputPer1M: 0.40, outputPer1M: 1.60 },
  'gpt-4o': { inputPer1M: 2.50, outputPer1M: 10.00 },
  'gpt-4o-mini': { inputPer1M: 0.15, outputPer1M: 0.60 },
  
  // OpenAI Image/Audio
  'dall-e-3': { inputPer1M: 0, outputPer1M: 0, imagePerRequest: 0.04 },
  'gpt-image-1': { inputPer1M: 0, outputPer1M: 0, imagePerRequest: 0.02 },
  'tts-1': { inputPer1M: 15.00, outputPer1M: 0 },
  'tts-1-hd': { inputPer1M: 30.00, outputPer1M: 0 },
  'gpt-4o-audio': { inputPer1M: 2.50, outputPer1M: 10.00 },
  'gpt-4o-realtime': { inputPer1M: 5.00, outputPer1M: 20.00 },
  
  // Anthropic Claude Family
  'claude-opus-4-6': { inputPer1M: 15.00, outputPer1M: 75.00 },
  'claude-sonnet-4-5': { inputPer1M: 3.00, outputPer1M: 15.00 },
  'claude-sonnet-4-5-v2': { inputPer1M: 3.00, outputPer1M: 15.00 },
  'claude-haiku-4-5': { inputPer1M: 0.80, outputPer1M: 4.00 },

  // Google Gemini 3 Family
  'gemini-3-pro-preview': { inputPer1M: 1.25, outputPer1M: 5.00 },
  'gemini-3-flash-preview': { inputPer1M: 0.075, outputPer1M: 0.30 },
  
  // Google Gemini 2.5 Family
  'gemini-2.5-pro': { inputPer1M: 1.25, outputPer1M: 5.00 },
  'gemini-2.5-flash': { inputPer1M: 0.075, outputPer1M: 0.30 },
  'gemini-2.5-flash-lite': { inputPer1M: 0.0375, outputPer1M: 0.15 },
  
  // Google Audio
  'gemini-2.5-flash-preview-tts': { inputPer1M: 0.075, outputPer1M: 0.30 },
};

// Default pricing for unknown models
export const DEFAULT_PRICING: ModelPricing = {
  inputPer1M: 1.00,
  outputPer1M: 3.00,
};

export function getModelPricing(modelCode: string): ModelPricing {
  return MODEL_PRICING[modelCode] || DEFAULT_PRICING;
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

export function estimateImageTokens(imageCount: number, resolution: 'low' | 'high' = 'high'): number {
  // Vision models use ~85 tokens for low-res, ~170 tokens per tile for high-res
  // High-res can use up to 765 tokens per image
  return imageCount * (resolution === 'high' ? 765 : 85);
}

export function calculateCost(
  modelCode: string,
  inputTokens: number,
  outputTokens: number,
  imageCount: number = 0
): number {
  const pricing = getModelPricing(modelCode);
  
  const inputCost = (inputTokens / 1_000_000) * pricing.inputPer1M;
  const outputCost = (outputTokens / 1_000_000) * pricing.outputPer1M;
  const imageCost = imageCount * (pricing.imagePerRequest || 0);
  
  return inputCost + outputCost + imageCost;
}

export interface UsageRecord {
  id: string;
  timestamp: number;
  provider: string;
  model: string;
  documentName: string;
  documentCount: number;
  inputTokens: number;
  outputTokens: number;
  imageCount: number;
  estimatedCost: number;
  actualCost?: number;
  status: 'pending' | 'completed' | 'failed';
}

export interface CostSummary {
  totalCost: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalDocuments: number;
  totalRequests: number;
  byModel: Record<string, {
    cost: number;
    inputTokens: number;
    outputTokens: number;
    requests: number;
  }>;
  byProvider: Record<string, {
    cost: number;
    inputTokens: number;
    outputTokens: number;
    requests: number;
  }>;
}

export function calculateSummary(records: UsageRecord[]): CostSummary {
  const summary: CostSummary = {
    totalCost: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalDocuments: 0,
    totalRequests: records.length,
    byModel: {},
    byProvider: {},
  };

  for (const record of records) {
    const cost = record.actualCost ?? record.estimatedCost;
    summary.totalCost += cost;
    summary.totalInputTokens += record.inputTokens;
    summary.totalOutputTokens += record.outputTokens;
    summary.totalDocuments += record.documentCount;

    // By model
    if (!summary.byModel[record.model]) {
      summary.byModel[record.model] = { cost: 0, inputTokens: 0, outputTokens: 0, requests: 0 };
    }
    summary.byModel[record.model].cost += cost;
    summary.byModel[record.model].inputTokens += record.inputTokens;
    summary.byModel[record.model].outputTokens += record.outputTokens;
    summary.byModel[record.model].requests += 1;

    // By provider
    if (!summary.byProvider[record.provider]) {
      summary.byProvider[record.provider] = { cost: 0, inputTokens: 0, outputTokens: 0, requests: 0 };
    }
    summary.byProvider[record.provider].cost += cost;
    summary.byProvider[record.provider].inputTokens += record.inputTokens;
    summary.byProvider[record.provider].outputTokens += record.outputTokens;
    summary.byProvider[record.provider].requests += 1;
  }

  return summary;
}

export function formatCost(cost: number): string {
  if (cost < 0.01) {
    return `$${cost.toFixed(4)}`;
  } else if (cost < 1) {
    return `$${cost.toFixed(3)}`;
  }
  return `$${cost.toFixed(2)}`;
}

export function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(2)}M`;
  } else if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(1)}K`;
  }
  return tokens.toString();
}
