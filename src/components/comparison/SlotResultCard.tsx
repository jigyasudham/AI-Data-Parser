import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CheckCircle2, XCircle, Loader2, Clock, Copy, Check } from "lucide-react";
import { useState } from "react";
import { formatCost } from "@/lib/modelPricing";

export type SlotStatus = "idle" | "running" | "success" | "error";

export interface SlotResult {
  slotId: string;
  status: SlotStatus;
  data: Record<string, any> | null;
  error: string | null;
  responseTimeMs: number | null;
  estimatedCost?: number;
}

interface SlotResultCardProps {
  modelLabel: string;
  providerLabel: string;
  result: SlotResult | undefined;
}

export default function SlotResultCard({ modelLabel, providerLabel, result }: SlotResultCardProps) {
  const [copied, setCopied] = useState(false);

  const copyJson = () => {
    if (result?.data) {
      navigator.clipboard.writeText(JSON.stringify(result.data, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const status = result?.status || "idle";

  return (
    <Card className="flex flex-col h-full">
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="text-sm flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            {status === "success" && <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />}
            {status === "error" && <XCircle className="h-4 w-4 text-red-500 shrink-0" />}
            {status === "running" && <Loader2 className="h-4 w-4 animate-spin text-blue-500 shrink-0" />}
            <span className="truncate">{modelLabel || providerLabel}</span>
          </div>
          {result?.responseTimeMs != null && (
            <Badge variant="outline" className="text-xs shrink-0 ml-2">
              <Clock className="h-3 w-3 mr-1" />
              {(result.responseTimeMs / 1000).toFixed(1)}s
            </Badge>
          )}
        </CardTitle>
        {result?.estimatedCost != null && result.estimatedCost > 0 && (
          <p className="text-xs text-muted-foreground">
            Est. cost: {formatCost(result.estimatedCost)}
          </p>
        )}
      </CardHeader>

      <CardContent className="flex-1 px-4 pb-4">
        {status === "idle" && (
          <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
            Waiting to run...
          </div>
        )}

        {status === "running" && (
          <div className="flex flex-col items-center justify-center h-32 gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
            <p className="text-sm text-muted-foreground">Processing...</p>
          </div>
        )}

        {status === "error" && (
          <div className="rounded-md bg-red-50 p-3">
            <p className="text-sm text-red-700">{result?.error || "Unknown error"}</p>
          </div>
        )}

        {status === "success" && result?.data && (
          <div className="space-y-2">
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" className="h-6 text-xs gap-1" onClick={copyJson}>
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <ScrollArea className="h-72 rounded-md border">
              <pre className="p-3 text-xs font-mono whitespace-pre-wrap break-words">
                {JSON.stringify(result.data, null, 2)}
              </pre>
            </ScrollArea>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
