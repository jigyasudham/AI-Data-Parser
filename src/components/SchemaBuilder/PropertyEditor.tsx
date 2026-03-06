import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { X, Plus } from "lucide-react";
import { SchemaProperty, generatePropertyId, isValidPropertyName, toValidPropertyName } from "@/lib/schemaUtils";

interface PropertyEditorProps {
  property?: SchemaProperty;
  onSave: (property: SchemaProperty) => void;
  onCancel: () => void;
  existingNames: string[];
}

export function PropertyEditor({ property, onSave, onCancel, existingNames }: PropertyEditorProps) {
  const [name, setName] = useState(property?.name || "");
  const [type, setType] = useState<SchemaProperty['type']>(property?.type || "string");
  const [required, setRequired] = useState(property?.required ?? true);
  const [nullable, setNullable] = useState(property?.nullable ?? false);
  const [enumValues, setEnumValues] = useState<string[]>(property?.enumValues || []);
  const [newEnumValue, setNewEnumValue] = useState("");
  const [itemType, setItemType] = useState<'string' | 'number' | 'object'>(property?.itemType || 'string');
  const [nameError, setNameError] = useState("");

  const handleNameChange = (value: string) => {
    const sanitized = toValidPropertyName(value);
    setName(sanitized);
    
    if (!sanitized) {
      setNameError("Name is required");
    } else if (!isValidPropertyName(sanitized)) {
      setNameError("Invalid name format");
    } else if (existingNames.includes(sanitized) && sanitized !== property?.name) {
      setNameError("Property name already exists");
    } else {
      setNameError("");
    }
  };

  const handleAddEnumValue = () => {
    if (newEnumValue.trim() && !enumValues.includes(newEnumValue.trim())) {
      setEnumValues([...enumValues, newEnumValue.trim()]);
      setNewEnumValue("");
    }
  };

  const handleRemoveEnumValue = (value: string) => {
    setEnumValues(enumValues.filter(v => v !== value));
  };

  const handleSave = () => {
    if (!name || nameError) return;

    const newProperty: SchemaProperty = {
      id: property?.id || generatePropertyId(),
      name,
      type,
      required,
      nullable: type === 'string' || type === 'number' ? nullable : false,
      enumValues: enumValues.length > 0 ? enumValues : undefined,
      itemType: type === 'array' ? itemType : undefined,
      properties: property?.properties
    };

    onSave(newProperty);
  };

  return (
    <div className="space-y-4 p-4 border rounded-lg bg-card max-h-[60vh] overflow-y-auto">
      <div className="flex items-center justify-between sticky top-0 bg-card pb-2 z-10">
        <h4 className="font-medium">{property ? 'Edit Property' : 'Add Property'}</h4>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Property Name */}
        <div className="space-y-2">
          <Label htmlFor="propName">Property Name *</Label>
          <Input
            id="propName"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="e.g., amenityName"
            className={nameError ? "border-destructive" : ""}
          />
          {nameError && (
            <p className="text-xs text-destructive">{nameError}</p>
          )}
        </div>

        {/* Property Type */}
        <div className="space-y-2">
          <Label>Type *</Label>
          <Select value={type} onValueChange={(v) => setType(v as SchemaProperty['type'])}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="string">Text (string)</SelectItem>
              <SelectItem value="number">Number</SelectItem>
              <SelectItem value="boolean">Boolean</SelectItem>
              <SelectItem value="array">Array</SelectItem>
              <SelectItem value="object">Object</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Array Item Type */}
      {type === 'array' && (
        <div className="space-y-2">
          <Label>Array Item Type</Label>
          <Select value={itemType} onValueChange={(v) => setItemType(v as 'string' | 'number' | 'object')}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="string">Text (string)</SelectItem>
              <SelectItem value="number">Number</SelectItem>
              <SelectItem value="object">Object (nested properties)</SelectItem>
            </SelectContent>
          </Select>
          {itemType === 'object' && (
            <p className="text-xs text-muted-foreground">
              After adding this property, expand it to define nested properties.
            </p>
          )}
        </div>
      )}

      {/* Switches */}
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <Switch
            id="required"
            checked={required}
            onCheckedChange={setRequired}
          />
          <Label htmlFor="required" className="cursor-pointer">Required</Label>
        </div>

        {(type === 'string' || type === 'number') && (
          <div className="flex items-center gap-2">
            <Switch
              id="nullable"
              checked={nullable}
              onCheckedChange={setNullable}
            />
            <Label htmlFor="nullable" className="cursor-pointer">Nullable</Label>
          </div>
        )}
      </div>

      {/* Enum Values (for string type) */}
      {type === 'string' && (
        <div className="space-y-2">
          <Label>Enum Values (optional)</Label>
          <div className="flex gap-2">
            <Input
              value={newEnumValue}
              onChange={(e) => setNewEnumValue(e.target.value)}
              placeholder="Add enum value..."
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddEnumValue();
                }
              }}
            />
            <Button type="button" variant="outline" onClick={handleAddEnumValue}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          {enumValues.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {enumValues.map((value) => (
                <div
                  key={value}
                  className="flex items-center gap-1 bg-muted px-2 py-1 rounded text-sm"
                >
                  {value}
                  <button
                    type="button"
                    onClick={() => handleRemoveEnumValue(value)}
                    className="hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            If specified, only these values will be allowed.
          </p>
        </div>
      )}

      {/* Actions */}
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={handleSave} disabled={!name || !!nameError}>
          {property ? 'Update' : 'Add'} Property
        </Button>
      </div>
    </div>
  );
}
