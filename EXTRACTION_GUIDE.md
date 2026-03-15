# LLM Schema Parser — User Guide

## Overview

This tool extracts structured data from PDF documents using LLM APIs and user-defined JSON schemas.
All processing is **client-side** — API calls go directly from your browser to the provider. No documents or extracted data are sent to any intermediate server.

---

## 1. LLM Configuration

**Provider Selection:**
- **Gemini (Google)** — API key from [Google AI Studio](https://aistudio.google.com/app/apikey)
- **OpenAI** — API key from [OpenAI Platform](https://platform.openai.com/api-keys)
- **Anthropic (Claude)** — API key from [Anthropic Console](https://console.anthropic.com)

**Multiple API Keys:** Paste multiple keys (one per line) to enable automatic key rotation and higher throughput.

**Document Name:** A label for this batch (e.g., `Invoice Q1 2025`). Appears as the first column in your CSV output.

---

## 2. Extraction Schema

Define what you want to extract as a JSON Schema. The LLM will return JSON matching your structure exactly.

Both **JSON** and **Python dictionary** formats are accepted.

### JSON example

```json
{
  "type": "object",
  "properties": {
    "invoice_number": { "type": "string" },
    "issue_date":     { "type": "string" },
    "total_amount":   { "type": "number" },
    "line_items": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "description": { "type": "string" },
          "quantity":    { "type": "number" },
          "unit_price":  { "type": "number" }
        }
      }
    }
  }
}
```

### Python dict example

```python
{
    'type': 'object',
    'properties': {
        'invoice_number': {'type': 'string'},
        'total_amount':   {'type': 'number'},
        'line_items': {
            'type': 'array',
            'items': {
                'type': 'object',
                'properties': {
                    'description': {'type': 'string'},
                    'unit_price':  {'type': 'number'},
                },
                'required': ['description', 'unit_price'],
            }
        }
    },
    'required': ['invoice_number', 'total_amount']
}
```

Python dict features handled automatically:
- `True`, `False`, `None` converted to JSON equivalents
- Single quotes accepted
- Trailing commas stripped
- Inline comments removed

### System Prompt (optional)

Additional instructions for the LLM. Example:
```
Extract all monetary values in USD. If a field is not present in the document, return null.
```

---

## 3. Document Input

### Option A — PDF Upload

- Upload one or more PDF files directly
- The filename (without `.pdf`) is used as the document identifier in output
- Scanned PDFs are auto-detected and switched to Vision Mode

### Option B — Spreadsheet with Links

Upload a CSV, XLS, or XLSX file. The tool fetches each PDF URL and processes it.

**Required column:**

| Column | Description |
|--------|-------------|
| `doc_link` | URL pointing to the PDF |

**Optional columns:**

| Column | Description |
|--------|-------------|
| `record_id` | Unique identifier for the document (shown in output) |
| `rera_no` | Secondary identifier (regulatory number or any label) |

Example CSV:
```csv
doc_link,record_id,rera_no
https://example.com/contracts/001.pdf,DOC-001,REG-2024-001
https://example.com/contracts/002.pdf,DOC-002,REG-2024-002
```

---

## 4. Output CSV Format

| Column | Description |
|--------|-------------|
| **Doc Name** | The document label you specified |
| **ID / RERA No.** | Identifier from filename or spreadsheet |
| **Status** | `SUCCESS`, `ERROR`, or `CORS_BLOCKED` |
| *(schema fields)* | One column per top-level property in your schema |

Arrays are rendered as newline-separated strings for readability in Excel/Sheets.

---

## 5. Vision Mode

Enable to process **scanned or image-based PDFs** (not text-selectable).

- Each page is rendered as an image and sent to the LLM
- Auto-enabled when a scanned PDF is detected
- Requires a multimodal model (Gemini Flash, GPT-4o, Claude Opus/Sonnet)

---

## 6. Image Extraction (Bounding Boxes)

If your schema includes bounding box coordinates, the tool will automatically crop and export those image regions.

Supported formats in LLM output:
- `{ boundingBoxLTRB: [L, T, R, B], pageNumber: N }` — normalized 0-1 coordinates
- `{ bounding_box: { x, y, width, height }, page_number: N }` — XYWH format

Extracted images are downloadable as a ZIP file.

---

## 7. QR Code Detection

Enable **QR Detection** to scan for QR codes in PDFs before LLM extraction.

- Runs locally using [jsQR](https://github.com/cozmo/jsQR) — no API call
- Scans the first 5 pages by default
- Returns bounding box coordinates for each detected QR code

---

## 8. Rate Limiting

Configure to avoid hitting API quotas:

| Setting | Description |
|---------|-------------|
| Requests per minute | Hard cap on LLM API calls |
| Delay between requests | Fixed pause between documents |
| Max retries | How many times to retry a failed call |
| Retry delay | Initial backoff (doubles on each retry) |

---

## 9. Cost Tracking

The **Cost Dashboard** shows:
- Estimated and actual token usage per run
- Per-model and per-provider cost breakdown
- Daily / monthly totals

All cost data is stored in `localStorage` — no external calls.

---

## 10. Model Comparison

The **AI Comparison** tab lets you run the same document through up to 4 models simultaneously and compare results side-by-side — useful for choosing the best model for your document type.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| "API key invalid" | Verify the key matches the selected provider |
| "Model not found" | Check the exact model ID in the provider docs |
| Scanned PDF returns empty | Enable Vision Mode |
| Spreadsheet: "No links found" | Ensure the sheet has a `doc_link` column |
| CORS blocked | Happens on some PDFs — the built-in Express proxy handles this automatically when running locally |
| JSON parse error in schema | Use the Schema Builder or paste in the JSON validator |

---

## Security & Privacy

- API keys are entered in the UI — they are never stored server-side or in cookies
- PDF content is sent only to your selected LLM provider
- All other processing (PDF rendering, QR detection, image cropping) happens in your browser
- Clearing browser data removes all session information
