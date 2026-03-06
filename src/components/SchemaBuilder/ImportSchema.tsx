import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, CheckCircle2, Upload, Sparkles, FileJson, FileCode } from "lucide-react";
import { parseSchemaInput } from "@/lib/pythonToJson";
import { cleanSchemaForAllProviders, schemaToProperties } from "@/lib/schemaUtils";
import { cleanJSONSchema, detectSchemaFormat, type SchemaFormat } from "@/lib/schemaCleaner";
import type { SchemaProperty } from "@/lib/schemaUtils";
import { toast } from "sonner";

interface ImportSchemaProps {
  onImport: (schema: object, properties: SchemaProperty[]) => void;
}

export function ImportSchema({ onImport }: ImportSchemaProps) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [detectedFormat, setDetectedFormat] = useState<SchemaFormat | null>(null);
  const [preview, setPreview] = useState<{
    cleanedSchema: object;
    removedFields: string[];
    transformations: string[];
  } | null>(null);

  const handlePreview = () => {
    if (!input.trim()) {
      setError("Please paste a schema first");
      setPreview(null);
      return;
    }

    const parsed = parseSchemaInput(input);
    if (!parsed.isValid || !parsed.schema) {
      setError(parsed.error || "Invalid schema format");
      setPreview(null);
      return;
    }

    const result = cleanSchemaForAllProviders(parsed.schema);
    setPreview(result);
    setError("");
  };

  const handleImport = () => {
    if (!preview) return;

    const properties = schemaToProperties(preview.cleanedSchema);
    onImport(preview.cleanedSchema, properties);
  };

  const handleClean = () => {
    if (!input.trim()) {
      toast.error("Please paste a schema first");
      return;
    }

    // Use preserveFormat: true to keep Python dict syntax
    const result = cleanJSONSchema(input, { preserveFormat: true });

    if (result.wasModified) {
      setInput(result.cleanedSchema);
      setError("");
      setPreview(null);

      // Check if there are any warnings vs just fixes
      const warnings = result.issues.filter(i => i.startsWith('Warning:'));
      const fixes = result.issues.filter(i => !i.startsWith('Warning:'));

      if (warnings.length > 0 && fixes.length === 0) {
        toast.warning(`Schema has issues: ${warnings.join(', ')}`, {
          duration: 5000,
        });
      } else if (fixes.length > 0) {
        const fixesList = fixes.join(', ');
        if (warnings.length > 0) {
          toast.success(`Schema cleaned! Fixed: ${fixesList}`, {
            description: warnings.join(', '),
            duration: 5000,
          });
        } else {
          toast.success(`Schema cleaned! Fixed: ${fixesList}`, {
            duration: 4000,
          });
        }
      }
    } else {
      // Schema wasn't modified - check if it's valid
      const hasWarnings = result.issues.some(i => i.startsWith('Warning:'));

      if (hasWarnings) {
        toast.warning("Schema has issues that couldn't be auto-fixed", {
          duration: 4000,
        });
      } else {
        toast.success("Schema is valid and clean!", {
          duration: 3000,
        });
      }
    }
  };

  const handleInputChange = (value: string) => {
    setInput(value);
    setError("");
    setPreview(null);

    if (value.trim()) {
      setDetectedFormat(detectSchemaFormat(value));
    } else {
      setDetectedFormat(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Paste an existing schema in JSON or Python dict format. It will be automatically cleaned for universal provider compatibility.
        </p>
        <Textarea
          placeholder={`Paste your schema here...

Example JSON:
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "My Schema",
  "type": "object",
  "properties": {
    "name": { "type": "string" }
  }
}

Or Python dict:
my_schema = {
    "type": "object",
    "properties": {
        "name": {"type": "string"}
    }
}`}
          value={input}
          onChange={(e) => handleInputChange(e.target.value)}
          className="font-mono text-sm min-h-[200px]"
        />

        {/* Format Indicator */}
        {input.trim() && detectedFormat && (
          <div className="flex items-center gap-2 mt-2">
            {detectedFormat.type === 'json' ? (
              <Badge variant="default" className="flex items-center gap-1">
                <FileJson className="h-3 w-3" />
                JSON
              </Badge>
            ) : (
              <Badge variant="secondary" className="flex items-center gap-1 bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300">
                <FileCode className="h-3 w-3" />
                Python Dict
              </Badge>
            )}
            {detectedFormat.variableName && (
              <span className="text-xs text-muted-foreground">
                Variable: <code className="bg-muted px-1 rounded">{detectedFormat.variableName}</code>
              </span>
            )}
          </div>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex gap-2">
        <Button onClick={handleClean} variant="outline" className="flex-1" disabled={!input.trim()}>
          <Sparkles className="h-4 w-4 mr-2" />
          Clean Schema
        </Button>
        <Button onClick={handlePreview} variant="outline" className="flex-1" disabled={!input.trim()}>
          <CheckCircle2 className="h-4 w-4 mr-2" />
          Preview & Validate
        </Button>
      </div>

      {preview && (
        <div className="space-y-4">
          {/* Success State - No modifications needed */}
          {preview.removedFields.length === 0 && preview.transformations.length === 0 && (
            <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4">
              <h4 className="font-medium text-green-600 dark:text-green-400 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                Schema is valid and compatible
              </h4>
              <p className="text-sm text-muted-foreground mt-1">
                No modifications needed - ready to import.
              </p>
            </div>
          )}

          {/* Warning State - Transformations Applied */}
          {(preview.removedFields.length > 0 || preview.transformations.length > 0) && (
            <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4">
              <h4 className="font-medium text-yellow-600 dark:text-yellow-400 mb-2 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                Auto-cleaning applied
              </h4>
              <ul className="text-sm space-y-1 text-muted-foreground">
                {preview.removedFields.map((field, i) => (
                  <li key={`removed-${i}`}>• Removed: {field}</li>
                ))}
                {preview.transformations.map((t, i) => (
                  <li key={`transform-${i}`}>• {t}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Cleaned Schema Preview */}
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Cleaned Schema Preview</h4>
            <pre className="bg-muted rounded-lg p-4 text-xs font-mono overflow-auto max-h-[200px]">
              {JSON.stringify(preview.cleanedSchema, null, 2)}
            </pre>
          </div>

          <Button onClick={handleImport} className="w-full">
            <Upload className="h-4 w-4 mr-2" />
            Import to Visual Builder
          </Button>
        </div>
      )}
    </div>
  );
}
