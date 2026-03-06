# LLM Data Extraction Panel - User Guide

## Overview

This panel extracts structured data from documents (PDFs or links) using LLM APIs with customizable JSON schemas. All processing happens client-side with direct API calls - no data is stored on any server.

## Getting Started

### 1. LLM Configuration

**Provider Selection:**
- **Gemini (Google)**: Requires API key and model name (e.g., `gemini-2.5-flash-preview-09-2025`)
- **OpenAI**: Requires API key and model name (e.g., `gpt-4o`, `gpt-4o-mini`)
- **Landing AI**: Requires API key only (model is handled by platform)

**Document Name**: A label for this batch (e.g., "Lease Agreement") - appears in the first column of your CSV output.

### 2. Extraction Schema

**Schema (Required)**: Define the structure of data to extract. The LLM will return data matching this exact structure. Supports both JSON and Python dictionary formats.

Example schema for property documents (JSON format):
```json
{
  "type": "object",
  "properties": {
    "amenities": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "manageSpecifications": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "category": { "type": "string" },
          "details": { "type": "string" }
        }
      }
    },
    "totalUnits": {
      "type": "number"
    }
  }
}
```

**Python Dictionary Format** (also supported):
```python
{
    'type': 'object',
    'properties': {
        'amenities': {
            'type': 'array',
            'items': {
                'type': 'string'
            }
        },
        'manageSpecifications': {
            'type': 'array',
            'items': {
                'type': 'object',
                'properties': {
                    'specificationName': {'type': 'string'},
                    'specificationValues': {
                        'type': 'array',
                        'items': {'type': 'string'}
                    }
                },
                'required': ['specificationName', 'specificationValues'],
            }
        }
    },
    'required': ['manageSpecifications']
}
```

**Python Dict Features:**
- Use `True`, `False`, `None` instead of JSON's `true`, `false`, `null`
- Single quotes `'` work in addition to double quotes `"`
- Trailing commas are automatically handled

**System Prompt (Optional)**: Additional instructions for the LLM.

Example: "Act as a real estate analyst. Extract key property information with precision. Focus on amenities, specifications, and unit counts."

### 3. Document Input

**Option A: PDF Upload**
- Upload multiple PDF files
- XID/RERA number is automatically extracted from filename (without .pdf extension)
- Example: `RERA-90123.pdf` → XID/RERA No. = `RERA-90123`

**Option B: CSV Links**
- Upload a CSV file with document links
- **Required columns:**
  - `doc_link`: URL to the document
  - `xid_rera_no`: Unique identifier for the document

Example CSV:
```csv
doc_link,xid_rera_no
https://example.com/doc1.pdf,RERA-90123
https://example.com/doc2.pdf,RERA-90124
```

## Processing

1. Click **"Start Extraction"** to begin processing
2. The panel will:
   - Validate all required fields
   - Loop through each document
   - Call the LLM API with your schema
   - Parse the structured JSON response
   - Display processing status

## Output CSV Format

The generated CSV includes:

**Fixed Columns:**
1. **Doc Name**: The document name you specified
2. **XID/RERA No.**: Unique identifier from filename or CSV
3. **Status**: `SUCCESS` or `ERROR`

**Dynamic Columns:**
- One column for each top-level property in your JSON schema
- Arrays are formatted as newline-separated strings for readability

Example output:
```csv
Doc Name,XID/RERA No.,Status,amenities,manageSpecifications,totalUnits
Lease Agreement,RERA-90123,SUCCESS,"Swimming Pool
Gymnasium
Play Area","Flooring: Premium vitrified tiles; Anti-skid ceramic tiles
Plumbing: Branded CP fittings; Concealed system",150
```

## Data Security

- **All processing happens locally in your browser**
- API calls go directly from your browser to the LLM provider
- No data is stored on any server
- Your API keys are only used for the current session

## Troubleshooting

**Validation Errors:**
- Ensure API key is provided
- For Gemini/OpenAI, model name is required
- Schema must be valid (supports both JSON and Python dict syntax)
- At least one document must be provided

**Processing Errors:**
- Check your API key is valid and has credits
- Verify the model name is correct
- Ensure JSON Schema is properly formatted
- For CSV mode, verify column names are correct

**CSV Output Issues:**
- If arrays look incorrect, check your JSON Schema structure
- Newlines in cells are intentional for readability
- Open CSV in Excel/Sheets for proper formatting

## API Key Security

- Never share your API keys
- API keys are only stored in browser memory during your session
- Clear your browser data to remove all session information
- Consider using API keys with usage limits for testing

## Cost Considerations

- Each document requires one LLM API call
- Cost depends on your provider's pricing
- Monitor your API usage through your provider's dashboard
- Consider using smaller/cheaper models for testing
