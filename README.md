# LLM Data Extraction Tool

## Project Description

A powerful client-side tool for extracting structured data from PDF documents using AI language models. Supports multiple LLM providers (OpenAI, Google Gemini, Landing AI) with customizable JSON schemas, vision mode for scanned documents, and batch processing capabilities.

## Features

- **Multiple LLM Providers**: OpenAI, Google Gemini, and Landing AI support
- **Vision Mode**: Automatic detection and processing of scanned PDFs
- **Batch Processing**: Process multiple documents from file uploads or CSV/Excel files
- **Custom Schemas**: Define your own JSON schemas or generate them with AI
- **QR Code Detection**: Local QR code detection without API calls
- **Image Extraction**: Extract images from bounding boxes in PDFs
- **Cost Estimation**: Real-time cost tracking for API usage
- **Rate Limiting**: Configure API rate limits to avoid quota issues
- **Multiple API Keys**: Support for multiple API keys with automatic failover
- **Export Options**: Export results as CSV or JSON

## Technologies Used

- **Vite** - Fast build tool and dev server
- **TypeScript** - Type-safe JavaScript
- **React** - UI framework
- **shadcn-ui** - Component library
- **Tailwind CSS** - Utility-first CSS framework
- **PDF.js** - PDF parsing and rendering
- **jsQR** - QR code detection

## Installation

### Prerequisites

- Node.js (v18 or higher)
- npm or bun

### Setup

```sh
# Clone the repository
git clone <YOUR_GIT_URL>

# Navigate to the project directory
cd <repo-dir> or cd $(basename <YOUR_GIT_URL> .git)

# Install dependencies
npm install
# or
bun install

# Start the development server
npm run dev
# or
bun run dev
```

## Usage

1. **Select Input Mode**: Choose between file upload or CSV/Excel mode
2. **Configure Provider**: Select your LLM provider and enter API key(s)
3. **Define Schema**: Create or import a JSON schema for data extraction
4. **Upload Documents**: Add PDF files or a spreadsheet with document URLs
5. **Start Extraction**: Click "Start Extraction" to begin processing
6. **Export Results**: Download results as CSV or JSON

## Configuration

### API Keys

You need to provide your own API keys for the LLM providers:

- **OpenAI**: Get from https://platform.openai.com/api-keys
- **Google Gemini**: Get from https://aistudio.google.com/app/apikey
- **Landing AI**: Get from https://landing.ai/

### Rate Limiting

Configure rate limits in the UI to prevent hitting API quotas:
- Enable/disable rate limiting
- Set requests per minute
- Configure delay between requests
- Set max retries and retry delays

## Project Structure

```
src/
├── components/          # React components
│   ├── ExtractionPanel.tsx
│   ├── SchemaBuilder/
│   └── ui/             # shadcn-ui components
├── lib/                # Core logic
│   ├── extraction.ts   # Main extraction engine
│   ├── rateLimiter.ts  # Rate limiting
│   ├── pdfToImages.ts  # PDF processing
│   ├── qrDetector.ts   # QR code detection
│   └── modelPricing.ts # Cost calculation
└── hooks/              # React hooks
    └── useCostTracker.ts
```

## Building for Production

```sh
npm run build
# or
bun run build
```

The built files will be in the `dist/` directory.

## Privacy & Security

- **Client-side only**: All processing happens in your browser
- **No backend server**: Direct API calls to LLM providers
- **Your API keys**: You control and provide your own API keys
- **Local QR detection**: QR codes detected locally without external calls
- **No data storage**: No data is stored on external servers

## License

MIT License
