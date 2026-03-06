/**
 * Schema Cleaner Utility
 * Automatically fixes common JSON schema format issues using context-aware parsing
 */

export interface CleaningOptions {
  preserveFormat?: boolean; // If true, keeps original format (e.g., Python dict syntax)
}

export interface CleaningResult {
  cleanedSchema: string;
  issues: string[];
  wasModified: boolean;
}

export interface SchemaFormat {
  type: 'json' | 'python-dict';
  variableName: string | null;
}

/**
 * Detect the format of the schema input
 */
export function detectSchemaFormat(input: string): SchemaFormat {
  const trimmed = input.trim();

  // Check for Python variable assignment
  const varMatch = trimmed.match(/^\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(\{|\[)/);
  if (varMatch) {
    return { type: 'python-dict', variableName: varMatch[1] };
  }

  // Check for Python keywords (True/False/None)
  if (/\bTrue\b|\bFalse\b|\bNone\b/.test(trimmed)) {
    return { type: 'python-dict', variableName: null };
  }

  return { type: 'json', variableName: null };
}

/**
 * Find all string boundaries in the input (positions of double-quoted strings)
 * This is used to determine if a position is inside a string literal
 */
function findStringBoundaries(input: string): Array<{start: number; end: number}> {
  const boundaries: Array<{start: number; end: number}> = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (ch === '"' || ch === "'") {
      const quoteChar = ch;
      const start = i;
      i++; // skip opening quote
      // Find closing quote, handling escape sequences
      while (i < input.length) {
        if (input[i] === '\\' && i + 1 < input.length) {
          i += 2; // skip escaped character
          continue;
        }
        if (input[i] === quoteChar) {
          break;
        }
        i++;
      }
      boundaries.push({ start, end: i });
    }
    i++;
  }

  return boundaries;
}

/**
 * Check if a position is inside a quoted string
 */
function isInsideString(pos: number, boundaries: Array<{start: number; end: number}>): boolean {
  return boundaries.some(b => pos > b.start && pos <= b.end);
}

/**
 * Remove comments in a context-aware manner (doesn't remove // or # inside strings)
 */
function removeCommentsContextAware(input: string): {
  result: string;
  removedSingleLine: boolean;
  removedMultiLine: boolean;
  removedPython: boolean
} {
  const boundaries = findStringBoundaries(input);
  let result = '';
  let i = 0;
  let removedSingleLine = false;
  let removedMultiLine = false;
  let removedPython = false;

  while (i < input.length) {
    // Check for single-line comment //
    if (input[i] === '/' && input[i + 1] === '/' && !isInsideString(i, boundaries)) {
      removedSingleLine = true;
      // Skip to end of line
      while (i < input.length && input[i] !== '\n') {
        i++;
      }
      continue;
    }

    // Check for multi-line comment /* */
    if (input[i] === '/' && input[i + 1] === '*' && !isInsideString(i, boundaries)) {
      removedMultiLine = true;
      i += 2;
      while (i < input.length - 1 && !(input[i] === '*' && input[i + 1] === '/')) {
        i++;
      }
      i += 2; // skip */
      continue;
    }

    // Check for Python comment #
    if (input[i] === '#' && !isInsideString(i, boundaries)) {
      removedPython = true;
      // Skip to end of line
      while (i < input.length && input[i] !== '\n') {
        i++;
      }
      continue;
    }

    result += input[i];
    i++;
  }

  return { result, removedSingleLine, removedMultiLine, removedPython };
}

/**
 * Convert Python single-quoted strings to double-quoted strings
 * Only converts single quotes that are string delimiters, not apostrophes inside double-quoted strings
 */
function convertPythonQuotesContextAware(input: string): { result: string; converted: boolean } {
  let result = '';
  let inDoubleQuote = false;
  let inSingleQuote = false;
  let converted = false;

  const countPrecedingBackslashes = (str: string, idx: number) => {
    let count = 0;
    let j = idx - 1;
    while (j >= 0 && str[j] === '\\') {
      count++;
      j--;
    }
    return count;
  };

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    // Double quote handling (when not inside a single-quoted Python string)
    if (char === '"' && !inSingleQuote) {
      const escCount = countPrecedingBackslashes(input, i);
      if (escCount % 2 === 0) {
        inDoubleQuote = !inDoubleQuote;
      }
      result += char;
      continue;
    }

    // Single quote delimiter handling (convert delimiter to double quote when appropriate)
    if (char === "'" && !inDoubleQuote) {
      const escCount = countPrecedingBackslashes(input, i);
      if (escCount % 2 === 0) {
        // Toggle single-quote state and convert delimiter to double quote
        inSingleQuote = !inSingleQuote;
        result += '"';
        converted = true;
        continue;
      } else {
        // Escaped single quote - keep as-is
        result += char;
        continue;
      }
    }

    // Inside a single-quoted string, ensure double quotes are escaped
    if (char === '"' && inSingleQuote) {
      const escCount = countPrecedingBackslashes(input, i);
      if (escCount % 2 === 0) {
        // Unescaped double quote - escape it
        result += '\\"';
      } else {
        // Already escaped, keep as-is
        result += char;
      }
      continue;
    }

    // Default: append character
    result += char;
  }

  return { result, converted };
}

/**
 * Clean a JSON schema string by fixing common issues:
 * - Control characters
 * - Python variable assignment (optional based on preserveFormat)
 * - Comments (single-line, multi-line, and Python-style) - context-aware
 * - Single quotes instead of double quotes - context-aware
 * - Trailing commas in objects and arrays
 * - Multiple commas in a row
 *
 * @param schemaString - The schema string to clean
 * @param options - Cleaning options (preserveFormat: keep original format without JSON reformatting)
 */
export function cleanJSONSchema(schemaString: string, options: CleaningOptions = {}): CleaningResult {
  const issues: string[] = [];
  let cleaned = schemaString;
  const original = schemaString;

  // Step 0: Remove control characters EXCEPT newline (\n=0x0A), carriage return (\r=0x0D), tab (\t=0x09)
  const controlCharPattern = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\u00AD\u200B-\u200F\u2028-\u202F\u205F-\u206F\uFEFF]/g;
  if (cleaned.match(controlCharPattern)) {
    cleaned = cleaned.replace(controlCharPattern, '');
    issues.push('Removed invalid control characters');
  }

  // Step 1: Remove Python variable assignment (only if NOT preserving format)
  if (!options.preserveFormat) {
    const pythonVarMatch = cleaned.match(/^\s*[a-zA-Z_][a-zA-Z0-9_]*\s*=\s*(\{|\[)/);
    if (pythonVarMatch) {
      cleaned = cleaned.replace(/^\s*[a-zA-Z_][a-zA-Z0-9_]*\s*=\s*/, '');
      issues.push('Removed Python variable assignment');
    }
  }

  // Step 2: Remove comments using context-aware parsing (preserves // and # inside strings)
  const commentResult = removeCommentsContextAware(cleaned);
  cleaned = commentResult.result;
  if (commentResult.removedSingleLine) {
    issues.push('Removed single-line comments (//)');
  }
  if (commentResult.removedMultiLine) {
    issues.push('Removed multi-line comments (/* */)');
  }
  if (commentResult.removedPython) {
    issues.push('Removed Python-style comments (#)');
  }

  // Step 3: Convert Python keywords (True/False/None) to JSON equivalents
  // Only replace occurrences that are not inside string literals
  const _stringBoundaries = findStringBoundaries(cleaned);

  // True
  let replacedTrue = false;
  cleaned = cleaned.replace(/\bTrue\b/g, function () {
    const args = arguments as any;
    const offset = args[args.length - 2] as number;
    if (!isInsideString(offset, _stringBoundaries)) {
      replacedTrue = true;
      return 'true';
    }
    return arguments[0] as string;
  });
  if (replacedTrue) {
    issues.push('Converted Python True to JSON true');
  }

  // False
  let replacedFalse = false;
  cleaned = cleaned.replace(/\bFalse\b/g, function () {
    const args = arguments as any;
    const offset = args[args.length - 2] as number;
    if (!isInsideString(offset, _stringBoundaries)) {
      replacedFalse = true;
      return 'false';
    }
    return arguments[0] as string;
  });
  if (replacedFalse) {
    issues.push('Converted Python False to JSON false');
  }

  // None
  let replacedNone = false;
  cleaned = cleaned.replace(/\bNone\b/g, function () {
    const args = arguments as any;
    const offset = args[args.length - 2] as number;
    if (!isInsideString(offset, _stringBoundaries)) {
      replacedNone = true;
      return 'null';
    }
    return arguments[0] as string;
  });
  if (replacedNone) {
    issues.push('Converted Python None to JSON null');
  }

  // Step 4: Fix trailing commas in objects and arrays
  if (cleaned.match(/,(\s*)}/)) {
    cleaned = cleaned.replace(/,(\s*)}/g, '$1}');
    issues.push('Removed trailing commas before }');
  }
  if (cleaned.match(/,(\s*)\]/)) {
    cleaned = cleaned.replace(/,(\s*)\]/g, '$1]');
    issues.push('Removed trailing commas before ]');
  }
  if (cleaned.match(/,{2,}/)) {
    cleaned = cleaned.replace(/,{2,}/g, ',');
    issues.push('Fixed multiple consecutive commas');
  }

  // Step 5: Convert single quotes to double quotes using context-aware parsing
  // Only do this if the schema doesn't parse as valid JSON
  try {
    JSON.parse(cleaned);
  } catch {
    const quoteResult = convertPythonQuotesContextAware(cleaned);
    if (quoteResult.converted) {
      cleaned = quoteResult.result;
      issues.push('Converted single quotes to double quotes');
    }
  }

  // Step 6: Final validation and optional formatting
  if (options.preserveFormat) {
    // Skip reformatting - just validate that it parses correctly
    try {
      JSON.parse(cleaned);
      if (issues.length === 0) {
        issues.push('Schema is valid - format preserved');
      }
    } catch (error) {
      // If parsing still fails, keep the cleaned version but note the error
      issues.push(`Warning: Schema may still have issues - ${(error as Error).message}`);
    }
  } else {
    // Default behavior: parse and re-stringify for consistent formatting
    try {
      const parsed = JSON.parse(cleaned);
      cleaned = JSON.stringify(parsed, null, 2);
      if (issues.length === 0) {
        issues.push('Schema is valid - reformatted for consistency');
      }
    } catch (error) {
      // If parsing still fails, keep the cleaned version but note the error
      issues.push(`Warning: Schema may still have issues - ${(error as Error).message}`);
    }
  }

  return {
    cleanedSchema: cleaned,
    issues,
    wasModified: original !== cleaned
  };
}

/**
 * Validate if a string is valid JSON
 */
export function isValidJSON(str: string): boolean {
  try {
    JSON.parse(str);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get JSON error details with line and column information
 */
export function getJSONError(str: string): { message: string; position?: { line: number; column: number } } {
  try {
    JSON.parse(str);
    return { message: 'Valid JSON' };
  } catch (error) {
    const err = error as Error;
    const message = err.message;

    // Try to extract position from error message
    const positionMatch = message.match(/position (\d+)/i);
    if (positionMatch) {
      const position = parseInt(positionMatch[1]);
      const lines = str.substring(0, position).split('\n');
      const line = lines.length;
      const column = lines[lines.length - 1].length + 1;
      return {
        message,
        position: { line, column }
      };
    }

    return { message };
  }
}
