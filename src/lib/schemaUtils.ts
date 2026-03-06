// Schema utility functions for universal provider compatibility

export interface SchemaProperty {
  id: string;
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  required: boolean;
  nullable: boolean;
  description?: string;
  enumValues?: string[];
  items?: SchemaProperty; // For arrays of objects
  itemType?: 'string' | 'number' | 'object'; // For arrays
  properties?: SchemaProperty[]; // For nested objects
}

export interface SchemaValidationResult {
  isCompatible: boolean;
  geminiIssues: string[];
  openaiIssues: string[];
  autoFixableIssues: string[];
}

// Generate unique ID for properties
export function generatePropertyId(): string {
  return `prop_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// Clean schema for universal compatibility across all providers
export function cleanSchemaForAllProviders(schema: any): {
  cleanedSchema: any;
  removedFields: string[];
  transformations: string[];
} {
  const removedFields: string[] = [];
  const transformations: string[] = [];

  function cleanObject(obj: any, path: string = 'root'): any {
    if (!obj || typeof obj !== 'object') return obj;

    const cleaned: any = {};

    for (const [key, value] of Object.entries(obj)) {
      // Remove $schema, title, description at root level
      if (path === 'root' && ['$schema', 'title', 'description'].includes(key)) {
        removedFields.push(`${path}.${key}`);
        continue;
      }

      // Remove title from nested properties for OpenAI strict mode
      // Note: description is kept as it guides LLM extraction and is supported by all providers
      if (key === 'title' && path !== 'root') {
        removedFields.push(`${path}.${key}`);
        continue;
      }

      // Remove minItems, maxItems, minLength, maxLength for OpenAI strict mode
      if (['minItems', 'maxItems', 'minLength', 'maxLength', 'minimum', 'maximum', 'pattern'].includes(key)) {
        removedFields.push(`${path}.${key}`);
        transformations.push(`Removed ${key} from ${path} (not supported in OpenAI strict mode)`);
        continue;
      }

      // Handle type arrays like ["string", "null"]
      if (key === 'type' && Array.isArray(value)) {
        const types = value as string[];
        if (types.length === 2 && types.includes('null')) {
          const nonNullType = types.find(t => t !== 'null');
          cleaned['anyOf'] = [
            { type: nonNullType },
            { type: 'null' }
          ];
          transformations.push(`Converted type array to anyOf at ${path}`);
          continue;
        }
      }

      // Recursively clean nested objects
      if (key === 'properties' && typeof value === 'object') {
        cleaned[key] = {};
        for (const [propKey, propValue] of Object.entries(value as Record<string, any>)) {
          cleaned[key][propKey] = cleanObject(propValue, `${path}.${propKey}`);
        }
        continue;
      }

      if (key === 'items' && typeof value === 'object') {
        cleaned[key] = cleanObject(value, `${path}.items`);
        continue;
      }

      if ((key === 'anyOf' || key === 'oneOf') && Array.isArray(value)) {
        cleaned[key] = value.map((item, i) => cleanObject(item, `${path}.${key}[${i}]`));
        continue;
      }

      cleaned[key] = value;
    }

    // Add additionalProperties: false for objects
    if (cleaned.type === 'object' || cleaned.properties) {
      if (!('additionalProperties' in cleaned)) {
        cleaned.additionalProperties = false;
        transformations.push(`Added additionalProperties: false at ${path}`);
      }
    }

    // Ensure required array exists for objects with properties
    if (cleaned.properties && !cleaned.required) {
      cleaned.required = Object.keys(cleaned.properties);
      transformations.push(`Added required array with all properties at ${path}`);
    }

    return cleaned;
  }

  const cleanedSchema = cleanObject(schema);

  return {
    cleanedSchema,
    removedFields,
    transformations
  };
}

// Convert visual builder properties to JSON schema
export function propertiesToSchema(properties: SchemaProperty[]): object {
  const schemaProperties: Record<string, any> = {};
  const required: string[] = [];

  for (const prop of properties) {
    let propSchema: any = {};

    if (prop.nullable && prop.type === 'string') {
      propSchema = {
        anyOf: [
          { type: 'string' },
          { type: 'null' }
        ]
      };
    } else if (prop.nullable && prop.type === 'number') {
      propSchema = {
        anyOf: [
          { type: 'number' },
          { type: 'null' }
        ]
      };
    } else if (prop.enumValues && prop.enumValues.length > 0) {
      propSchema = {
        type: 'string',
        enum: prop.enumValues
      };
    } else if (prop.type === 'array') {
      if (prop.itemType === 'object' && prop.items) {
        // Array of objects
        const nestedSchema = propertiesToSchema(prop.items.properties || []) as { type: string; properties: Record<string, any>; required: string[]; additionalProperties: boolean };
        propSchema = {
          type: 'array',
          items: nestedSchema.properties && Object.keys(nestedSchema.properties).length > 0
            ? {
                type: 'object',
                ...nestedSchema,
                additionalProperties: false
              }
            : { type: 'string' }
        };
      } else if (prop.itemType === 'object' && prop.properties) {
        // Nested properties directly
        propSchema = {
          type: 'array',
          items: {
            type: 'object',
            ...propertiesToSchema(prop.properties),
            additionalProperties: false
          }
        };
      } else {
        propSchema = {
          type: 'array',
          items: { type: prop.itemType || 'string' }
        };
      }
    } else if (prop.type === 'object' && prop.properties) {
      propSchema = {
        type: 'object',
        ...propertiesToSchema(prop.properties),
        additionalProperties: false
      };
    } else {
      propSchema = { type: prop.type };
    }

    // Add description if present
    if (prop.description) {
      propSchema.description = prop.description;
    }

    schemaProperties[prop.name] = propSchema;

    if (prop.required) {
      required.push(prop.name);
    }
  }

  return {
    type: 'object',
    properties: schemaProperties,
    required,
    additionalProperties: false
  };
}

// Parse JSON schema to visual builder properties
export function schemaToProperties(schema: any): SchemaProperty[] {
  const properties: SchemaProperty[] = [];

  if (!schema || !schema.properties) {
    return properties;
  }

  const requiredFields = schema.required || [];

  for (const [name, propSchema] of Object.entries(schema.properties as Record<string, any>)) {
    const prop: SchemaProperty = {
      id: generatePropertyId(),
      name,
      type: 'string',
      required: requiredFields.includes(name),
      nullable: false
    };

    // Preserve description from any level
    const desc = propSchema.description;
    if (desc) {
      prop.description = desc;
    }

    // Handle anyOf (nullable types)
    if (propSchema.anyOf) {
      const types = propSchema.anyOf.map((t: any) => t.type);
      if (types.includes('null')) {
        prop.nullable = true;
        const nonNullType = types.find((t: string) => t !== 'null');
        prop.type = nonNullType || 'string';
      }
      // Preserve description from anyOf variants
      if (!prop.description) {
        const descVariant = propSchema.anyOf.find((t: any) => t.description);
        if (descVariant) prop.description = descVariant.description;
      }
    } else if (propSchema.enum) {
      prop.type = 'string';
      prop.enumValues = propSchema.enum;
    } else if (propSchema.type === 'array') {
      prop.type = 'array';
      if (propSchema.items?.type === 'object') {
        prop.itemType = 'object';
        prop.properties = schemaToProperties(propSchema.items);
      } else {
        prop.itemType = propSchema.items?.type || 'string';
      }
      // Preserve items description
      if (propSchema.items?.description && !prop.description) {
        prop.description = propSchema.items.description;
      }
    } else if (propSchema.type === 'object') {
      prop.type = 'object';
      prop.properties = schemaToProperties(propSchema);
    } else if (propSchema.type) {
      prop.type = propSchema.type;
    }

    properties.push(prop);
  }

  return properties;
}

// Validate schema for universal compatibility
export function validateUniversalCompatibility(schema: any): SchemaValidationResult {
  const geminiIssues: string[] = [];
  const openaiIssues: string[] = [];
  const autoFixableIssues: string[] = [];

  function checkObject(obj: any, path: string = 'root') {
    if (!obj || typeof obj !== 'object') return;

    // Check for $schema, title, description at root
    if (path === 'root') {
      if (obj.$schema) autoFixableIssues.push('$schema field will be removed');
      if (obj.title) autoFixableIssues.push('title field will be removed');
      if (obj.description) autoFixableIssues.push('description field will be removed');
    }

    // Check type arrays
    if (Array.isArray(obj.type)) {
      autoFixableIssues.push(`type array at ${path} will be converted to anyOf`);
    }

    // Check for missing additionalProperties
    if ((obj.type === 'object' || obj.properties) && !('additionalProperties' in obj)) {
      autoFixableIssues.push(`additionalProperties: false will be added at ${path}`);
    }

    // Check for OpenAI strict mode incompatibilities
    const strictModeFields = ['minItems', 'maxItems', 'minLength', 'maxLength', 'minimum', 'maximum', 'pattern'];
    for (const field of strictModeFields) {
      if (obj[field] !== undefined) {
        openaiIssues.push(`${field} at ${path} not supported in OpenAI strict mode`);
        autoFixableIssues.push(`${field} at ${path} will be removed`);
      }
    }

    // Recurse
    if (obj.properties) {
      for (const [key, value] of Object.entries(obj.properties)) {
        checkObject(value, `${path}.${key}`);
      }
    }
    if (obj.items) {
      checkObject(obj.items, `${path}.items`);
    }
    if (obj.anyOf) {
      obj.anyOf.forEach((item: any, i: number) => checkObject(item, `${path}.anyOf[${i}]`));
    }
  }

  checkObject(schema);

  return {
    isCompatible: geminiIssues.length === 0 && openaiIssues.length === 0,
    geminiIssues,
    openaiIssues,
    autoFixableIssues
  };
}

// Convert property name to valid identifier (camelCase)
export function toValidPropertyName(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/^(\d)/, '_$1')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

// Validate property name
export function isValidPropertyName(name: string): boolean {
  return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name);
}
