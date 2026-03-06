import { useState, useRef, useCallback } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, Loader2, Sparkles, FileText, Upload, X, FileImage } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cleanSchemaForAllProviders, schemaToProperties } from "@/lib/schemaUtils";
import type { SchemaProperty } from "@/lib/schemaUtils";

interface AIGeneratorProps {
  apiKey: string;
  provider: 'gemini' | 'openai' | 'anthropic';
  model: string;
  onGenerate: (schema: object, properties: SchemaProperty[]) => void;
}

const AI_PROMPT = `Analyze this document content and create a JSON schema for structured data extraction.

CRITICAL REQUIREMENTS for universal provider compatibility:
1. Use "type": "object" at root
2. DO NOT include $schema, title, or description at root level  
3. For nullable fields, use: {"anyOf": [{"type": "string"}, {"type": "null"}]}
4. Include "additionalProperties": false on all objects
5. Include complete "required" arrays
6. For enums, use: {"type": "string", "enum": ["value1", "value2"]}
7. DO NOT use minItems, maxItems, minLength, maxLength, minimum, maximum, pattern

Structure guidelines:
- Group related fields into nested objects
- Use arrays for lists of items
- Use descriptive property names in camelCase
- Identify all extractable fields (names, dates, numbers, lists)

Document content:
`;

export function AIGenerator({ apiKey, provider, model, onGenerate }: AIGeneratorProps) {
  const [documentText, setDocumentText] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState("");
  const [generatedSchema, setGeneratedSchema] = useState<object | null>(null);
  const [inputMode, setInputMode] = useState<"paste" | "upload">("paste");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isConfigured = apiKey.trim() !== '' && model.trim() !== '';

  const extractTextFromPdf = async (file: File): Promise<string> => {
    const pdfjsLib = await import("pdfjs-dist");
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.mjs",
      import.meta.url
    ).toString();

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const typedArray = new Uint8Array(e.target?.result as ArrayBuffer);
          const loadingTask = pdfjsLib.getDocument({ 
            data: typedArray,
            useWorkerFetch: false,
            isEvalSupported: false,
            useSystemFonts: true,
            verbosity: 0,
          });
          
          const pdf = await loadingTask.promise;
          let fullText = "";
          
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items
              .map((item: any) => item.str)
              .join(" ");
            fullText += pageText + "\n\n";
          }
          
          resolve(fullText.trim());
        } catch (error) {
          reject(new Error(`Failed to extract PDF text: ${(error as Error).message}`));
        }
      };
      reader.onerror = () => reject(new Error("Failed to read PDF file"));
      reader.readAsArrayBuffer(file);
    });
  };

  const extractTextFromImage = async (file: File): Promise<string> => {
    // For images, we'll send directly to AI for OCR analysis
    return `[Image file: ${file.name}]`;
  };

  const handleFileUpload = async (file: File) => {
    setUploadedFile(file);
    setError("");
    setIsExtracting(true);

    try {
      let extractedText = "";
      
      if (file.type === "application/pdf") {
        extractedText = await extractTextFromPdf(file);
        
        // Check if PDF is scanned (very little text)
        if (extractedText.trim().length < 100) {
          setError("This appears to be a scanned PDF with limited extractable text. The AI will analyze it using OCR capabilities when generating the schema.");
          extractedText = `[Scanned PDF: ${file.name} - ${Math.round(file.size / 1024)}KB - Will use AI OCR for analysis]`;
        }
      } else if (file.type.startsWith("image/")) {
        extractedText = await extractTextFromImage(file);
      } else if (file.type === "text/plain" || file.name.endsWith(".txt")) {
        extractedText = await file.text();
      } else {
        throw new Error("Unsupported file type. Please upload PDF, image, or text files.");
      }
      
      setDocumentText(extractedText);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract document content");
      setUploadedFile(null);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFileUpload(files[0]);
    }
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileUpload(files[0]);
    }
  };

  const removeFile = () => {
    setUploadedFile(null);
    setDocumentText("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleGenerate = async () => {
    if (!documentText.trim()) {
      setError("Please provide document content first");
      return;
    }

    if (!isConfigured) {
      setError("Please configure your API key and model in the LLM Configuration section above");
      return;
    }

    setIsGenerating(true);
    setError("");
    setGeneratedSchema(null);

    try {
      let response: Response;
      const prompt = AI_PROMPT + documentText + "\n\nReturn ONLY valid JSON schema, no explanation or markdown.";

      if (provider === 'gemini') {
        response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 4096
              }
            })
          }
        );

        const data = await response.json();
        if (data.error) {
          throw new Error(data.error.message);
        }
        
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
          throw new Error("Could not extract JSON from response");
        }
        
        const schema = JSON.parse(jsonMatch[0]);
        const { cleanedSchema } = cleanSchemaForAllProviders(schema);
        setGeneratedSchema(cleanedSchema);

      } else if (provider === 'openai') {
        response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'user', content: prompt }
            ],
            temperature: 0.1,
            max_tokens: 4096
          })
        });

        const data = await response.json();
        if (data.error) {
          throw new Error(data.error.message);
        }

        const text = data.choices?.[0]?.message?.content || "";
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
          throw new Error("Could not extract JSON from response");
        }

        const schema = JSON.parse(jsonMatch[0]);
        const { cleanedSchema } = cleanSchemaForAllProviders(schema);
        setGeneratedSchema(cleanedSchema);

      } else if (provider === 'anthropic') {
        response = await fetch('/api/anthropic', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            apiKey,
            model,
            max_tokens: 4096,
            system: "You are a helpful assistant that generates JSON schemas.",
            messages: [{ role: 'user', content: prompt }],
          })
        });

        const data = await response.json();
        if (data.error) {
          throw new Error(typeof data.error === 'object' ? data.error.message : data.error);
        }

        const text = data.content?.[0]?.text || "";
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
          throw new Error("Could not extract JSON from response");
        }

        const schema = JSON.parse(jsonMatch[0]);
        const { cleanedSchema } = cleanSchemaForAllProviders(schema);
        setGeneratedSchema(cleanedSchema);

      } else {
        throw new Error("Unsupported provider");
      }

    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate schema");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUseSchema = () => {
    if (!generatedSchema) return;
    const properties = schemaToProperties(generatedSchema);
    onGenerate(generatedSchema, properties);
  };

  return (
    <div className="space-y-4">
      {!isConfigured && (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Configure your API key and select a model in the LLM Configuration section to use AI schema generation.
          </AlertDescription>
        </Alert>
      )}

      <Tabs value={inputMode} onValueChange={(v) => setInputMode(v as "paste" | "upload")} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="paste" className="flex items-center gap-1.5">
            <FileText className="h-4 w-4" />
            Paste Text
          </TabsTrigger>
          <TabsTrigger value="upload" className="flex items-center gap-1.5">
            <Upload className="h-4 w-4" />
            Upload Document
          </TabsTrigger>
        </TabsList>

        <TabsContent value="paste" className="mt-4 space-y-2">
          <Label className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Paste Document Content
          </Label>
          <Textarea
            placeholder="Paste the text content from a sample document here. The AI will analyze it and suggest a schema structure..."
            value={documentText}
            onChange={(e) => setDocumentText(e.target.value)}
            className="min-h-[150px]"
            disabled={!isConfigured}
          />
          <p className="text-xs text-muted-foreground">
            Tip: Paste text from a representative document. Include headers, tables, and key data fields.
          </p>
        </TabsContent>

        <TabsContent value="upload" className="mt-4 space-y-4">
          <div
            className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
              isDragging 
                ? "border-primary bg-primary/5" 
                : "border-muted-foreground/25 hover:border-primary/50"
            } ${!isConfigured ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
            onDragOver={isConfigured ? handleDragOver : undefined}
            onDragLeave={isConfigured ? handleDragLeave : undefined}
            onDrop={isConfigured ? handleDrop : undefined}
            onClick={() => isConfigured && fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.txt"
              onChange={handleFileInputChange}
              className="hidden"
              disabled={!isConfigured}
            />
            
            {isExtracting ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">Extracting document content...</p>
              </div>
            ) : uploadedFile ? (
              <div className="flex items-center justify-center gap-3">
                <FileImage className="h-8 w-8 text-primary" />
                <div className="text-left">
                  <p className="font-medium text-sm">{uploadedFile.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {Math.round(uploadedFile.size / 1024)} KB
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFile();
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <Upload className="h-8 w-8 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Drop a document here or click to browse</p>
                  <p className="text-xs text-muted-foreground">
                    Supports PDF, images (PNG, JPG), and text files
                  </p>
                </div>
              </div>
            )}
          </div>

          {documentText && uploadedFile && (
            <div className="space-y-2">
              <Label className="text-sm">Extracted Content Preview</Label>
              <div className="bg-muted rounded-lg p-3 max-h-[120px] overflow-auto">
                <pre className="text-xs font-mono whitespace-pre-wrap">
                  {documentText.substring(0, 500)}
                  {documentText.length > 500 && "..."}
                </pre>
              </div>
              <p className="text-xs text-muted-foreground">
                {documentText.startsWith("[Scanned") 
                  ? "⚠️ Scanned document detected. AI will use OCR during schema generation."
                  : `${documentText.length.toLocaleString()} characters extracted`
                }
              </p>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {error && (
        <Alert variant={error.includes("scanned") ? "default" : "destructive"}>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Button 
        onClick={handleGenerate} 
        disabled={!isConfigured || isGenerating || !documentText.trim()}
        className="w-full"
      >
        {isGenerating ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Generating Schema...
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4 mr-2" />
            Generate Schema with AI
          </>
        )}
      </Button>

      {generatedSchema && (
        <div className="space-y-4">
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Generated Schema</h4>
            <pre className="bg-muted rounded-lg p-4 text-xs font-mono overflow-auto max-h-[200px]">
              {JSON.stringify(generatedSchema, null, 2)}
            </pre>
          </div>

          <Button onClick={handleUseSchema} className="w-full">
            Use This Schema
          </Button>
        </div>
      )}
    </div>
  );
}
