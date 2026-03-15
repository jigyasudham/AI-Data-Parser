# LLM Schema Parser

**Extract structured data from any PDF using LLMs and JSON schemas — with multi-provider support, vision mode, batch processing, and real-time cost tracking.**

---

## What problem does this solve?

Unstructured PDFs are everywhere — contracts, regulatory filings, invoices, property documents, reports. Turning them into structured, queryable data traditionally requires manual effort or brittle rule-based parsers.

This tool lets you define *exactly what you want to extract* as a JSON schema, point it at any PDF (or a batch of hundreds via a spreadsheet), and get back a clean CSV — powered by whichever LLM you choose. It handles scanned documents, multi-page PDFs, image extraction from bounding boxes, QR codes, and rate limiting automatically.

Runs entirely in the browser — no data leaves your machine except to your chosen AI provider.

---

## Tech Stack

- **React 18 + TypeScript** — UI and core logic
- **Vite** — build tooling and dev server
- **Express.js** — local proxy server for Anthropic (CORS workaround) and remote PDF fetching
- **PDF.js** — client-side PDF rendering and text extraction
- **jsQR** — local QR code detection (no external API calls)
- **shadcn/ui + Tailwind CSS** — component library and styling
- **Recharts** — cost analytics visualizations
- **JSZip** — ZIP bundling for extracted images
- **Electron** — optional desktop app packaging
- **Winston** — structured logging (client + server)

**LLM Providers:**

| Provider | Models |
|----------|--------|
| Google Gemini | 2.5 Flash, 2.5 Pro, 3 Pro Preview |
| OpenAI | GPT-4o, GPT-4.1, GPT-5 family |
| Anthropic Claude | Opus 4.6, Sonnet 4.5, Haiku 4.5 |

---

## How it works

```
+------------------------------------------------------------+
|                      Browser (React)                        |
|                                                             |
|  +--------------+  +---------------+  +----------------+  |
|  |Schema Builder|  |  PDF Input    |  | Cost Dashboard |  |
|  |(visual/JSON/ |  | (upload or   |  | (localStorage) |  |
|  | Python dict) |  |  spreadsheet) |  |                |  |
|  +------+-------+  +------+--------+  +----------------+  |
|         +---------------------+                            |
|                               v                            |
|               +-------------------------------+            |
|               |      Extraction Engine        |            |
|               |  1. Extract PDF text          |            |
|               |     or render as images       | vision     |
|               |  2. QR detection (jsQR local) |            |
|               |  3. Call LLM with JSON schema |            |
|               |  4. Parse structured JSON     |            |
|               |  5. Crop bounding-box images  | Canvas API |
|               |  6. Export CSV + ZIP          |            |
|               +---------------+---------------+            |
+-------------------------------+-----------------------------+
                                |
               +----------------+--------------+
               |     Express Proxy             |  :3000
               |  POST /api/anthropic          |  CORS fix
               |  POST /api/fetch-pdf          |  PDF URLs
               +----------------+--------------+
                                |
               +----------------+--------------+
               |      LLM Provider             |
               |  Gemini / OpenAI / Anthropic  |
               +-------------------------------+
```

**Key design decisions:**
- **Client-side first** — API keys are never stored or forwarded; the Express server is a pure CORS proxy
- **Schema-driven** — extraction structure is fully user-defined JSON Schema (also accepts Python dict syntax)
- **Resilient batching** — pause/resume, per-request retries with exponential backoff, multi-key rotation
- **Auto vision mode** — detects scanned PDFs by text density heuristics and switches to image-based extraction automatically

---

## Features

| Feature | Details |
|---------|---------|
| Multi-provider LLM | Gemini, OpenAI, Anthropic — switch mid-session |
| Batch processing | Upload 100s of PDFs or pass a spreadsheet of URLs |
| Vision mode | Renders PDF pages as images for scanned/image-based documents |
| Schema builder | Visual drag-drop editor + JSON/Python dict import + AI generator |
| Image extraction | Crops image regions using bounding box coordinates from LLM output |
| QR detection | Scans for QR codes locally via jsQR — no API call needed |
| Model comparison | Run the same document through up to 4 models simultaneously |
| Cost dashboard | Real-time token usage, cost per model/provider, budget limits |
| Rate limiting | RPM cap, delay, exponential backoff, multi-key rotation |
| State persistence | Auto-saves session to localStorage; survives tab switches and refreshes |
| Export | CSV of all results + ZIP of extracted images |

---

## Setup

### Prerequisites
- Node.js v18+ (or Bun)
- API key from at least one LLM provider

### Installation

```bash
git clone https://github.com/jigyasudham/AI-Data-Parser.git
cd AI-Data-Parser

cp .env.example .env    # only PORT is needed — API keys go in the UI

npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The Express proxy starts automatically on port 3000.

### Build for production

```bash
npm run build     # outputs to dist/
npm run preview   # serve locally
```

### Desktop app (Electron)

```bash
npm run electron          # run as desktop app
npm run build:electron    # package as installable binary
```

---

## Usage

1. **Select input mode** — direct PDF upload, or a spreadsheet (CSV/XLS/XLSX) with a `doc_link` column
2. **Configure LLM** — choose provider + model, paste your API key(s)
3. **Define schema** — use the visual builder, paste JSON, paste Python dict, or auto-generate with AI
4. **Optional settings** — enable Vision Mode (scanned docs), QR detection, image extraction, rate limits
5. **Start extraction** — progress tracked live; pause/resume anytime
6. **Export** — download CSV of all results, or ZIP of extracted images

### Example schema

```json
{
  "type": "object",
  "properties": {
    "parties": {
      "type": "array",
      "items": { "type": "string" },
      "description": "All parties named in the agreement"
    },
    "effective_date": { "type": "string" },
    "total_value":    { "type": "number" },
    "clauses": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "title":   { "type": "string" },
          "summary": { "type": "string" }
        }
      }
    }
  }
}
```

Python dict syntax is also accepted — `True`/`False`/`None`, single quotes, and trailing commas are handled automatically.

### Spreadsheet input format

| `doc_link` | `record_id` *(optional)* | `rera_no` *(optional)* |
|------------|--------------------------|------------------------|
| `https://example.com/doc1.pdf` | `DOC-001` | `REG-2024-001` |

---

## Project Structure

```
src/
+-- components/
|   +-- ExtractionPanel.tsx      # Main UI: provider, schema, input, progress, export
|   +-- SchemaBuilder/           # Visual schema editor + AI generator + import
|   +-- CostAnalytics.tsx        # Usage + cost charts
|   +-- ui/                      # shadcn/ui component library (57 components)
+-- lib/
|   +-- extraction.ts            # Core engine: PDF -> LLM -> structured JSON -> CSV
|   +-- rateLimiter.ts           # RPM cap, backoff, multi-key rotation
|   +-- pdfToImages.ts           # PDF page -> base64 image (vision mode)
|   +-- qrDetector.ts            # Local QR scanning via jsQR
|   +-- boundingBoxExtractor.ts  # Crop images from LLM-returned bounding box coords
|   +-- schemaTemplates.ts       # Built-in schema templates (real estate, invoices, etc.)
|   +-- pythonToJson.ts          # Python dict -> valid JSON converter
|   +-- schemaCleaner.ts         # Schema validation + provider normalization
|   +-- modelPricing.ts          # Token pricing + cost estimation per model
+-- hooks/
|   +-- useCostTracker.ts        # Cost tracking hook (localStorage-backed)
+-- pages/
    +-- Index.tsx                 # App shell + view routing
    +-- CostDashboard.tsx         # Cost analytics page
    +-- AIComparison.tsx          # Side-by-side multi-model comparison
```

---

## What I built / key engineering decisions

- **Provider-agnostic LLM abstraction** — Gemini, OpenAI, and Anthropic each have different JSON Schema constraints (generationConfig, strict mode, tool-use). A normalization layer handles these transparently so the user defines one schema.

- **Python-dict-to-JSON converter** — Built from scratch to let users paste schemas directly from Python codebases without reformatting. Handles `True`/`False`/`None`, single quotes, trailing commas, inline comments, and variable assignments.

- **Scanned PDF auto-detection** — Text density and character ratio heuristics decide whether a PDF is text-selectable or image-based, and automatically enable vision mode.

- **Bounding box image extraction** — LLM returns normalized coordinates; the tool renders the PDF page at 2x scale using Canvas API and crops the region. Supports both LTRB and XYWH coordinate formats.

- **Multi-key rate limiter** — Configurable RPM cap with exponential backoff, per-key tracking, and AbortSignal support for clean cancellation. Rotates across API keys automatically for higher throughput.

- **Session persistence layer** — Uses both `localStorage` (cross-tab, 24h TTL) and `sessionStorage` (tab-local recovery) so extraction state survives refreshes, tab switches, and accidental closes.

- **CORS proxy design** — Anthropic does not allow direct browser calls to its API. A minimal Express server forwards the request without storing the API key, keeping the security model clean.

---

## Security & Privacy

- API keys are entered in the UI and used only for that session — never persisted or sent to this server
- All PDF processing happens client-side (PDF.js runs in the browser)
- The Express server only proxies Anthropic requests and PDF URLs — it reads no document content
- No analytics, no tracking, no external calls except to your chosen LLM provider

---

## License

MIT
