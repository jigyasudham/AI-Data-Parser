import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LayoutTemplate, Wrench/*, Sparkles, Upload*/ } from "lucide-react";
import { TemplateSelector } from "./TemplateSelector";
import { VisualBuilder } from "./VisualBuilder";
// import { AIGenerator } from "./AIGenerator";
// import { ImportSchema } from "./ImportSchema";
import { SchemaPreview } from "./SchemaPreview";
import { SchemaProperty, propertiesToSchema, schemaToProperties, cleanSchemaForAllProviders } from "@/lib/schemaUtils";

interface SchemaBuilderProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (schema: string) => void;
  apiKey: string;
  provider: 'gemini' | 'openai' | 'anthropic';
  model: string;
  initialSchema?: string;
}

export function SchemaBuilder({ 
  open, 
  onOpenChange, 
  onApply, 
  apiKey: _apiKey,
  provider: _provider,
  model: _model,
  initialSchema 
}: SchemaBuilderProps) {
  const [activeTab, setActiveTab] = useState("templates");
  const [properties, setProperties] = useState<SchemaProperty[]>([]);
  const [currentSchema, setCurrentSchema] = useState<object | null>(null);

  // Update schema when properties change
  useEffect(() => {
    if (properties.length > 0) {
      const schema = propertiesToSchema(properties);
      setCurrentSchema(schema);
    } else {
      setCurrentSchema(null);
    }
  }, [properties]);

  // Load initial schema if provided
  useEffect(() => {
    if (open && initialSchema) {
      try {
        const parsed = JSON.parse(initialSchema);
        const { cleanedSchema } = cleanSchemaForAllProviders(parsed);
        const props = schemaToProperties(cleanedSchema);
        if (props.length > 0) {
          setProperties(props);
          setCurrentSchema(cleanedSchema);
          setActiveTab("visual");
        }
      } catch {
        // Invalid initial schema, ignore
      }
    }
  }, [open, initialSchema]);

  const handleTemplateSelect = (schema: object) => {
    const props = schemaToProperties(schema);
    setProperties(props);
    setCurrentSchema(schema);
    setActiveTab("visual");
  };

  // const handleImport = (schema: object, props: SchemaProperty[]) => {
  //   setProperties(props);
  //   setCurrentSchema(schema);
  //   setActiveTab("visual");
  // };

  // const handleAIGenerate = (schema: object, props: SchemaProperty[]) => {
  //   setProperties(props);
  //   setCurrentSchema(schema);
  //   setActiveTab("visual");
  // };

  const handleApply = (schemaString: string) => {
    onApply(schemaString);
    onOpenChange(false);
    // Reset state
    setProperties([]);
    setCurrentSchema(null);
    setActiveTab("templates");
  };

  const handleClose = () => {
    onOpenChange(false);
    // Reset state
    setProperties([]);
    setCurrentSchema(null);
    setActiveTab("templates");
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-5xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Schema Builder</DialogTitle>
          <DialogDescription>
            Build a universally compatible extraction schema using templates, visual builder, or AI assistance
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 flex gap-4">
          {/* Left Panel - Tabs */}
          <div className="flex-1 min-h-0 flex flex-col">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
              <TabsList className="grid w-full grid-cols-2 flex-shrink-0">
                <TabsTrigger value="templates" className="flex items-center gap-1.5">
                  <LayoutTemplate className="h-4 w-4" />
                  <span className="hidden sm:inline">Templates</span>
                </TabsTrigger>
                <TabsTrigger value="visual" className="flex items-center gap-1.5">
                  <Wrench className="h-4 w-4" />
                  <span className="hidden sm:inline">Visual</span>
                </TabsTrigger>
                {/* <TabsTrigger value="ai" className="flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4" />
                  <span className="hidden sm:inline">AI</span>
                </TabsTrigger>
                <TabsTrigger value="import" className="flex items-center gap-1.5">
                  <Upload className="h-4 w-4" />
                  <span className="hidden sm:inline">Import</span>
                </TabsTrigger> */}
              </TabsList>

              <div className="flex-1 min-h-0 overflow-auto mt-4">
                <TabsContent value="templates" className="m-0 h-full">
                  <TemplateSelector
                    onSelect={handleTemplateSelect}
                    onPreview={(schema) => setCurrentSchema(schema)}
                  />
                </TabsContent>

                <TabsContent value="visual" className="m-0 h-full">
                  <VisualBuilder 
                    properties={properties} 
                    onChange={setProperties} 
                  />
                </TabsContent>

                {/* <TabsContent value="ai" className="m-0 h-full">
                  <AIGenerator
                    apiKey={apiKey}
                    provider={provider}
                    model={model}
                    onGenerate={handleAIGenerate}
                  />
                </TabsContent>

                <TabsContent value="import" className="m-0 h-full">
                  <ImportSchema onImport={handleImport} />
                </TabsContent> */}
              </div>
            </Tabs>
          </div>

          {/* Right Panel - Preview */}
          <div className="w-80 border-l pl-4 flex flex-col min-h-0">
            <SchemaPreview 
              schema={currentSchema} 
              onApply={handleApply} 
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
