import { useState, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Plus, Zap, Upload, X, StopCircle, Download, FileText, FileSpreadsheet } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import ComparisonSlotCard, { type ComparisonSlot } from "@/components/comparison/ComparisonSlotCard";
import SlotResultCard, { type SlotResult } from "@/components/comparison/SlotResultCard";
import { callLLM, extractPdfText } from "@/lib/extraction";
import { extractPdfAsImages } from "@/lib/pdfToImages";
import { parsePythonDict } from "@/lib/pythonToJson";
import { PROVIDER_MODELS } from "@/components/ExtractionPanel";
import { estimateTokens, calculateCost } from "@/lib/modelPricing";
import type { ActiveView } from "./Index";

interface AIComparisonProps {
  onNavigate?: (view: ActiveView) => void;
}

const DEFAULT_SYSTEM_PROMPT = `You are a precise data extraction assistant. Extract the requested information from the document and return it as structured JSON matching the provided schema. Be accurate and thorough.`;

export default function AIComparison({ onNavigate }: AIComparisonProps) {
  const { toast } = useToast();

  // Shared inputs
  const [schema, setSchema] = useState("");
  const [systemPrompt, setSystemPrompt] = useState(DEFAULT_SYSTEM_PROMPT);
  const [files, setFiles] = useState<File[]>([]);
  const [useVisionMode, setUseVisionMode] = useState(false);
  const [activeDocIndex, setActiveDocIndex] = useState(0);

  // Slots (1-4)
  const [slots, setSlots] = useState<ComparisonSlot[]>([
    { id: crypto.randomUUID(), provider: "gemini", model: "gemini-2.5-flash", apiKey: "" },
  ]);

  // Results keyed by: results[docIndex][slotId]
  const [results, setResults] = useState<Record<number, Record<string, SlotResult>>>({});
  const [isRunning, setIsRunning] = useState(false);
  const [currentDocName, setCurrentDocName] = useState("");
  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addSlot = () => {
    if (slots.length >= 4) return;
    setSlots((prev) => [
      ...prev,
      { id: crypto.randomUUID(), provider: "gemini", model: "gemini-2.5-flash", apiKey: "" },
    ]);
  };

  const removeSlot = (id: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== id));
    // Clean results for removed slot across all docs
    setResults((prev) => {
      const next = { ...prev };
      for (const docIdx of Object.keys(next)) {
        const copy = { ...next[Number(docIdx)] };
        delete copy[id];
        next[Number(docIdx)] = copy;
      }
      return next;
    });
  };

  const updateSlot = (id: string, updates: Partial<ComparisonSlot>) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...updates } : s)));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files;
    if (selected && selected.length > 0) {
      setFiles((prev) => [...prev, ...Array.from(selected)]);
    }
    // Reset input so same file can be selected again
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeFileAt = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    // Also clean results for that doc and shift indices
    setResults((prev) => {
      const next: Record<number, Record<string, SlotResult>> = {};
      for (const [key, val] of Object.entries(prev)) {
        const idx = Number(key);
        if (idx < index) next[idx] = val;
        else if (idx > index) next[idx - 1] = val;
        // skip idx === index (removed)
      }
      return next;
    });
    if (activeDocIndex >= files.length - 1 && activeDocIndex > 0) {
      setActiveDocIndex(activeDocIndex - 1);
    }
  };

  const canRun =
    files.length > 0 &&
    schema.trim() &&
    slots.every((s) => s.apiKey.trim() && s.model);

  const cancelComparison = () => {
    abortControllerRef.current?.abort();
    setIsRunning(false);
  };

  const parseSchema = (): any | null => {
    try {
      const parsed = parsePythonDict(schema);
      if (typeof parsed === "object") return parsed;
      return JSON.parse(schema);
    } catch {
      try {
        return JSON.parse(schema);
      } catch {
        toast({ title: "Invalid Schema", description: "Could not parse the schema as JSON.", variant: "destructive" });
        return null;
      }
    }
  };

  const extractContent = async (
    file: File,
    signal: AbortSignal
  ): Promise<{ content: string; imagePages?: string[] }> => {
    const ext = file.name.toLowerCase().split(".").pop();

    if (ext === "csv" || ext === "xlsx" || ext === "xls") {
      // Read spreadsheet as text
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target?.result as string);
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsText(file);
      });
      return { content: text };
    }

    // PDF
    if (useVisionMode) {
      const imagePages = await extractPdfAsImages(file);
      return { content: `[Vision Mode: ${imagePages.length} pages]`, imagePages };
    }
    return { content: await extractPdfText(file) };
  };

  const runComparison = async () => {
    if (!canRun) return;

    const parsedSchema = parseSchema();
    if (!parsedSchema) return;

    setIsRunning(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Process each document sequentially, models in parallel per doc
    for (let docIdx = 0; docIdx < files.length; docIdx++) {
      if (controller.signal.aborted) break;

      const file = files[docIdx];
      setCurrentDocName(file.name);
      setActiveDocIndex(docIdx);

      // Initialize slots to running for this doc
      const initial: Record<string, SlotResult> = {};
      slots.forEach((slot) => {
        initial[slot.id] = { slotId: slot.id, status: "running", data: null, error: null, responseTimeMs: null };
      });
      setResults((prev) => ({ ...prev, [docIdx]: initial }));

      // Extract content once per document
      let content: string;
      let imagePages: string[] | undefined;
      try {
        const extracted = await extractContent(file, controller.signal);
        content = extracted.content;
        imagePages = extracted.imagePages;
      } catch (err) {
        // Mark all slots as error for this doc
        const errorResults: Record<string, SlotResult> = {};
        slots.forEach((slot) => {
          errorResults[slot.id] = {
            slotId: slot.id,
            status: "error",
            data: null,
            error: `File error: ${(err as Error).message}`,
            responseTimeMs: null,
          };
        });
        setResults((prev) => ({ ...prev, [docIdx]: errorResults }));
        continue;
      }

      // Run all slots in parallel for this document
      await Promise.allSettled(
        slots.map(async (slot) => {
          const startTime = Date.now();
          try {
            const data = await callLLM({
              provider: slot.provider,
              apiKey: slot.apiKey,
              model: slot.model,
              content,
              schema: parsedSchema,
              systemPrompt,
              signal: controller.signal,
              imagePages,
              file,
            });
            const responseTimeMs = Date.now() - startTime;
            const inputTokens = estimateTokens(content + systemPrompt + JSON.stringify(parsedSchema));
            const outputTokens = estimateTokens(JSON.stringify(data));
            const estimatedCost = calculateCost(slot.model, inputTokens, outputTokens);

            setResults((prev) => ({
              ...prev,
              [docIdx]: {
                ...prev[docIdx],
                [slot.id]: { slotId: slot.id, status: "success", data, error: null, responseTimeMs, estimatedCost },
              },
            }));
          } catch (err) {
            setResults((prev) => ({
              ...prev,
              [docIdx]: {
                ...prev[docIdx],
                [slot.id]: {
                  slotId: slot.id,
                  status: "error",
                  data: null,
                  error: (err as Error).message,
                  responseTimeMs: Date.now() - startTime,
                },
              },
            }));
          }
        })
      );
    }

    setCurrentDocName("");
    setIsRunning(false);
  };

  // Download helpers
  const downloadJSON = () => {
    const output: Record<string, Record<string, any>> = {};
    for (const [docIdx, slotResults] of Object.entries(results)) {
      const fileName = files[Number(docIdx)]?.name || `doc_${docIdx}`;
      output[fileName] = {};
      for (const slot of slots) {
        const res = slotResults[slot.id];
        const label = getModelLabel(slot);
        if (res?.status === "success" && res.data) {
          output[fileName][label] = res.data;
        } else if (res?.status === "error") {
          output[fileName][label] = { _error: res.error };
        }
      }
    }
    const blob = new Blob([JSON.stringify(output, null, 2)], { type: "application/json" });
    downloadBlob(blob, "comparison_results.json");
  };

  const downloadCSV = () => {
    if (Object.keys(results).length === 0) return;

    // Collect all unique field keys from all successful results
    const allKeys = new Set<string>();
    for (const slotResults of Object.values(results)) {
      for (const res of Object.values(slotResults)) {
        if (res.status === "success" && res.data) {
          Object.keys(res.data).forEach((k) => allKeys.add(k));
        }
      }
    }
    const fields = Array.from(allKeys);

    // Header: Document, Model, Provider, ResponseTime, Cost, ...fields
    const header = ["Document", "Model", "Provider", "Response Time (s)", "Est. Cost ($)", ...fields];
    const rows: string[][] = [];

    for (const [docIdx, slotResults] of Object.entries(results)) {
      const fileName = files[Number(docIdx)]?.name || `doc_${docIdx}`;
      for (const slot of slots) {
        const res = slotResults[slot.id];
        if (!res) continue;
        const row = [
          fileName,
          getModelLabel(slot),
          getProviderLabel(slot.provider),
          res.responseTimeMs != null ? (res.responseTimeMs / 1000).toFixed(2) : "",
          res.estimatedCost != null ? res.estimatedCost.toFixed(6) : "",
        ];
        for (const field of fields) {
          const val = res.data?.[field];
          if (val == null) {
            row.push("");
          } else if (typeof val === "object") {
            row.push(JSON.stringify(val));
          } else {
            row.push(String(val));
          }
        }
        rows.push(row);
      }
    }

    const csvContent = [header, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    downloadBlob(blob, "comparison_results.csv");
  };

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const getModelLabel = (slot: ComparisonSlot): string => {
    const models = PROVIDER_MODELS[slot.provider] || [];
    const found = models.find((m) => m.value === slot.model);
    return found?.label || slot.model || slot.provider;
  };

  const getProviderLabel = (provider: string): string => {
    const labels: Record<string, string> = { gemini: "Gemini", openai: "OpenAI", anthropic: "Claude" };
    return labels[provider] || provider;
  };

  const hasResults = Object.keys(results).length > 0;
  const activeResults = results[activeDocIndex] || {};

  return (
    <div className="min-h-screen bg-background p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => onNavigate?.("extraction")}>
              <ArrowLeft className="h-4 w-4 mr-1" />
              Back
            </Button>
            <div>
              <h1 className="text-2xl font-bold">AI Model Comparison</h1>
              <p className="text-sm text-muted-foreground">
                Compare outputs from multiple AI models side-by-side
              </p>
            </div>
          </div>
          {/* Download buttons */}
          {hasResults && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={downloadJSON}>
                <Download className="h-4 w-4 mr-1" />
                JSON
              </Button>
              <Button variant="outline" size="sm" onClick={downloadCSV}>
                <Download className="h-4 w-4 mr-1" />
                CSV
              </Button>
            </div>
          )}
        </div>

        {/* Shared Inputs */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Shared Inputs</CardTitle>
            <CardDescription>Upload documents and define the extraction schema — shared across all models</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* File Upload */}
            <div className="space-y-2">
              <Label>Documents (PDF, CSV, Excel)</Label>
              <div className="flex items-center gap-3 flex-wrap">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.csv,.xlsx,.xls"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-4 w-4 mr-2" />
                  Add Files
                </Button>
                {files.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {files.length} file{files.length > 1 ? "s" : ""} selected
                  </span>
                )}
              </div>
              {/* File list */}
              {files.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {files.map((file, idx) => {
                    const ext = file.name.split(".").pop()?.toLowerCase();
                    const icon = ext === "pdf" ? (
                      <FileText className="h-3 w-3" />
                    ) : (
                      <FileSpreadsheet className="h-3 w-3" />
                    );
                    return (
                      <Badge key={idx} variant="secondary" className="gap-1 pr-1">
                        {icon}
                        <span className="max-w-[150px] truncate">{file.name}</span>
                        <span className="text-[10px] text-muted-foreground ml-1">
                          ({(file.size / 1024).toFixed(0)}KB)
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-4 w-4 ml-1 hover:bg-destructive/20"
                          onClick={() => removeFileAt(idx)}
                        >
                          <X className="h-2.5 w-2.5" />
                        </Button>
                      </Badge>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Vision Mode */}
            <div className="flex items-center gap-2">
              <Switch checked={useVisionMode} onCheckedChange={setUseVisionMode} id="vision-mode" />
              <Label htmlFor="vision-mode" className="text-sm">
                Vision Mode (for scanned/image-based PDFs)
              </Label>
            </div>

            {/* Schema */}
            <div className="space-y-2">
              <Label>JSON Schema *</Label>
              <Textarea
                value={schema}
                onChange={(e) => setSchema(e.target.value)}
                placeholder='{"type": "object", "properties": {"name": {"type": "string"}, ...}}'
                className="font-mono text-sm min-h-[120px]"
              />
            </div>

            {/* System Prompt */}
            <div className="space-y-2">
              <Label>System Prompt (optional)</Label>
              <Textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                className="text-sm min-h-[80px]"
              />
            </div>
          </CardContent>
        </Card>

        {/* Model Slots */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg">Model Selection</CardTitle>
                <CardDescription>Configure up to 4 models to compare</CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={addSlot} disabled={slots.length >= 4}>
                <Plus className="h-4 w-4 mr-1" />
                Add Model
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div
              className={`grid gap-4 ${
                slots.length === 1
                  ? "grid-cols-1 max-w-sm"
                  : slots.length === 2
                  ? "grid-cols-1 md:grid-cols-2"
                  : slots.length === 3
                  ? "grid-cols-1 md:grid-cols-3"
                  : "grid-cols-1 md:grid-cols-2 xl:grid-cols-4"
              }`}
            >
              {slots.map((slot, idx) => (
                <ComparisonSlotCard
                  key={slot.id}
                  slot={slot}
                  index={idx}
                  onUpdate={updateSlot}
                  onRemove={removeSlot}
                  canRemove={slots.length > 1}
                />
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Run / Cancel Button */}
        <div className="flex justify-center gap-4 items-center">
          {isRunning ? (
            <>
              {currentDocName && (
                <span className="text-sm text-muted-foreground">
                  Processing: {currentDocName}
                </span>
              )}
              <Button variant="destructive" size="lg" onClick={cancelComparison}>
                <StopCircle className="h-5 w-5 mr-2" />
                Cancel
              </Button>
            </>
          ) : (
            <Button size="lg" onClick={runComparison} disabled={!canRun}>
              <Zap className="h-5 w-5 mr-2" />
              Run All Models in Parallel
            </Button>
          )}
        </div>

        {/* Results */}
        {hasResults && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Results</h2>
            </div>

            {/* Document tabs (if multiple files) */}
            {files.length > 1 ? (
              <Tabs
                value={String(activeDocIndex)}
                onValueChange={(v) => setActiveDocIndex(Number(v))}
              >
                <TabsList className="flex-wrap h-auto gap-1">
                  {files.map((file, idx) => (
                    <TabsTrigger key={idx} value={String(idx)} className="text-xs max-w-[180px] truncate">
                      {file.name}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {files.map((_, idx) => (
                  <TabsContent key={idx} value={String(idx)}>
                    <ResultsGrid
                      slots={slots}
                      results={results[idx] || {}}
                      getModelLabel={getModelLabel}
                      getProviderLabel={getProviderLabel}
                    />
                  </TabsContent>
                ))}
              </Tabs>
            ) : (
              <ResultsGrid
                slots={slots}
                results={activeResults}
                getModelLabel={getModelLabel}
                getProviderLabel={getProviderLabel}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Extracted component for the results grid
function ResultsGrid({
  slots,
  results,
  getModelLabel,
  getProviderLabel,
}: {
  slots: ComparisonSlot[];
  results: Record<string, SlotResult>;
  getModelLabel: (slot: ComparisonSlot) => string;
  getProviderLabel: (provider: string) => string;
}) {
  return (
    <div
      className={`grid gap-4 ${
        slots.length === 1
          ? "grid-cols-1 max-w-lg"
          : slots.length === 2
          ? "grid-cols-1 md:grid-cols-2"
          : slots.length === 3
          ? "grid-cols-1 md:grid-cols-3"
          : "grid-cols-1 md:grid-cols-2 xl:grid-cols-4"
      }`}
    >
      {slots.map((slot) => (
        <SlotResultCard
          key={slot.id}
          modelLabel={getModelLabel(slot)}
          providerLabel={getProviderLabel(slot.provider)}
          result={results[slot.id]}
        />
      ))}
    </div>
  );
}
