# Deal Flow Manager

A full-stack web application for managing VC/PE deal flow with file uploads, Gmail integration (coming soon), and LLM-powered data extraction using Azure OpenAI.

## Features

- 📁 **File Upload**: Upload PDF, PPTX, DOCX, and TXT files from your computer
- 🤖 **AI-Powered Extraction**: Automatically extract structured deal data using Azure OpenAI GPT-4o
- 📊 **Deal Management**: View, search, and manage deals in a comprehensive table
- 📧 **Gmail Integration**: Sync pitch decks directly from your inbox using App Passwords
- 📈 **Export**: Download all deals to Excel format
- 🔄 **File Conversion**: Automatic conversion of PPTX/DOCX to PDF using LibreOffice

## Tech Stack

### Frontend
- React 18 + TypeScript
- Vite
- Tailwind CSS

### Backend
- Node.js + TypeScript
- Express
- Prisma ORM
- SQLite

### AI/ML
- Azure OpenAI (GPT-4o)

### File Processing
- pdf-parse (PDF extraction)
- mammoth (DOCX extraction)
- LibreOffice (PPTX/DOC conversion)

## Prerequisites

1. **Node.js** (v18 or higher)
2. **npm** (v9 or higher)
3. **LibreOffice** (for document conversion)
   - macOS: `brew install --cask libreoffice`
   - Linux: `sudo apt-get install libreoffice`
4. **Azure OpenAI API Key** with GPT-4o access

## Installation

### 1. Clone and Setup

```bash
cd "Deal Flow"
```

### 2. Backend Setup

```bash
cd backend
npm install

# The .env file is already configured with your Azure OpenAI credentials
# If you need to modify it:
# cp .env.example .env
# Then edit .env with your credentials

# Initialize database
npx prisma generate
npx prisma migrate dev --name init

# Start backend server
npm run dev
```

The backend will run on `http://localhost:3000`

### 3. Frontend Setup (in a new terminal)

```bash
cd frontend
npm install

# Start frontend dev server
npm run dev
```

The frontend will run on `http://localhost:5173`

## Environment Variables

### Backend (.env)

Already configured in `/backend/.env`:

```env
DATABASE_URL="file:./dev.db"

# Azure OpenAI
OPENAI_API_BASE="https://pb-open-ai-us-west.openai.azure.com/"
OPENAI_API_KEY="58c84c81a13b465b936555542bbda872"
OPENAI_API_TYPE="azure"
OPENAI_API_VERSION="2025-01-01-preview"
OPENAI_DEPLOYMENT_ID="dev-sd-gpt-4o-excel-3"
OPENAI_MODEL="gpt-4o"

# Server
PORT=3000
FRONTEND_URL="http://localhost:5173"
```

## Usage

### 1. Upload Files

1. Click the **"Upload/Sync"** button in the top right
2. Switch to the **"Upload from Computer"** tab
3. Drag and drop files or click **"Browse Files"**
4. Supported formats: PDF, PPTX, DOCX, TXT
5. Wait for processing (Azure OpenAI will extract deal information)
6. View the extracted deals in the table

### 2. View Deal Information

The table displays:
- Company Name
- Website (clickable link)
- Company Stage (Seed, Series A, etc.)
- Year Founded
- Country of Operations
- Themes/Categories
- Funding Requested
- Processed Date
- Quick Summary (click to view full summary)
- Documents (source files)

### 3. Actions

- **View Summary**: Click to see the AI-generated company summary
- **Documents**: Click to see list of source files
- **Delete**: Click the trash icon to remove a deal
- **Export**: Click "Export to Excel" to download all deals as .xlsx

### 2. Gmail Sync

1. Click the **"Upload/Sync"** button in the top right.
2. Prepare your Gmail account:
    - **Enable IMAP**: Gmail Settings > See all settings > Forwarding and POP/IMAP > Enable IMAP.
    - **App Password**: [Google Account Security](https://myaccount.google.com/security) > 2-Step Verification > App passwords. Create one for "Mail".
3. Enter your **Email address** and the **16-character App Password**.
4. Click **Connect**.
5. The system will automatically scan for unread emails with PDF, PPTX, or DOCX attachments every 5 seconds.

### 3. Search and Filter

Use the search box to filter deals by:
- Company name
- Theme/Category
- Country

## API Endpoints

### Deals
- `GET /api/deals` - Fetch deals with pagination and search
- `DELETE /api/deals/:id` - Delete a deal
- `GET /api/deals/export` - Export deals to Excel

### Upload
- `POST /api/uploads` - Upload and process files

### Gmail Sync
- `GET /api/gmail/status` - Check connection status
- `POST /api/gmail/connect` - Connect a new account (email + appPassword)
- `POST /api/gmail/sync` - Force an immediate sync
- `DELETE /api/gmail/disconnect/:email` - Disconnect an account

### Health
- `GET /health` - Check API and LLM status

## Project Structure

```
Deal Flow/
├── backend/
│   ├── src/
│   │   ├── lib/
│   │   │   ├── db.ts              # Prisma client
│   │   │   ├── llm.ts             # Azure OpenAI integration
│   │   │   └── textExtractor.ts   # File parsing utilities
│   │   ├── routes/
│   │   │   ├── deals.ts           # Deal CRUD endpoints
│   │   │   ├── uploads.ts         # File upload handling
│   │   │   └── gmail.ts           # Gmail sync endpoints
│   │   ├── lib/
│   │   │   ├── gmailSync.ts       # IMAP sync logic
│   │   │   └── socket.ts          # Real-time updates
│   │   └── server.ts              # Express app
│   ├── prisma/
│   │   └── schema.prisma          # Database schema
│   ├── uploads/                   # Uploaded files storage
│   ├── package.json
│   └── .env
│
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── DealsTable.tsx     # Main table component
    │   │   ├── UploadSyncModal.tsx # Upload/sync modal
    │   │   └── SummaryModal.tsx    # Summary viewer
    │   ├── lib/
    │   │   └── api.ts             # API client
    │   ├── App.tsx                # Main app component
    │   └── main.tsx               # Entry point
    ├── package.json
    └── vite.config.ts
```

## How It Works

### File Upload Flow

1. **Upload**: User uploads PDF/PPTX/DOCX files
2. **Conversion**: PPTX/DOCX files are converted to PDF using LibreOffice
3. **Text Extraction**: Text is extracted from PDFs using pdf-parse
4. **LLM Processing**: Text is sent to Azure OpenAI GPT-4o with a structured prompt
5. **Data Extraction**: GPT-4o returns JSON with company details
6. **Storage**: Deal data is saved to SQLite database
7. **Display**: Frontend fetches and displays the deals

### LLM Extraction Prompt

The system uses a carefully crafted prompt to extract:
- Company name
- Website
- Funding stage (Seed, Series A, etc.)
- Year founded
- Country
- Theme/category (Fintech, HealthTech, etc.)
- Funding amount requested
- 4-6 sentence summary

## Troubleshooting

### LibreOffice Not Found

If you see "LibreOffice not found" errors:

```bash
# macOS
brew install --cask libreoffice

# Linux
sudo apt-get install libreoffice

# Verify installation
which soffice
```

### Database Issues

Reset the database:

```bash
cd backend
rm -f prisma/dev.db
npx prisma migrate reset
npx prisma generate
```

### Port Already in Use

Change the port in `.env`:

```env
# Backend
PORT=3001

# Frontend (in vite.config.ts)
server: { port: 5174 }
```

## Future Enhancements

- [x] Gmail IMAP integration with App Passwords
- [ ] Real-time metrics dashboard
- [ ] Advanced filtering and sorting
- [ ] Bulk operations
- [ ] Deal status workflow
- [ ] Team collaboration features
- [ ] Custom fields and tags
- [ ] Integration with CRM systems

## License

MIT
