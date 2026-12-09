import type { NoteItem } from '../types';
import { getPdfBlob } from './pdfStorage';

function escapePdfText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length <= maxChars) {
      current = (current + ' ' + word).trim();
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function buildGeneratedPdfBlob(note: NoteItem): Blob {
  const lines: string[] = [
    `NoteNest Academic Archive - ${note.subject} (${note.semester} | ${note.unit})`,
    `Title: ${note.title}`,
    `Contributor: ${note.contributor} (${note.dept}) | Date: ${note.date}`,
    '------------------------------------------------------------------------',
    ...wrapText(note.description, 78),
    '',
  ];

  if (note.pagesContent.length > 0) {
    note.pagesContent.forEach((p, idx) => {
      lines.push(`[Page ${idx + 1}] ${p.sectionTag}`);
      lines.push(p.heading);
      lines.push(...wrapText(p.body, 78));
      if (p.codeOrFormula) {
        lines.push('  Code / Formula:');
        p.codeOrFormula.split('\n').forEach((cl) => lines.push(`    ${cl}`));
      }
      if (p.subheading) {
        lines.push(p.subheading);
        if (p.subBody) lines.push(...wrapText(p.subBody, 78));
      }
      lines.push('');
    });
  } else if (note.rawPdfText) {
    lines.push(...wrapText(note.rawPdfText, 78));
  }

  const textOps = [
    'BT',
    '/F1 11 Tf',
    '50 750 Td',
    '15 TL',
    ...lines.slice(0, 44).map((line) => `(${escapePdfText(line)}) Tj T*`),
    'ET',
  ].join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${textOps.length} >>\nstream\n${textOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

export async function resolveNotePdfBlob(
  note: NoteItem
): Promise<{ blob: Blob; isOriginalUpload: boolean }> {
  if (note.storage_path) {
    const stored = await getPdfBlob(note.storage_path);
    if (stored) {
      return { blob: stored, isOriginalUpload: true };
    }
  }

  if (note.file_url && /^https?:\/\//i.test(note.file_url)) {
    try {
      const response = await fetch(note.file_url);
      if (response.ok) {
        const buffer = await response.arrayBuffer();
        if (buffer.byteLength > 0) {
          return {
            blob: new Blob([buffer], { type: 'application/pdf' }),
            isOriginalUpload: true,
          };
        }
      }
    } catch {
      // Fallback to local generated PDF if sandboxed iframe / network blocks fetch
    }
  }

  return { blob: buildGeneratedPdfBlob(note), isOriginalUpload: false };
}

export async function downloadNoteAsPdf(
  note: NoteItem,
  onDownloadRecorded?: (noteId: string) => void
): Promise<void> {
  const filename = note.filename.endsWith('.pdf') ? note.filename : `${note.filename}.pdf`;

  try {
    const { blob, isOriginalUpload } = await resolveNotePdfBlob(note);
    if (!isOriginalUpload && note.file_url && /^https?:\/\//i.test(note.file_url)) {
      const directLink = document.createElement('a');
      directLink.href = note.file_url;
      directLink.download = filename;
      directLink.rel = 'noopener noreferrer';
      document.body.appendChild(directLink);
      directLink.click();
      document.body.removeChild(directLink);
      onDownloadRecorded?.(note.id);
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onDownloadRecorded?.(note.id);
  } catch {
    if (note.file_url && /^https?:\/\//i.test(note.file_url)) {
      const directLink = document.createElement('a');
      directLink.href = note.file_url;
      directLink.download = filename;
      directLink.rel = 'noopener noreferrer';
      document.body.appendChild(directLink);
      directLink.click();
      document.body.removeChild(directLink);
      onDownloadRecorded?.(note.id);
    }
  }
}
