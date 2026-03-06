import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, ChevronDown, ChevronRight, Trash2, Edit2 } from "lucide-react";
import { SchemaProperty, generatePropertyId } from "@/lib/schemaUtils";
import { PropertyEditor } from "./PropertyEditor";

interface VisualBuilderProps {
  properties: SchemaProperty[];
  onChange: (properties: SchemaProperty[]) => void;
}

interface PropertyRowProps {
  property: SchemaProperty;
  depth: number;
  onEdit: (property: SchemaProperty) => void;
  onDelete: (id: string) => void;
  onAddNested: (parentId: string) => void;
  onUpdateNested: (parentId: string, nestedProps: SchemaProperty[]) => void;
  existingNames: string[];
}

function PropertyRow({ 
  property, 
  depth, 
  onEdit, 
  onDelete, 
  onAddNested,
  onUpdateNested,
  existingNames 
}: PropertyRowProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isEditingNested, setIsEditingNested] = useState(false);

  const hasNested = (property.type === 'array' && property.itemType === 'object') || 
                    property.type === 'object';
  const nestedProperties = property.properties || [];

  const typeLabel = () => {
    if (property.type === 'array') {
      if (property.itemType === 'object') return 'array[object]';
      return `array[${property.itemType || 'string'}]`;
    }
    if (property.enumValues?.length) return 'enum';
    if (property.nullable) return `${property.type}?`;
    return property.type;
  };

  const handleSaveNestedProperty = (newProp: SchemaProperty) => {
    const updatedNested = [...nestedProperties, newProp];
    onUpdateNested(property.id, updatedNested);
    setIsEditingNested(false);
  };

  const handleDeleteNested = (nestedId: string) => {
    const updatedNested = nestedProperties.filter(p => p.id !== nestedId);
    onUpdateNested(property.id, updatedNested);
  };

  const handleEditNested = (updatedProp: SchemaProperty) => {
    const updatedNested = nestedProperties.map(p => 
      p.id === updatedProp.id ? updatedProp : p
    );
    onUpdateNested(property.id, updatedNested);
  };

  return (
    <div className="space-y-1">
      <div 
        className="flex items-center gap-2 p-2 rounded-md hover:bg-accent/50 group"
        style={{ paddingLeft: `${depth * 24 + 8}px` }}
      >
        
        {hasNested ? (
          <button 
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-0.5 hover:bg-accent rounded"
          >
            {isExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        ) : (
          <div className="w-5" />
        )}

        <span className="font-mono text-sm flex-1">{property.name}</span>

        <Badge variant="secondary" className="text-xs font-mono">
          {typeLabel()}
        </Badge>

        {property.required && (
          <Badge variant="outline" className="text-xs">
            required
          </Badge>
        )}

        {property.enumValues?.length ? (
          <Badge variant="outline" className="text-xs max-w-24 truncate">
            {property.enumValues.join(', ')}
          </Badge>
        ) : null}

        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={() => onEdit(property)}
          >
            <Edit2 className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 hover:text-destructive"
            onClick={() => onDelete(property.id)}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {/* Nested Properties */}
      {hasNested && isExpanded && (
        <div className="border-l-2 border-muted ml-4">
          {nestedProperties.map((nested) => (
            <PropertyRow
              key={nested.id}
              property={nested}
              depth={depth + 1}
              onEdit={handleEditNested}
              onDelete={handleDeleteNested}
              onAddNested={onAddNested}
              onUpdateNested={(parentId, props) => {
                const updatedNested = nestedProperties.map(p => 
                  p.id === parentId ? { ...p, properties: props } : p
                );
                onUpdateNested(property.id, updatedNested);
              }}
              existingNames={nestedProperties.map(p => p.name)}
            />
          ))}

          {isEditingNested ? (
            <div className="ml-6 mr-2 my-2">
              <PropertyEditor
                onSave={handleSaveNestedProperty}
                onCancel={() => setIsEditingNested(false)}
                existingNames={nestedProperties.map(p => p.name)}
              />
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="ml-8 my-1 text-muted-foreground"
              onClick={() => setIsEditingNested(true)}
            >
              <Plus className="h-3 w-3 mr-1" />
              Add nested property
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function VisualBuilder({ properties, onChange }: VisualBuilderProps) {
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [editingProperty, setEditingProperty] = useState<SchemaProperty | null>(null);

  const handleAddProperty = (property: SchemaProperty) => {
    onChange([...properties, property]);
    setIsAddingNew(false);
  };

  const handleUpdateProperty = (property: SchemaProperty) => {
    onChange(properties.map(p => p.id === property.id ? property : p));
    setEditingProperty(null);
  };

  const handleDeleteProperty = (id: string) => {
    onChange(properties.filter(p => p.id !== id));
  };

  const handleUpdateNested = (parentId: string, nestedProps: SchemaProperty[]) => {
    onChange(properties.map(p => 
      p.id === parentId ? { ...p, properties: nestedProps } : p
    ));
  };

  const handleEdit = (property: SchemaProperty) => {
    setEditingProperty(property);
    setIsAddingNew(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Properties</h3>
        <Button
          size="sm"
          onClick={() => {
            setIsAddingNew(true);
            setEditingProperty(null);
          }}
          disabled={isAddingNew || editingProperty !== null}
        >
          <Plus className="h-4 w-4 mr-1" />
          Add Property
        </Button>
      </div>

      {/* Property Editor for New/Edit */}
      {(isAddingNew || editingProperty) && (
        <PropertyEditor
          property={editingProperty || undefined}
          onSave={editingProperty ? handleUpdateProperty : handleAddProperty}
          onCancel={() => {
            setIsAddingNew(false);
            setEditingProperty(null);
          }}
          existingNames={properties.map(p => p.name)}
        />
      )}

      {/* Property List */}
      <ScrollArea className="flex-1 border rounded-lg max-h-[400px]">
        <div className="divide-y">
          {properties.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              <p>No properties defined yet.</p>
              <p className="text-sm">Click "Add Property" to get started.</p>
            </div>
          ) : (
            properties.map((property) => (
              <PropertyRow
                key={property.id}
                property={property}
                depth={0}
                onEdit={handleEdit}
                onDelete={handleDeleteProperty}
                onAddNested={(parentId) => {
                  // This will be handled by the PropertyRow internally
                }}
                onUpdateNested={handleUpdateNested}
                existingNames={properties.map(p => p.name)}
              />
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
