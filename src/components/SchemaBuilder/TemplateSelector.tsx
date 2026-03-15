import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, FileText, Building2, Scale, DollarSign, Heart, Users, BookOpen, ShoppingCart, Newspaper, Truck } from "lucide-react";
import { SCHEMA_TEMPLATES, SchemaTemplate, getTemplatesByCategory, searchTemplates } from "@/lib/schemaTemplates";

interface TemplateSelectorProps {
  onSelect: (schema: object) => void;
  onPreview?: (schema: object | null) => void;
}

const categoryIcons: Record<string, React.ReactNode> = {
  'finance':     <DollarSign className="h-4 w-4" />,
  'legal':       <Scale className="h-4 w-4" />,
  'healthcare':  <Heart className="h-4 w-4" />,
  'hr':          <Users className="h-4 w-4" />,
  'academic':    <BookOpen className="h-4 w-4" />,
  'real-estate': <Building2 className="h-4 w-4" />,
  'e-commerce':  <ShoppingCart className="h-4 w-4" />,
  'media':       <Newspaper className="h-4 w-4" />,
  'logistics':   <Truck className="h-4 w-4" />,
};

const categoryLabels: Record<string, string> = {
  'finance':     'Finance',
  'legal':       'Legal',
  'healthcare':  'Healthcare',
  'hr':          'HR',
  'academic':    'Academic',
  'real-estate': 'Real Estate',
  'e-commerce':  'E-Commerce',
  'media':       'Media',
  'logistics':   'Logistics',
};

export function TemplateSelector({ onSelect, onPreview }: TemplateSelectorProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [previewTemplate, setPreviewTemplate] = useState<SchemaTemplate | null>(null);

  const handlePreview = (template: SchemaTemplate | null) => {
    setPreviewTemplate(template);
    onPreview?.(template?.schema || null);
  };

  const filteredTemplates = searchQuery
    ? searchTemplates(searchQuery)
    : getTemplatesByCategory(selectedCategory);

  return (
    <div className="space-y-4">
      {/* Search and Filter */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search templates..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={selectedCategory} onValueChange={setSelectedCategory}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Templates</SelectItem>
            <SelectItem value="finance">Finance</SelectItem>
            <SelectItem value="legal">Legal</SelectItem>
            <SelectItem value="healthcare">Healthcare</SelectItem>
            <SelectItem value="hr">HR</SelectItem>
            <SelectItem value="academic">Academic</SelectItem>
            <SelectItem value="real-estate">Real Estate</SelectItem>
            <SelectItem value="e-commerce">E-Commerce</SelectItem>
            <SelectItem value="media">Media</SelectItem>
            <SelectItem value="logistics">Logistics</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Template Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[450px] overflow-y-auto pr-2 pb-4">
        {filteredTemplates.map((template) => (
          <div
            key={template.id}
            className="border rounded-lg p-4 hover:border-primary/50 hover:bg-accent/30 transition-colors cursor-pointer"
            onClick={() => handlePreview(template)}
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                {categoryIcons[template.category] ?? <FileText className="h-4 w-4" />}
                <h4 className="font-medium text-sm">{template.name}</h4>
              </div>
              <Badge variant="secondary" className="text-xs">
                {categoryLabels[template.category] ?? template.category}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mb-3 line-clamp-2">
              {template.description}
            </p>
            <div className="flex flex-wrap gap-1 mb-3">
              {template.tags.slice(0, 3).map((tag) => (
                <Badge key={tag} variant="outline" className="text-xs">
                  {tag}
                </Badge>
              ))}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePreview(template);
                }}
              >
                Preview
              </Button>
              <Button
                size="sm"
                className="flex-1"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(template.schema);
                }}
              >
                Use
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Selected template info */}
      {previewTemplate && (
        <div className="border rounded-lg p-3 bg-muted/50 flex items-center justify-between">
          <span className="text-sm">
            Previewing: <strong>{previewTemplate.name}</strong> — see right panel
          </span>
          <Button
            size="sm"
            onClick={() => onSelect(previewTemplate.schema)}
          >
            Use This Template
          </Button>
        </div>
      )}

      {filteredTemplates.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
          <p>No templates found</p>
        </div>
      )}
    </div>
  );
}
