import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, XCircle, AlertTriangle, Copy, Check } from "lucide-react";
import { validateUniversalCompatibility } from "@/lib/schemaUtils";

interface SchemaPreviewProps {
  schema: object | null;
  onApply: (schemaString: string) => void;
}

export function SchemaPreview({ schema, onApply }: SchemaPreviewProps) {
  const [copied, setCopied] = useState(false);

  if (!schema) {
    return (
      <div className="h-full flex flex-col">
        <h3 className="text-sm font-medium mb-2">Preview</h3>
        <div className="flex-1 bg-muted rounded-md p-4 font-mono text-xs text-muted-foreground flex items-center justify-center">
          Build your schema to see the preview
        </div>
      </div>
    );
  }

  const schemaString = JSON.stringify(schema, null, 2);
  const validation = validateUniversalCompatibility(schema);

  const handleCopy = () => {
    navigator.clipboard.writeText(schemaString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleApply = () => {
    onApply(schemaString);
  };

  return (
    <div className="h-full flex flex-col gap-3">
      {/* Preview */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Preview</h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleCopy}
          className="h-7 px-2"
        >
          {copied ? (
            <Check className="h-3 w-3 mr-1" />
          ) : (
            <Copy className="h-3 w-3 mr-1" />
          )}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      
      <div className="flex-1 bg-muted rounded-md p-3 font-mono text-xs overflow-auto max-h-[300px]">
        <pre className="whitespace-pre-wrap break-words">{schemaString}</pre>
      </div>

      {/* Compatibility Check */}
      <div className="space-y-2">
        <h3 className="text-sm font-medium">Compatibility</h3>
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs">
            <CheckCircle2 className="h-3 w-3 text-green-500" />
            <span>Gemini: Compatible</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {validation.openaiIssues.length === 0 ? (
              <CheckCircle2 className="h-3 w-3 text-green-500" />
            ) : (
              <AlertTriangle className="h-3 w-3 text-yellow-500" />
            )}
            <span>OpenAI: {validation.openaiIssues.length === 0 ? 'Compatible' : 'Auto-fixed'}</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <CheckCircle2 className="h-3 w-3 text-green-500" />
            <span>Claude: Compatible</span>
          </div>
        </div>

        {validation.autoFixableIssues.length > 0 && (
          <div className="bg-yellow-500/10 border border-yellow-500/20 rounded p-2 text-xs">
            <p className="font-medium text-yellow-600 dark:text-yellow-400 mb-1">
              Auto-fixes applied:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
              {validation.autoFixableIssues.slice(0, 3).map((issue, i) => (
                <li key={i}>{issue}</li>
              ))}
              {validation.autoFixableIssues.length > 3 && (
                <li>...and {validation.autoFixableIssues.length - 3} more</li>
              )}
            </ul>
          </div>
        )}
      </div>

      {/* Apply Button */}
      <Button onClick={handleApply} className="w-full">
        Apply to Extraction Panel
      </Button>
    </div>
  );
}
