import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { NotePageContent } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerSrc;

export interface ExtractedPdfInfo {
  pageCount: number;
  extractedText: string;
  pagesContent: NotePageContent[];
  hasReadableText: boolean;
}

function decodePdfLiteralString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, ' ')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
}

function extractTextOperators(source: string): string[] {
  const chunks: string[] = [];
  const btBlocks = source.match(/BT[\s\S]*?ET/g) || [source];
  for (const block of btBlocks) {
    const matches = block.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*(?:Tj|'|")/g);
    for (const m of matches) {
      const cleaned = decodePdfLiteralString(m[1]).replace(/[^\x20-\x7E\n]/g, ' ').trim();
      if (cleaned.length > 0) chunks.push(cleaned);
    }
    const tjArrays = block.matchAll(/\[([\s\S]*?)\]\s*TJ/g);
    for (const arr of tjArrays) {
      const innerMatches = arr[1].matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g);
      let line = '';
      for (const im of innerMatches) {
        line += decodePdfLiteralString(im[1]);
      }
      const cleaned = line.replace(/[^\x20-\x7E]/g, ' ').trim();
      if (cleaned.length > 0) chunks.push(cleaned);
    }
  }
  return chunks;
}

async function tryInflateStream(bytes: Uint8Array): Promise<string | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format);
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(bytes);
      writer.write(copy);
      writer.close();
      const response = new Response(ds.readable);
      const buf = await response.arrayBuffer();
      return new TextDecoder('latin1').decode(buf);
    } catch {
      // try next format
    }
  }
  return null;
}

async function extractWithPdfJs(
  bytes: Uint8Array,
  fileName: string,
  fallbackMeta: { title?: string; subject?: string; unit?: string }
): Promise<ExtractedPdfInfo> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages || 1;
  const maxPagesToParse = Math.min(pageCount, 20);
  const pageTexts: string[] = [];
  const pagesContent: NotePageContent[] = [];

  for (let p = 1; p <= maxPagesToParse; p++) {
    const page = await pdfDoc.getPage(p);
    const textContent = await page.getTextContent();
    const strings = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (strings) {
      pageTexts.push(strings);
      if (pagesContent.length < 8) {
        pagesContent.push({
          sectionTag: `${(fallbackMeta.subject || 'PDF').toUpperCase()} · PAGE ${p}`,
          heading:
            p === 1
              ? fallbackMeta.title || fileName.replace(/\.pdf$/i, '')
              : `${fallbackMeta.title || fileName.replace(/\.pdf$/i, '')} (Page ${p})`,
          body: strings.slice(0, 900),
          subheading: strings.length > 900 ? 'Continued Section' : undefined,
          subBody: strings.length > 900 ? strings.slice(900, 1600) : undefined,
        });
      }
    }
  }

  if (typeof (pdfDoc as { cleanup?: () => Promise<void> }).cleanup === 'function') {
    await (pdfDoc as { cleanup: () => Promise<void> }).cleanup();
  }

  const extractedText = pageTexts.join('\n\n').slice(0, 16000);
  const hasReadableText = extractedText.replace(/\s+/g, '').length >= 25;

  return {
    pageCount,
    extractedText,
    pagesContent: hasReadableText ? pagesContent : [],
    hasReadableText,
  };
}

async function extractWithStreamFallback(
  bytes: Uint8Array,
  fileSize: number,
  fileName: string,
  fallbackMeta: { title?: string; subject?: string; unit?: string }
): Promise<ExtractedPdfInfo> {
  const latin1 = new TextDecoder('latin1').decode(bytes);
  const pageMatches = latin1.match(/\/Type\s*\/Page\b(?!s)/g);
  const sizeMb = Math.max(0.1, fileSize / (1024 * 1024));
  const pageCount =
    pageMatches && pageMatches.length > 0
      ? pageMatches.length
      : Math.max(1, Math.min(45, Math.round(sizeMb * 6)));

  const collectedLines: string[] = [];
  collectedLines.push(...extractTextOperators(latin1));

  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let streamsScanned = 0;
  while ((match = streamRegex.exec(latin1)) !== null && streamsScanned < 12) {
    streamsScanned++;
    const startOffset = match.index + match[0].indexOf(match[1]);
    const endOffset = startOffset + match[1].length;
    const headerSlice = latin1.slice(Math.max(0, match.index - 180), match.index);
    if (headerSlice.includes('/FlateDecode')) {
      const slice = bytes.subarray(startOffset, endOffset);
      const inflated = await tryInflateStream(slice);
      if (inflated) {
        collectedLines.push(...extractTextOperators(inflated));
      }
    }
  }

  const deduped = collectedLines
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1 && /[a-zA-Z0-9]/.test(l));

  const extractedText = deduped.join('\n').slice(0, 12000);
  const hasReadableText = deduped.length >= 2 && extractedText.length >= 30;

  const pagesContent: NotePageContent[] = [];
  if (hasReadableText) {
    const chunkSize = Math.max(1, Math.ceil(deduped.length / Math.min(pageCount, 4)));
    for (let i = 0; i < Math.min(pageCount, 4); i++) {
      const slice = deduped.slice(i * chunkSize, (i + 1) * chunkSize);
      if (slice.length === 0) break;
      pagesContent.push({
        sectionTag: `${(fallbackMeta.subject || 'PDF').toUpperCase()} · PAGE ${i + 1}`,
        heading:
          i === 0
            ? fallbackMeta.title || fileName.replace(/\.pdf$/i, '')
            : `${fallbackMeta.title || fileName.replace(/\.pdf$/i, '')} (Page ${i + 1})`,
        body: slice.slice(0, 8).join(' '),
        subheading: slice.length > 8 ? 'Continued Notes' : undefined,
        subBody: slice.length > 8 ? slice.slice(8, 18).join(' ') : undefined,
      });
    }
  }

  return {
    pageCount,
    extractedText,
    pagesContent,
    hasReadableText,
  };
}

export async function extractPdfContent(
  file: File,
  fallbackMeta: { title?: string; subject?: string; unit?: string }
): Promise<ExtractedPdfInfo> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  try {
    return await extractWithPdfJs(bytes, file.name, fallbackMeta);
  } catch {
    return await extractWithStreamFallback(bytes, file.size, file.name, fallbackMeta);
  }
}
