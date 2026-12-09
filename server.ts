import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'notenest-state.json');

const app = express();
app.use(express.json({ limit: '5mb' }));

// Ensure malformed JSON request bodies return JSON instead of HTML
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (err && typeof err === 'object' && 'status' in err && (err as { status?: number }).status === 400) {
    if (req.path.startsWith('/api/')) {
      res.status(400).json({ code: 'INVALID_JSON_BODY', error: 'Invalid JSON request payload.' });
      return;
    }
  }
  next(err);
});

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  maxRetries = 1
) {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /429|503|UNAVAILABLE|RESOURCE_EXHAUSTED|ECONNRESET|ETIMEDOUT/i.test(msg);
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 450 * (attempt + 1)));
    }
  }
  throw lastError;
}

app.get('/api/health', (_req: Request, res: Response) => {
  const configured = Boolean(
    process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
  );
  res.json({ ok: true, service: 'notenest-api', geminiConfigured: configured });
});

app.get('/api/state', (_req: Request, res: Response) => {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      res.json({ state: JSON.parse(raw) });
      return;
    }
    res.json({ state: null });
  } catch (err) {
    console.error('Failed to read state file:', err);
    res.status(500).json({ error: 'Unable to load saved workspace state.' });
  }
});

app.put('/api/state', (req: Request, res: Response) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      res.status(400).json({ error: 'Invalid state payload.' });
      return;
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(payload, null, 2), 'utf-8');
    res.json({ saved: true });
  } catch (err) {
    console.error('Failed to write state file:', err);
    res.status(500).json({ error: 'Unable to persist workspace state.' });
  }
});

app.post('/api/notes/validate-pdf', (req: Request, res: Response) => {
  const body = req.body as {
    filename?: string;
    fileName?: string;
    sizeBytes?: number;
    headerHex?: string;
  };

  const filename = (body?.filename || body?.fileName || '').trim();
  const sizeBytes = Number(body?.sizeBytes || 0);
  const normalizedHex = (body?.headerHex || '').replace(/\s+/g, '').toUpperCase();

  if (!filename || sizeBytes <= 0 || normalizedHex.length < 8) {
    res.status(400).json({
      valid: false,
      code: 'INVALID_PDF_PAYLOAD',
      error: 'Missing or unreadable PDF header bytes. Expected %PDF (25 50 44 46).',
    });
    return;
  }

  if (sizeBytes > 25 * 1024 * 1024) {
    res.status(400).json({
      valid: false,
      code: 'FILE_TOO_LARGE',
      error: 'PDF exceeds the 25 MB maximum upload size.',
    });
    return;
  }

  if (normalizedHex.startsWith('4D5A')) {
    res.status(400).json({
      valid: false,
      code: 'EXECUTABLE_SIGNATURE_MZ',
      error: `Security Alert: Rejected "${filename}". Windows executable header MZ (4D 5A) detected disguised as a PDF.`,
    });
    return;
  }

  if (!normalizedHex.startsWith('25504446') || !filename.toLowerCase().endsWith('.pdf')) {
    res.status(400).json({
      valid: false,
      code: 'INVALID_PDF_SIGNATURE',
      error: `Security Alert: Rejected "${filename}". Expected %PDF (25 50 44 46) header, received ${normalizedHex.slice(0, 8)}.`,
    });
    return;
  }

  res.json({
    valid: true,
    signature: '25 50 44 46 (%PDF)',
    filename,
  });
});

app.post('/api/ai/study-aid', async (req: Request, res: Response) => {
  const body = req.body as {
    mode?: string;
    note?: {
      title?: string;
      subject?: string;
      semester?: string;
      unit?: string;
      filename?: string;
      description?: string;
      rawPdfText?: string;
      hasReadableText?: boolean;
      pagesContent?: Array<{ heading?: string; body?: string; codeOrFormula?: string; subBody?: string }>;
    };
  };

  const mode = body?.mode;
  const note = body?.note;

  if (!mode || !note || !note.title) {
    res.status(400).json({ code: 'INVALID_REQUEST', error: 'Missing required note details or study mode.' });
    return;
  }

  const validModes = ['summary', 'explain', 'definitions', 'questions'];
  if (!validModes.includes(mode)) {
    res.status(400).json({ code: 'UNSUPPORTED_MODE', error: 'Unsupported study mode requested.' });
    return;
  }

  const pagesText = (note.pagesContent || [])
    .map(
      (p, idx) =>
        `Page ${idx + 1} - ${p.heading || ''}\n${p.body || ''}\n${p.subBody ? `${p.subBody}\n` : ''}${p.codeOrFormula ? `Code/Formula:\n${p.codeOrFormula}` : ''}`
    )
    .join('\n\n')
    .trim();

  const rawExtracted = note.rawPdfText?.trim() || '';
  const hasAnyExtractablePdfContent = rawExtracted.length >= 20 || pagesText.length >= 20;

  if (note.hasReadableText === false || !hasAnyExtractablePdfContent) {
    res.status(422).json({
      code: 'SCANNED_PDF_NO_TEXT',
      error:
        'This PDF appears to be scanned or image-only with no extractable text. Readable text or OCR is required before AI study aids can be generated.',
    });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      code: 'GEMINI_NOT_CONFIGURED',
      error:
        'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable live AI generation.',
    });
    return;
  }

  const combinedPdfBody = rawExtracted && pagesText
    ? `${rawExtracted}\n\n${pagesText}`
    : rawExtracted || pagesText;

  const noteContext = [
    `Title: ${note.title}`,
    `Subject: ${note.subject || 'Engineering'} (${note.semester || 'Semester 1'}, ${note.unit || 'Unit 1'})`,
    `PDF File: ${note.filename || 'lecture_notes.pdf'}`,
    `Description: ${note.description || ''}`,
    `Extracted PDF Content:\n${combinedPdfBody}`,
  ].join('\n');

  const systemInstruction =
    'You are an academic study assistant for university students. ' +
    'Base your response strictly on the provided lecture note PDF content and syllabus unit—never give generic study advice unrelated to the text. ' +
    'Be concise, exam-oriented, technically accurate, and clear.';

  try {
    let promptText = '';
    let schema: Record<string, unknown> = {};

    if (mode === 'summary') {
      promptText = `Create a structured executive summary strictly from this note (${note.unit || 'Unit'}). Include 3 to 4 crisp bullet points covering the core theorems, syntax, or concepts from the PDF.\n\n${noteContext}`;
      schema = {
        type: Type.OBJECT,
        properties: {
          heading: { type: Type.STRING, description: 'Short section heading like Unit 3 Executive Summary' },
          bullets: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                term: { type: Type.STRING, description: 'Bold lead-in concept name' },
                detail: { type: Type.STRING, description: 'Concise 1-2 sentence explanation from the PDF' },
              },
              required: ['term', 'detail'],
            },
          },
        },
        required: ['heading', 'bullets'],
      };
    } else if (mode === 'explain') {
      promptText = `Explain the key concepts in this note PDF in plain, intuitive language. Include a relatable real-world analogy and 2 concise explanation paragraphs grounded in the PDF.\n\n${noteContext}`;
      schema = {
        type: Type.OBJECT,
        properties: {
          heading: { type: Type.STRING, description: 'Short heading like Plain-Language Concept Breakdown' },
          analogy: { type: Type.STRING, description: 'One intuitive real-world analogy' },
          paragraphs: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 clear explanation paragraphs grounded in the PDF',
          },
        },
        required: ['heading', 'analogy', 'paragraphs'],
      };
    } else if (mode === 'definitions') {
      promptText = `Extract 4 important exam-ready definitions or theorems directly from this note PDF.\n\n${noteContext}`;
      schema = {
        type: Type.OBJECT,
        properties: {
          heading: { type: Type.STRING, description: 'Short heading like Key Exam Definitions' },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                term: { type: Type.STRING },
                definition: { type: Type.STRING },
              },
              required: ['term', 'definition'],
            },
          },
        },
        required: ['heading', 'items'],
      };
    } else {
      promptText = `Generate 3 university exam revision questions (e.g. 5 Marks or 10 Marks) based directly on this note PDF, each with a concise answer hint.\n\n${noteContext}`;
      schema = {
        type: Type.OBJECT,
        properties: {
          heading: { type: Type.STRING, description: 'Short heading like Practice Revision Questions' },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                marks: { type: Type.STRING, description: 'e.g. 5 Marks or 10 Marks' },
                prompt: { type: Type.STRING, description: 'The exam question grounded in the PDF' },
                hint: { type: Type.STRING, description: '1-sentence key point to include in the answer' },
              },
              required: ['marks', 'prompt', 'hint'],
            },
          },
        },
        required: ['heading', 'questions'],
      };
    }

    const response = await generateWithRetry(ai, {
      model: 'gemini-4-hydrogen',
      contents: promptText,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    });

    const rawText = stripJsonFences(response.text || '');
    if (!rawText) {
      res.status(502).json({
        code: 'EMPTY_AI_RESPONSE',
        error: 'Gemini returned an empty response for this note. Please retry.',
      });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({
        code: 'INVALID_AI_JSON',
        error: 'The AI model response was not valid structured JSON. Please retry.',
      });
      return;
    }

    res.json({ mode, result: parsed });
  } catch (err: unknown) {
    console.error('Gemini study-aid error:', err);
    const rawMsg = err instanceof Error ? err.message : 'Failed to generate AI study aid from Gemini.';
    if (/PERMISSION_DENIED|API_KEY_INVALID|401|403/i.test(rawMsg)) {
      res.status(403).json({
        code: 'GEMINI_AUTH_ERROR',
        error: 'Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    if (/RESOURCE_EXHAUSTED|429/i.test(rawMsg)) {
      res.status(429).json({
        code: 'GEMINI_RATE_LIMIT',
        error: 'Gemini rate limit or quota exceeded. Please wait a moment and retry.',
      });
      return;
    }
    if (/NOT_FOUND|404/i.test(rawMsg)) {
      res.status(502).json({
        code: 'GEMINI_MODEL_NOT_FOUND',
        error: 'Configured Gemini model was unavailable. Please retry or check server model configuration.',
      });
      return;
    }
    res.status(500).json({ code: 'GEMINI_UPSTREAM_ERROR', error: rawMsg });
  }
});

// Explicit JSON 404 for unknown /api/* endpoints so SPA fallback never returns HTML
app.all('/api/*', (req: Request, res: Response) => {
  res.status(404).json({
    code: 'API_ROUTE_NOT_FOUND',
    error: `Unknown API route: ${req.method} ${req.path}`,
  });
});

// Express JSON error guard for /api/* routes
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api/')) {
    const message = err instanceof Error ? err.message : 'Internal server error.';
    res.status(500).json({ code: 'SERVER_ERROR', error: message });
    return;
  }
  next(err);
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NoteNest server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
