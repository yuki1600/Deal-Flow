# Deal Flow Manager - Quick Start Guide

## 🎯 You Now Have

A fully functional Deal Flow Manager web application with:
- **Backend**: Running on http://localhost:3000
- **Frontend**: Running on http://localhost:5173
- **Database**: SQLite at `backend/prisma/dev.db`
- **AI**: Azure OpenAI GPT-4o configured and ready

## 🚀 What's Running

### Terminal 1: Backend Server
- Express server on port 3000
- Azure OpenAI configured ✓
- All API endpoints active
- Keep this running!

### Terminal 2: Frontend Dev Server  
- React app on port 5173
- Vite dev server with hot reload
- Keep this running!

## 📝 Try It Now!

### Step 1: Open the App
Visit: http://localhost:5173

You'll see:
- "Deal Flow Manager Beta" header
- Stats dashboard (0 deals initially)
- Empty table ready for deals
- "Upload/Sync" button in top right

### Step 2: Upload a Document

1. Click **"Upload/Sync"** button
2. Drag & drop a PDF, PPTX, or DOCX file (or click "Browse Files")
3. Watch the processing status
4. See the extracted deal appear in the table!

### Step 3: Interact with Deals

- **View Summary**: Click "View Summary" to see AI-generated description
- **See Documents**: Click "Documents" dropdown to view source files
- **Search**: Use search box to filter by company name, theme, or country
- **Delete**: Click trash icon to remove a deal
- **Export**: Click "Export to Excel" to download all deals

## 🔧 For Best Results

### Install LibreOffice (for PPTX/DOC conversion)
```bash
# macOS
brew install --cask libreoffice

# Verify
which soffice
```

### Test Files
The app works best with:
- **Pitch decks** (PDF or PPTX)
- **Investment memos**
- **Company profiles**
- **Fundraising documents**

The AI will extract:
- Company name
- Website
- Funding stage
- Year founded
- Country
- Industry theme
- Funding amount
- Summary (4-6 sentences)

## 📊 Check Backend Status

Visit: http://localhost:3000/health

Should return:
```json
{
  "status": "ok",
  "llmConfigured": true,
  "timestamp": "..."
}
```

## 🐛 Troubleshooting

### Backend won't start?
```bash
cd backend
npm install
npx prisma generate
npm run dev
```

### Frontend won't start?
```bash
cd frontend
npm install
npm run dev
```

### Port already in use?
Change port in:
- Backend: `backend/.env` → `PORT=3001`
- Frontend: `frontend/vite.config.ts` → `port: 5174`

### Database errors?
```bash
cd backend
rm -f prisma/dev.db
npx prisma migrate dev --name init
```

## 📁 Project Structure

```
Deal Flow/
├── backend/           # Node.js + Express API
│   ├── src/           # TypeScript source
│   ├── prisma/        # Database schema & migrations
│   ├── uploads/       # Uploaded files
│   └── .env           # Config (Azure OpenAI keys)
│
└── frontend/          # React + Vite SPA
    ├── src/           # React components
    └── vite.config.ts # Proxy to backend
```

## 🎁 What's Included

✅ File upload (drag-and-drop + browse)
✅ AI-powered data extraction (GPT-4o)
✅ Document parsing (PDF, DOCX, PPTX, TXT)
✅ Searchable deals table
✅ Pagination
✅ Excel export
✅ Summary modals
✅ Source document tracking
✅ Stats dashboard
✅ Gmail integration (architecture ready, implementation pending)

## 📖 Full Documentation

See [README.md](file:///Users/ashokraj/Documents/Deal%20Flow/README.md) for complete setup and usage instructions.

See [walkthrough.md](file:///Users/ashokraj/.gemini/antigravity/brain/468cd6e3-f81a-4ad5-9c37-21d270621cd4/walkthrough.md) for detailed implementation notes.

## 🚀 Next Steps

1. **Test with real files**: Upload some pitch decks
2. **Install LibreOffice**: For PPTX/DOC support
3. **Review extraction quality**: Check if GPT-4o extracts data accurately
4. **Add Gmail OAuth**: When ready to sync emails
5. **Customize UI**: Adjust colors, add your branding
6. **Deploy**: When ready, deploy to production

---

**🎉 You're all set! Start uploading documents and let AI do the work!**
