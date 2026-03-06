import { logger } from "./logger";

/**
 * Converts Python dictionary syntax to valid JSON
 * Handles: True/False/None, single quotes, trailing commas, variable assignments
 */
export function parsePythonDict(pythonString: string): any {
  try {
    // First, try parsing as regular JSON
    return JSON.parse(pythonString);
  } catch {
    // If that fails, convert Python syntax to JSON
    let jsonString = pythonString.trim();

    // Step 0: Remove control characters EXCEPT newline (\n=0x0A), carriage return (\r=0x0D), tab (\t=0x09)
    // Pattern breakdown:
    // - \x00-\x08: NULL through BACKSPACE (0-8)
    // - \x0B: Vertical tab (11)
    // - \x0C: Form feed (12)
    // - \x0E-\x1F: Shift out through Unit separator (14-31)
    // - \x7F-\x9F: DEL + C1 controls
    // - \u00AD: Soft hyphen
    // - \u200B-\u200F: Zero-width spaces, joiners, marks
    // - \u2028-\u202F: Line/paragraph separators, narrow spaces
    // - \u205F-\u206F: Mathematical spaces, invisible operators
    // - \uFEFF: Byte order mark
    const controlCharPattern = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\u00AD\u200B-\u200F\u2028-\u202F\u205F-\u206F\uFEFF]/g;
    jsonString = jsonString.replace(controlCharPattern, '');

    // Step 1: Remove Python variable assignment (e.g., "my_schema = {")
    const pythonVarMatch = jsonString.match(/^\s*[a-zA-Z_][a-zA-Z0-9_]*\s*=\s*/);
    if (pythonVarMatch) {
      jsonString = jsonString.substring(pythonVarMatch[0].length);
    }

    // Step 1.5: Remove Python-style comments (# ...)
    jsonString = jsonString.replace(/#.*/g, '');

    // Step 2: Replace Python boolean/null values
    jsonString = jsonString.replace(/\bTrue\b/g, "true");
    jsonString = jsonString.replace(/\bFalse\b/g, "false");
    jsonString = jsonString.replace(/\bNone\b/g, "null");

    // Step 3: Replace single quotes with double quotes
    // Handle escaped quotes first, then replace remaining single quotes
    // This is more reliable than lookbehind assertions
    jsonString = jsonString
      .replace(/\\'/g, '\u0001') // Temporarily replace escaped single quotes
      .replace(/'/g, '"')         // Replace all single quotes with double quotes
      .replace(/\u0001/g, "'");   // Restore as unescaped single quotes (valid in JSON strings)

    // Step 4: Remove trailing commas (Python allows them, JSON doesn't)
    // Multiple passes to handle nested structures
    let prevString;
    let iterations = 0;
    const maxIterations = 10;
    do {
      prevString = jsonString;
      // Remove trailing commas before closing brackets or braces (with any whitespace)
      jsonString = jsonString.replace(/,(\s*[}\]])/g, "$1");
      // Remove multiple consecutive commas
      jsonString = jsonString.replace(/,(\s*,)/g, ",");
      iterations++;
    } while (prevString !== jsonString && iterations < maxIterations);

    // Step 5: Try parsing the converted string
    try {
      return JSON.parse(jsonString);
    } catch (parseError) {
      // If parsing still fails, provide helpful error with context
      const error = parseError as Error;
      logger.error(`Python to JSON conversion failed`, { error: error.message });
      logger.debug(`Converted string snippet`, { snippet: jsonString.substring(0, 500) });
      throw new Error(`Failed to parse Python dict: ${error.message}`);
    }
  }
}

/**
 * Validates and parses schema input (supports both JSON and Python dict syntax)
 */
export function parseSchemaInput(input: string): {
  isValid: boolean;
  schema?: any;
  error?: string;
} {
  if (!input.trim()) {
    return {
      isValid: false,
      error: "Schema cannot be empty",
    };
  }

  try {
    const schema = parsePythonDict(input);
    return {
      isValid: true,
      schema,
    };
  } catch (error) {
    return {
      isValid: false,
      error: error instanceof Error ? error.message : "Invalid schema format",
    };
  }
}
