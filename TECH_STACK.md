# LLM Data Extraction Tool — Complete Tech Stack Document

---

## 1. What This Tool Does (Plain English)

This is a **web-based tool that reads documents (PDFs, images, spreadsheets) and extracts structured data from them using AI**. Think of it as: you give it 500 property brochures, tell it what information you want (RERA number, amenities, pricing, photos), and it gives you back a clean spreadsheet + organized images — all automatically.

**Key capabilities:**
- Upload a single PDF or a spreadsheet with 1000+ document links
- Choose which AI model to use (Google Gemini, OpenAI GPT, or Anthropic Claude)
- Define exactly what data to extract using a visual schema builder
- Compare multiple AI models side-by-side to see which performs best
- Automatically detect and crop images from documents (amenities, floor plans, elevations, etc.)
- Detect QR codes in documents
- Track costs per extraction in real-time
- Download results as CSV/JSON + images as ZIP

---

## 2. Tech Stack Summary

### Frontend (What users see and interact with)

| Technology | What it is | Why we use it |
|---|---|---|
| **React 18** | JavaScript UI library by Meta | Industry standard for building interactive web apps |
| **TypeScript** | JavaScript with type safety | Catches bugs before they happen, better code quality |
| **Vite** | Build tool & dev server | Extremely fast development experience, instant page refreshes |
| **Tailwind CSS** | Utility-first CSS framework | Rapid UI styling without writing custom CSS files |
| **shadcn/ui** | Pre-built UI component library (57 components) | Professional-looking buttons, dropdowns, cards, dialogs out of the box |
| **Radix UI** | Accessible UI primitives | Handles complex UI behaviors (dropdowns, modals) correctly |
| **Recharts** | Charting library | Cost analytics and data visualization |
| **React Router** | Page navigation | Handles switching between Extraction, Cost Dashboard, and AI Comparison views |

### Backend (Server that handles API routing)

| Technology | What it is | Why we use it |
|---|---|---|
| **Node.js** | JavaScript runtime for servers | Same language as frontend, simple to maintain |
| **Express 5** | Web server framework | Lightweight, handles API proxying for Claude |

### Document Processing (All runs in the browser)

| Technology | What it is | Why we use it |
|---|---|---|
| **PDF.js** | Mozilla's PDF reader library | Extracts text from PDFs, renders pages as images for AI vision mode |
| **XLSX** | Excel/CSV parser | Reads spreadsheet files with document URLs for batch processing |
| **jsQR** | QR code detector | Finds and reads QR codes in document pages — no external API needed |
| **JSZip** | ZIP file creator | Packages extracted images into downloadable ZIP files |
| **FileSaver** | Browser download helper | Triggers file downloads from the browser |

### AI Providers (External cloud services — the actual intelligence)

| Provider | Models Available | Pricing (per 1M tokens) |
|---|---|---|
| **Google Gemini** | Gemini 2.5 Flash, 2.5 Pro, 3.0 Flash, 3.0 Pro | $0.15 – $10.00 |
| **OpenAI** | GPT-4.1, GPT-4.1 Mini, GPT-4o, GPT-5, GPT-5.1 | $0.40 – $30.00 |
| **Anthropic Claude** | Opus 4.6, Sonnet 4.5, Haiku 4.5 | $0.80 – $75.00 |

---

## 3. How It All Fits Together

```
User's Browser
  │
  ├── React App (the UI)
  │     ├── Upload documents (PDF/Excel/CSV)
  │     ├── Configure: pick AI provider, model, schema
  │     ├── PDF.js extracts text from PDFs locally
  │     ├── Sends text + schema to AI provider's cloud API
  │     ├── Receives structured JSON back
  │     ├── jsQR scans pages for QR codes locally
  │     ├── Crops images from PDFs using bounding box coordinates
  │     └── Displays results + enables CSV/ZIP download
  │
  ├── Express Server (runs alongside on same machine)
  │     └── Proxies requests to Claude API (browser security prevents direct calls)
  │
  └── AI Cloud APIs (Google, OpenAI, Anthropic)
        └── The actual AI processing happens HERE — not on our machine
```

**Important to understand:** Our tool does NOT run AI. It sends documents to Google/OpenAI/Anthropic's servers, they process it with their AI, and send back the results. Our tool's value is in the **pipeline around it** — batch processing, schema management, image extraction, cost tracking, model comparison.

---

## 4. Features Breakdown

### A. Data Extraction (Main Feature)
- Upload a PDF or paste a URL → AI reads it → returns structured data matching your schema
- **Batch mode**: Upload an Excel/CSV with 1000+ rows of document URLs → processes all automatically
- **Multiple API key rotation**: If one key hits rate limits, automatically switches to the next
- **Vision mode**: For scanned PDFs (images, not text) — sends page screenshots to AI instead of text

### B. Schema Builder
- **Visual builder**: Drag-and-drop fields (text, number, array, object) without writing code
- **11 pre-built templates**: RERA details, payment plans, floor plans, sale agreements, photos, amenities, etc.
- **AI-powered generation**: Upload a sample document → AI generates the schema for you
- **Import/export**: Paste existing JSON schema or Python dict

### C. AI Model Comparison (ChatHub-style)
- Run the same document through up to 4 different AI models simultaneously
- Side-by-side results comparison
- See which model extracts better data for your specific use case
- Compare costs per model

### D. Image Extraction
- AI identifies image regions in PDFs and returns bounding box coordinates
- Tool crops those regions into individual image files
- **167 predefined categories** for image naming (Swimming Pool, Gymnasium, Balcony, Master Plan, etc.)
- Images named as `{XID}_{Category}.jpg` for easy organization
- QR codes detected and saved as `{XID}_QR.jpg`
- All images downloadable as a ZIP file

### E. Cost Tracking
- Real-time cost estimation before running extractions
- Per-model pricing for all 15+ models
- Cost dashboard with charts and analytics
- Token usage breakdown (input vs output)

---

## 5. What You Should Know for the Meeting

### "How does the AI work?"
We don't build AI. We use **existing AI APIs** from Google (Gemini), OpenAI (ChatGPT/GPT), and Anthropic (Claude). Our tool is the **orchestration layer** — it takes documents, formats them correctly, sends to AI, parses responses, extracts images, and organizes everything. The AI runs on their cloud servers.

### "What makes this different from just using ChatGPT?"
1. **Batch processing** — 1000 documents at once, not one at a time
2. **Structured output** — returns clean JSON matching your schema, not free-text
3. **Image extraction** — automatically crops and categorizes 167 types of images from PDFs
4. **Model comparison** — test multiple AIs side-by-side to find the best one
5. **Cost optimization** — track exactly what you're spending, switch models to save money
6. **No coding required** — visual interface for everything

### "What are the costs?"
- **Tool itself**: Free (open source, self-hosted)
- **AI API costs**: Pay-per-use to the AI provider. Example: Processing 1000 PDFs with Gemini 2.5 Flash ≈ $1–5 depending on document size
- **Hosting**: Can run on any server or locally on a laptop

### "Is it secure?"
- API keys are stored **only in the user's browser** (localStorage) — never sent to our server
- Documents are processed in the browser — they go directly to the AI provider's API
- The Express server only proxies Claude requests (because of browser security restrictions)
- No database, no user accounts, no data stored on server

### "Can it scale?"
- Currently: Runs in the browser, limited by browser memory (~500-1000 docs per batch)
- Future plan: Move processing to server-side with job queue (SQLite database, background workers) — can handle unlimited documents, survives browser close

### "What's the tech stack in one sentence?"
React + TypeScript frontend, Node.js/Express backend proxy, integrates with Google Gemini, OpenAI, and Anthropic Claude APIs for AI-powered document data extraction with built-in image cropping, QR detection, and batch processing.

---

## 6. Project Stats

| Metric | Value |
|---|---|
| Source files | 87 TypeScript files |
| Lines of code | ~15,000 |
| UI components | 57 (shadcn/ui) + 15 custom |
| Schema templates | 11 pre-built for real estate |
| Image categories | 167 |
| AI models supported | 15+ across 3 providers |
| Dependencies | 40 packages |

---

## 7. Glossary (Terms You Might Hear)

| Term | Meaning |
|---|---|
| **API** | A way for software to talk to other software. We use APIs to send documents to AI services. |
| **API Key** | A password that lets you use an AI service. Each provider gives you one. |
| **Token** | How AI measures text length. ~750 words = 1000 tokens. Pricing is per token. |
| **Schema** | A template that tells AI exactly what data to extract (like a form with blank fields). |
| **JSON** | A standard data format (like a spreadsheet but for computers). |
| **Bounding Box** | Coordinates that define a rectangle on a page — used to crop images from PDFs. |
| **CORS** | A browser security rule that prevents websites from calling certain APIs directly. Why we need a proxy server for Claude. |
| **Proxy** | A middleman server. Browser → our server → Claude API (bypasses CORS). |
| **Rate Limit** | AI providers limit how many requests you can make per minute. Our tool handles this with automatic key rotation and retry. |
| **Vision Mode** | Instead of sending text, sends actual page images to AI — needed for scanned documents. |
| **XID** | A unique document identifier from your spreadsheet, used for naming files. |
| **RERA** | Real Estate Regulatory Authority — the registration number for real estate projects in India. |

---

## 8. Future Roadmap

### Server-Side Processing (3 Phases)
1. **Phase 1**: Move all AI calls to server — eliminates browser CORS issues
2. **Phase 2**: Server-side PDF processing — browser only shows UI
3. **Phase 3**: Full job queue with database — survives browser close, unlimited batch size
