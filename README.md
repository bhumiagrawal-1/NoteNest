# NoteNest — Digital Notes Sharing Platform (GLA University)

**NoteNest** is a full-stack academic notes sharing and peer-review platform built for the **Super 300 Promptathon at GLA University**. It organizes downloadable lecture PDFs by **course, semester, and syllabus unit**, enforces **magic-byte PDF validation** on uploads, provides a **Class Representative moderation workflow**, highlights **Unit Coverage gaps**, and includes a server-backed **Gemini AI Study Assistant**.

---

## Key Features

- **Organized Academic Repository:** Browse, search, and filter peer-reviewed notes by subject, semester, unit, format, and tags, with embedded PDF preview and direct downloads.
- **Unit Coverage & Gap Finder:** Automatically computes syllabus coverage across units (`Missing`, `Low Coverage`, `Well Covered`) from approved notes with quick contribute links.
- **Strict Role-Based Portals:**
  - **Student Portal:** Home dashboard, Browse Notes, My Library (bookmarks & recent views), Unit Coverage, Upload Notes, My Contributions, Note Details, and AI Study Assistant.
  - **Class Representative (Moderator) Portal:** Separate login flow for the Review Queue (approve/reject with required feedback), Reported Notes resolution, and Subjects & Units management.
- **Magic-Byte PDF Security:** Verifies uploaded files on both client (`FileReader`) and server (`POST /api/notes/validate-pdf`) for authentic `%PDF` (`25 50 44 46`) headers, blocking spoofed executables (`4D 5A` / `MZ`) and non-PDF files.
- **AI Study Assistant (`@google/genai`):** Server-side `POST /api/ai/study-aid` (`gemini-4-hydrogen`) generates structured Summaries, Plain-Language Explanations, Exam Definitions, and Revision Questions grounded in extracted PDF text (`pdfjs-dist`), with scanned/image-only PDF detection and automatic fallback mode when no `GEMINI_API_KEY` is configured.
- **Cloud Persistence with Local Fallback:** Persists subjects, units, notes, moderation decisions, bookmarks, reports, and PDF files in **Supabase** (Postgres + `notes-pdfs` Storage bucket), falling back automatically to IndexedDB / `localStorage` + local workspace state when Supabase env vars are unset.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Motion, Lucide React, `pdfjs-dist`
- **Backend:** Express (`server.ts`), `@google/genai`
- **Database & Storage:** Supabase (`@supabase/supabase-js`) with local browser storage fallback

---

## Project Structure

```text
├── server.ts                  # Express server, Vite middleware, PDF validation & Gemini AI routes
├── supabase_schema.sql        # Supabase Postgres schema, RPC, RLS policies, Storage bucket & seed data
├── .env.example               # Environment variable template
├── index.html
├── package.json
└── src/
    ├── App.tsx                # Role-based router & shell
    ├── context/               # Workspace state & Supabase/local sync
    ├── data/                  # Initial GLA University seed curriculum & notes
    ├── lib/                   # Supabase client & database/storage helpers
    ├── pages/                 # Student, CR Moderator, Upload, Browse, Details & AI Assistant pages
    ├── components/            # AppShell, SearchableSelect, ConfirmDialog, atmosphere visuals
    └── utils/                 # Magic-byte PDF validator, pdfjs-dist extractor & PDF export helpers
```

---

## Getting Started

### 1. Prerequisites

- **Node.js** `v22+`
- **npm**

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` (`.env*` is git-ignored so secrets are never pushed):

```bash
cp .env.example .env
```

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Optional | Server-side Gemini API key for live `gemini-4-hydrogen` study aids (falls back to built-in mock mode if unset). |
| `VITE_SUPABASE_URL` | Optional | Your Supabase project URL for cloud Postgres & PDF Storage. |
| `VITE_SUPABASE_ANON_KEY` | Optional | Your Supabase public anonymous key (`anon`). |
| `APP_URL` | Optional | Public URL of the deployed application. |

### 4. (Optional) Set Up Supabase Cloud Persistence

1. Create a project in [Supabase](https://supabase.com/).
2. Open the **SQL Editor** and execute the entire `supabase_schema.sql` script. This creates:
   - Tables: `subjects_units`, `notes`, `bookmarks`, `reports`
   - RPC: `increment_note_downloads`
   - Public Storage bucket: `notes-pdfs`
   - Row-Level Security policies and starter GLA University seed records
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env`.

> If Supabase variables are left blank, the app runs seamlessly using seeded data with browser `localStorage` and IndexedDB storage.

### 5. Run Locally

```bash
# Development server (Express + Vite middleware on http://localhost:3000)
npm run dev

# Type-check & production build
npm run lint
npm run build

# Run production build
NODE_ENV=production npm start
```

---

## Demo Portal Accounts

- **Student Portal:** `bhumi.agrawal_cs26@gla.ac.in` *(Bhumi Agrawal · B.Tech CSE, GLA University)*
- **Class Representative Portal:** `kavya.iyer_cr@gla.ac.in` *(Kavya Iyer · CSE Class Rep)*

---

## Pushing to GitHub

`.gitignore` already excludes `node_modules/`, `dist/`, and `.env*` secret files (while keeping `.env.example`).

```bash
git init
git add .
git commit -m "Initial commit: NoteNest GLA University digital notes platform"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```
