import { useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  History,
  Download,
  Trash2,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  Database,
  Eye,
  FileArchive,
  PackageOpen
} from "lucide-react";
import { toast } from "sonner";
import JSZip from "jszip";
import {
  getHistory,
  deleteFromHistory,
  clearAllHistory,
  getStorageStats,
  formatBytes,
  type ExtractionRun
} from "@/lib/extractionHistory";
import { ProcessingResult } from "./ExtractionPanel";
import { logger } from "@/lib/logger";

interface ExtractionHistoryProps {
  onLoadResults?: (results: ProcessingResult[]) => void;
}

export function ExtractionHistory({ onLoadResults }: ExtractionHistoryProps) {
  const [history, setHistory] = useState<ExtractionRun[]>(getHistory());
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRun, setSelectedRun] = useState<ExtractionRun | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const storageStats = getStorageStats();

  // Filter history based on search
  const filteredHistory = useMemo(() => {
    if (!searchQuery.trim()) return history;

    const query = searchQuery.toLowerCase();
    return history.filter(run =>
      run.documentName.toLowerCase().includes(query) ||
      run.provider.toLowerCase().includes(query) ||
      run.model.toLowerCase().includes(query)
    );
  }, [history, searchQuery]);

  const handleDelete = (id: string) => {
    deleteFromHistory(id);
    setHistory(getHistory());
    toast.success("Run deleted from history");
  };

  const handleClearAll = () => {
    if (confirm("Are you sure you want to clear all history? This cannot be undone.")) {
      clearAllHistory();
      setHistory([]);
      toast.success("History cleared");
    }
  };

  const handleViewDetails = (run: ExtractionRun) => {
    setSelectedRun(run);
    setShowDetails(true);
  };

  const handleLoadResults = (run: ExtractionRun) => {
    if (onLoadResults) {
      onLoadResults(run.results);
      toast.success(`Loaded ${run.results.length} results from history`);
    }
  };

  const handleDownloadResults = (run: ExtractionRun) => {
    const dataStr = JSON.stringify(run.results, null, 2);
    const dataBlob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${run.documentName}_${new Date(run.timestamp).toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("JSON results downloaded");
  };

  const handleDownloadCSV = (run: ExtractionRun) => {
    if (run.results.length === 0) {
      toast.error("No results to export");
      return;
    }

    const schemaKeys = new Set<string>();
    run.results.forEach((result) => {
      if (result.extractedData) {
        Object.keys(result.extractedData).forEach((key) => schemaKeys.add(key));
      }
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const flattenValue = (val: any, depth = 0): string => {
      if (val === null || val === undefined) return "";
      if (typeof val !== "object") return String(val);
      if (Array.isArray(val)) {
        return val.map(item => flattenValue(item, depth)).join("\n");
      }
      return Object.entries(val)
        .map(([k, v]) => `${k}: ${flattenValue(v, depth + 1)}`)
        .join("\n");
    };

    const headers = ["Doc Name", "XID", "Rera No", "Source Document", "Status", ...Array.from(schemaKeys), "Extracted Images"];

    const rows = run.results.map((result) => {
      const row = [
        result.documentName,
        result.record_id || "",
        result.reraNo || "",
        result.sourceDocument || "",
        result.status,
      ];

      schemaKeys.forEach((key) => {
        if (result.status === "ERROR" && key === Array.from(schemaKeys)[0]) {
          row.push(result.error || "Unknown error");
        } else if (result.extractedData && result.extractedData[key] !== undefined) {
          row.push(flattenValue(result.extractedData[key]));
        } else {
          row.push("");
        }
      });

      if (result.extractedImages && result.extractedImages.length > 0) {
        row.push(result.extractedImages.map((img) => img.filename).join("\n"));
      } else {
        row.push("");
      }

      return row;
    });

    const csvContent = [
      headers.map((h) => `"${h}"`).join(","),
      ...rows.map((row) =>
        row.map((cell) => {
          const stringCell = String(cell);
          if (stringCell.includes('"') || stringCell.includes(",") || stringCell.includes("\n")) {
            return `"${stringCell.replace(/"/g, '""')}"`;
          }
          return `"${stringCell}"`;
        }).join(",")
      ),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${run.documentName}_${new Date(run.timestamp).toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("CSV results downloaded");
  };

  const handleExportAllAsZip = async () => {
    if (history.length === 0) {
      toast.error("No history to export");
      return;
    }

    try {
      const zip = new JSZip();

      // Add each run to the ZIP
      history.forEach((run, index) => {
        const sanitizedDocumentName = run.documentName.replace(/[\\/:*?"<>|\x00-\x1F]/g, '_').trim();
        const filename = `${String(index + 1).padStart(2, '0')}_${sanitizedDocumentName}_${new Date(run.timestamp).toISOString().split('T')[0]}.json`;
        const data = JSON.stringify(run.results, null, 2);
        zip.file(filename, data);
      });

      // Add a summary file
      const summary = {
        exportDate: new Date().toISOString(),
        totalRuns: history.length,
        runs: history.map(run => ({
          id: run.id,
          documentName: run.documentName,
          timestamp: new Date(run.timestamp).toISOString(),
          provider: run.provider,
          model: run.model,
          totalDocuments: run.totalDocuments,
          successCount: run.successCount,
          errorCount: run.errorCount,
          corsBlockedCount: run.corsBlockedCount,
          cost: run.costInfo?.actualCost || run.costInfo?.estimatedCost,
        })),
      };
      zip.file("_SUMMARY.json", JSON.stringify(summary, null, 2));

      // Generate the ZIP file
      const blob = await zip.generateAsync({ type: "blob" });

      // Download
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `extraction_history_${new Date().toISOString().split('T')[0]}.zip`;
      link.click();
      URL.revokeObjectURL(url);

      toast.success(`Exported ${history.length} runs as ZIP`);
    } catch (error) {
      logger.error(`History ZIP export failed`, { error: (error as Error).message });
      toast.error("Failed to create ZIP file");
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString();
  };

  if (history.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5" />
            Extraction History
          </CardTitle>
          <CardDescription>
            Your recent extraction runs will appear here
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            <History className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No extraction history yet</p>
            <p className="text-sm mt-2">Complete an extraction to see it here</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <History className="h-5 w-5" />
                Extraction History
              </CardTitle>
              <CardDescription>
                {history.length} run{history.length !== 1 ? 's' : ''} • {formatBytes(storageStats.totalSize)} used
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportAllAsZip}
                disabled={history.length === 0}
              >
                <PackageOpen className="h-4 w-4 mr-2" />
                Export All ZIP
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleClearAll}
                disabled={history.length === 0}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Clear All
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Search */}
          <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by document, provider, or model..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          {/* History List */}
          <ScrollArea className="h-[500px] pr-4">
            <div className="space-y-3">
              {filteredHistory.map((run) => (
                <Card key={run.id} className="border-muted hover:border-primary/50 transition-colors">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 space-y-2">
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium">{run.documentName}</h4>
                          <Badge variant="outline" className="text-xs">
                            {run.provider}
                          </Badge>
                        </div>

                        <div className="flex items-center gap-4 text-sm text-muted-foreground">
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDate(run.timestamp)}
                          </div>
                          <div className="flex items-center gap-1">
                            <Database className="h-3 w-3" />
                            {run.model}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-1 text-sm">
                            <CheckCircle2 className="h-4 w-4 text-green-500" />
                            <span>{run.successCount}</span>
                          </div>
                          {run.errorCount > 0 && (
                            <div className="flex items-center gap-1 text-sm">
                              <XCircle className="h-4 w-4 text-red-500" />
                              <span>{run.errorCount}</span>
                            </div>
                          )}
                          {run.corsBlockedCount > 0 && (
                            <div className="flex items-center gap-1 text-sm">
                              <AlertCircle className="h-4 w-4 text-yellow-500" />
                              <span>{run.corsBlockedCount}</span>
                            </div>
                          )}
                          <span className="text-xs text-muted-foreground ml-auto">
                            {run.totalDocuments} total
                          </span>
                        </div>

                        {run.costInfo && (
                          <div className="text-xs text-muted-foreground">
                            Cost: ${run.costInfo.actualCost?.toFixed(4) || run.costInfo.estimatedCost.toFixed(4)}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleViewDetails(run)}
                        >
                          <Eye className="h-4 w-4 mr-1" />
                          View
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleLoadResults(run)}
                        >
                          <FileArchive className="h-4 w-4 mr-1" />
                          Load
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownloadResults(run)}
                        >
                          <Download className="h-4 w-4 mr-1" />
                          JSON
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownloadCSV(run)}
                        >
                          <Download className="h-4 w-4 mr-1" />
                          CSV
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(run.id)}
                          aria-label={`Delete run ${run.id}`}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}

              {filteredHistory.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <Search className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>No results found</p>
                </div>
              )}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>

      {/* Details Dialog */}
      {selectedRun && (
        <Dialog open={showDetails} onOpenChange={setShowDetails}>
          <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{selectedRun.documentName}</DialogTitle>
              <DialogDescription>
                Extraction details from {new Date(selectedRun.timestamp).toLocaleString()}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {/* Summary */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card>
                  <CardContent className="p-4">
                    <div className="text-sm text-muted-foreground">Total</div>
                    <div className="text-2xl font-bold">{selectedRun.totalDocuments}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-sm text-muted-foreground">Success</div>
                    <div className="text-2xl font-bold text-green-500">{selectedRun.successCount}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-sm text-muted-foreground">Errors</div>
                    <div className="text-2xl font-bold text-red-500">{selectedRun.errorCount}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-sm text-muted-foreground">CORS Blocked</div>
                    <div className="text-2xl font-bold text-yellow-500">{selectedRun.corsBlockedCount}</div>
                  </CardContent>
                </Card>
              </div>

              {/* Configuration */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Configuration</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Provider:</span>
                    <span className="font-medium">{selectedRun.provider}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Model:</span>
                    <span className="font-medium">{selectedRun.model}</span>
                  </div>
                  {selectedRun.costInfo && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Cost:</span>
                        <span className="font-medium">
                          ${selectedRun.costInfo.actualCost?.toFixed(4) || selectedRun.costInfo.estimatedCost.toFixed(4)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Tokens:</span>
                        <span className="font-medium">
                          {selectedRun.costInfo.inputTokens + selectedRun.costInfo.outputTokens} total
                        </span>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Results Preview */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Results Preview</CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[200px]">
                    <pre className="text-xs">
                      {JSON.stringify(selectedRun.results.slice(0, 3), null, 2)}
                    </pre>
                    {selectedRun.results.length > 3 && (
                      <p className="text-xs text-muted-foreground mt-2">
                        ... and {selectedRun.results.length - 3} more results
                      </p>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>

              {/* Actions */}
              <div className="flex gap-2">
                <Button onClick={() => handleLoadResults(selectedRun)} className="flex-1">
                  Load Results
                </Button>
                <Button onClick={() => handleDownloadResults(selectedRun)} variant="outline" className="flex-1">
                  Download JSON
                </Button>
                <Button onClick={() => handleDownloadCSV(selectedRun)} variant="outline" className="flex-1">
                  Download CSV
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
