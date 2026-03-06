import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DollarSign, FileText, Cpu, TrendingUp } from 'lucide-react';
import { formatCost, formatTokens, getModelPricing } from '@/lib/modelPricing';
import { useCostTracker, EstimatedCostResult } from '@/hooks/useCostTracker';

interface CostEstimatorProps {
  model: string;
  provider: string;
  documentCount: number;
  schemaLength: number;
  avgContentLength: number;
  useVisionMode?: boolean;
  avgPagesPerDoc?: number;
}

export function CostEstimator({
  model,
  provider,
  documentCount,
  schemaLength,
  avgContentLength,
  useVisionMode = false,
  avgPagesPerDoc = 1,
}: CostEstimatorProps) {
  const { estimateCost } = useCostTracker();

  const estimate = useMemo<EstimatedCostResult | null>(() => {
    if (!model || documentCount === 0) return null;
    return estimateCost(
      model,
      provider,
      documentCount,
      avgContentLength || 5000, // Default avg content length
      schemaLength || 500,
      useVisionMode,
      avgPagesPerDoc
    );
  }, [model, provider, documentCount, avgContentLength, schemaLength, useVisionMode, avgPagesPerDoc, estimateCost]);

  const pricing = useMemo(() => getModelPricing(model), [model]);

  if (!estimate) {
    return (
      <Card className="border-dashed border-muted-foreground/30">
        <CardContent className="pt-4">
          <p className="text-sm text-muted-foreground text-center">
            Select a model and add documents to see cost estimate
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-primary" />
          Estimated Cost
          <Badge variant="outline" className="ml-auto text-xs">
            {model}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Main cost display */}
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold text-primary">
            {formatCost(estimate.estimatedCost)}
          </span>
          <span className="text-sm text-muted-foreground">
            ({formatCost(estimate.pricePerDocument)}/doc)
          </span>
        </div>

        {/* Token breakdown */}
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">Input:</span>
            <span className="font-medium">{formatTokens(estimate.inputTokens)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">Output:</span>
            <span className="font-medium">{formatTokens(estimate.outputTokens)}</span>
          </div>
        </div>

        {/* Documents */}
        <div className="flex items-center gap-1.5 text-sm">
          <FileText className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-muted-foreground">Documents:</span>
          <span className="font-medium">{documentCount}</span>
          {useVisionMode && (
            <Badge variant="secondary" className="text-xs ml-2">Vision Mode</Badge>
          )}
        </div>

        {/* Pricing info */}
        <div className="pt-2 border-t text-xs text-muted-foreground">
          <div className="flex justify-between">
            <span>Input pricing:</span>
            <span>${pricing.inputPer1M}/1M tokens</span>
          </div>
          <div className="flex justify-between">
            <span>Output pricing:</span>
            <span>${pricing.outputPer1M}/1M tokens</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
