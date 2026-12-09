import { SEED_WORKSPACE_STATE } from '../data/seedData';
import type {
  BookmarkRecord,
  CurriculumState,
  NoteItem,
  NotePageContent,
  ReportItem,
  SubjectItem,
  UnitItem,
  UserRole,
} from '../types';
import { isSupabaseConfigured, NOTES_STORAGE_BUCKET, supabase } from './supabase';

export interface SupabaseSubjectUnitRow {
  id: string;
  semester: string;
  subject_code: string;
  subject_name: string;
  units: unknown;
  created_at?: string;
}

export interface SupabaseNoteRow {
  id: string;
  title: string;
  subject: string;
  semester: string;
  unit: string;
  description: string | null;
  tags: string[] | null;
  format: string | null;
  file_name: string;
  file_url: string | null;
  storage_path: string | null;
  file_size: string | null;
  page_count: number | null;
  extracted_text: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'unpublished';
  rejection_reason: string | null;
  uploader_name: string;
  uploader_email: string;
  downloads_count: number | null;
  created_at: string;
}

export interface SupabaseBookmarkRow {
  id: string;
  user_email: string;
  note_id: string;
  created_at?: string;
}

export interface SupabaseReportRow {
  id: string;
  note_id: string;
  note_title: string;
  reason: string;
  reporter_email: string;
  status: 'open' | 'resolved' | 'dismissed';
  created_at: string;
}

function formatDisplayDate(isoDate?: string): string {
  const parsed = isoDate ? new Date(isoDate) : new Date();
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function parseUnitsJson(raw: unknown): UnitItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry, idx): UnitItem | null => {
      if (entry && typeof entry === 'object') {
        const obj = entry as { num?: string; name?: string };
        const num = (obj.num || `Unit ${idx + 1}`).trim();
        const name = (obj.name || num).trim();
        return { num, name };
      }
      if (typeof entry === 'string') {
        const trimmed = entry.trim();
        if (!trimmed) return null;
        const match = trimmed.match(/^(Unit\s+\d+)\s*(?:—|-|:|\|)\s*(.+)$/i);
        if (match) {
          return { num: match[1].trim(), name: match[2].trim() };
        }
        return { num: trimmed, name: trimmed };
      }
      return null;
    })
    .filter((u): u is UnitItem => Boolean(u));
}

export function serializeUnitsJson(units: UnitItem[]): string[] {
  return units.map((u) => {
    const num = u.num.trim();
    const name = u.name.trim();
    if (!name || name === num) return num;
    return `${num} — ${name}`;
  });
}

function inferCategory(code: string, name: string): string {
  const upper = `${code} ${name}`.toUpperCase();
  if (upper.includes('MA') || upper.includes('ALGEBRA') || upper.includes('MATH')) {
    return 'Mathematics';
  }
  if (upper.includes('EC') || upper.includes('ELECTRONICS')) {
    return 'Electronics';
  }
  if (upper.includes('AI') || upper.includes('CS108')) {
    return 'Artificial Intelligence';
  }
  if (upper.includes('JAVA') || upper.includes('CS')) {
    return 'Programming';
  }
  return 'Engineering';
}

export function mapSubjectUnitRowsToCurriculum(rows: SupabaseSubjectUnitRow[]): CurriculumState {
  const semesterSet = new Set<string>();
  const subjectMap = new Map<string, SubjectItem>();

  for (const row of rows) {
    const semester = (row.semester || 'Semester 1').trim();
    const code = (row.subject_code || 'GEN101').trim();
    const name = (row.subject_name || code).trim();
    semesterSet.add(semester);

    const key = `${code.toLowerCase()}::${name.toLowerCase()}`;
    const existing = subjectMap.get(key);
    const parsedUnits = parseUnitsJson(row.units);

    if (existing) {
      if (!existing.semesters.includes(semester)) {
        existing.semesters.push(semester);
      }
      existing.units[semester] = parsedUnits;
    } else {
      subjectMap.set(key, {
        id: row.id,
        name,
        code,
        category: inferCategory(code, name),
        semesters: [semester],
        units: {
          [semester]: parsedUnits,
        },
      });
    }
  }

  const semesters = Array.from(semesterSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const subjects = Array.from(subjectMap.values());

  return {
    semesters: semesters.length > 0 ? semesters : ['Semester 1'],
    subjects,
  };
}

function buildPagesContentFromExtractedText(row: SupabaseNoteRow): NotePageContent[] {
  const seedMatch = SEED_WORKSPACE_STATE.notes.find(
    (s) =>
      (row.storage_path && s.storage_path === row.storage_path) ||
      s.filename.toLowerCase() === (row.file_name || '').toLowerCase()
  );
  if (seedMatch && seedMatch.pagesContent.length > 0) {
    return seedMatch.pagesContent;
  }

  const text = (row.extracted_text || '').trim();
  if (!text) return [];

  const chunks: string[] = [];
  const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length > 1) {
    for (let i = 0; i < paragraphs.length && chunks.length < 6; i++) {
      chunks.push(paragraphs[i]);
    }
  } else {
    for (let i = 0; i < text.length && chunks.length < 6; i += 950) {
      chunks.push(text.slice(i, i + 950));
    }
  }

  return chunks.map((body, idx) => ({
    sectionTag: `${row.subject.toUpperCase()} · ${row.unit.toUpperCase()} · PAGE ${idx + 1}`,
    heading: idx === 0 ? row.title : `${row.title} (Part ${idx + 1})`,
    body,
  }));
}

export function mapNoteRowToNoteItem(row: SupabaseNoteRow): NoteItem {
  const rawText = row.extracted_text?.trim() || '';
  const pagesContent = buildPagesContentFromExtractedText(row);
  const desc = row.description?.trim() || `Lecture notes for ${row.subject} (${row.unit}).`;
  const hasReadableText = rawText.length > 0 || pagesContent.length > 0;

  return {
    id: row.id,
    uploader_id: row.uploader_email,
    uploader_email: row.uploader_email,
    title: row.title,
    description: desc,
    subject: row.subject,
    semester: row.semester,
    unit: row.unit,
    fileType: row.format === 'Slides' ? 'Slides' : 'PDF',
    filename: row.file_name,
    file_url: row.file_url || undefined,
    storage_path: row.storage_path || '',
    pages: Number(row.page_count || Math.max(1, pagesContent.length)),
    size: row.file_size || '1.0 MB',
    date: formatDisplayDate(row.created_at),
    timestamp: Date.parse(row.created_at) || Date.now(),
    contributor: row.uploader_name,
    dept: 'B.Tech CSE',
    savesCount: Number(row.downloads_count || 0),
    downloads_count: Number(row.downloads_count || 0),
    status: row.status,
    rejectionReason: row.rejection_reason || undefined,
    tags: Array.isArray(row.tags) ? row.tags : [],
    snippet: rawText ? rawText.slice(0, 140) : desc.slice(0, 140),
    pagesContent,
    rawPdfText: rawText || undefined,
    hasReadableText,
  };
}

export async function fetchWorkspaceFromSupabase(userEmail: string, role: UserRole): Promise<{
  curriculum: CurriculumState | null;
  notes: NoteItem[] | null;
  bookmarks: BookmarkRecord[] | null;
  reports: ReportItem[] | null;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { curriculum: null, notes: null, bookmarks: null, reports: null };
  }

  try {
    const cleanEmail = userEmail.trim().toLowerCase();

    const [subjRes, approvedNotesRes, userNotesRes, modNotesRes, bookmarksRes, reportsRes] =
      await Promise.all([
        supabase
          .from('subjects_units')
          .select('*')
          .order('semester', { ascending: true })
          .order('subject_code', { ascending: true }),
        supabase
          .from('notes')
          .select('*')
          .eq('status', 'approved')
          .order('created_at', { ascending: false }),
        cleanEmail
          ? supabase
              .from('notes')
              .select('*')
              .eq('uploader_email', cleanEmail)
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] as SupabaseNoteRow[], error: null }),
        role === 'moderator'
          ? supabase
              .from('notes')
              .select('*')
              .in('status', ['pending', 'rejected', 'unpublished'])
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] as SupabaseNoteRow[], error: null }),
        cleanEmail
          ? supabase
              .from('bookmarks')
              .select('*')
              .eq('user_email', cleanEmail)
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] as SupabaseBookmarkRow[], error: null }),
        role === 'moderator'
          ? supabase
              .from('reports')
              .select('*')
              .eq('status', 'open')
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] as SupabaseReportRow[], error: null }),
      ]);

    const curriculum =
      !subjRes.error && Array.isArray(subjRes.data) && subjRes.data.length > 0
        ? mapSubjectUnitRowsToCurriculum(subjRes.data as SupabaseSubjectUnitRow[])
        : null;

    const noteRowMap = new Map<string, SupabaseNoteRow>();
    const addRows = (list: unknown) => {
      if (!Array.isArray(list)) return;
      for (const item of list as SupabaseNoteRow[]) {
        if (item?.id) noteRowMap.set(item.id, item);
      }
    };
    if (!approvedNotesRes.error) addRows(approvedNotesRes.data);
    if (!userNotesRes.error) addRows(userNotesRes.data);
    if (!modNotesRes.error) addRows(modNotesRes.data);

    const notes =
      approvedNotesRes.error && userNotesRes.error && modNotesRes.error
        ? null
        : Array.from(noteRowMap.values())
            .map(mapNoteRowToNoteItem)
            .sort((a, b) => b.timestamp - a.timestamp);

    const bookmarks: BookmarkRecord[] | null =
      !bookmarksRes.error && Array.isArray(bookmarksRes.data)
        ? (bookmarksRes.data as SupabaseBookmarkRow[]).map((b) => ({
            user_id: b.user_email,
            user_email: b.user_email,
            note_id: b.note_id,
            createdAt: b.created_at ? Date.parse(b.created_at) : Date.now(),
          }))
        : null;

    const noteLookup = new Map((notes || []).map((n) => [n.id, n]));
    const reports: ReportItem[] | null =
      role === 'moderator'
        ? !reportsRes.error && Array.isArray(reportsRes.data)
          ? (reportsRes.data as SupabaseReportRow[]).map((r) => {
              const linked = noteLookup.get(r.note_id);
              return {
                id: r.id,
                user_id: r.reporter_email,
                reporter_email: r.reporter_email,
                note_id: r.note_id,
                noteId: r.note_id,
                noteTitle: r.note_title,
                subject: linked?.subject || 'Course Note',
                unit: linked?.unit || 'Unit',
                reason: r.reason,
                status: r.status,
                reportedAt: formatDisplayDate(r.created_at),
              };
            })
          : null
        : [];

    return { curriculum, notes, bookmarks, reports };
  } catch (err) {
    console.error('Failed to load workspace from Supabase:', err);
    return { curriculum: null, notes: null, bookmarks: null, reports: null };
  }
}

export async function uploadPdfToSupabaseStorage(
  file: File
): Promise<{ fileUrl: string; storagePath: string } | { error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase storage is not configured.' };
  }

  const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `uploads/${Date.now()}_${sanitizedFileName}`;

  const { error: uploadError } = await supabase.storage
    .from(NOTES_STORAGE_BUCKET)
    .upload(storagePath, file, {
      contentType: 'application/pdf',
      upsert: false,
    });

  if (uploadError) {
    return { error: uploadError.message || 'Failed to upload PDF binary to Supabase Storage.' };
  }

  const { data: urlData } = supabase.storage.from(NOTES_STORAGE_BUCKET).getPublicUrl(storagePath);
  if (!urlData?.publicUrl) {
    return { error: 'PDF uploaded, but public URL could not be generated.' };
  }

  return { fileUrl: urlData.publicUrl, storagePath };
}

export async function insertNoteInSupabase(payload: {
  title: string;
  subject: string;
  semester: string;
  unit: string;
  description: string;
  tags: string[];
  format: 'PDF' | 'Slides';
  file_name: string;
  file_url?: string;
  storage_path: string;
  file_size: string;
  page_count: number;
  extracted_text?: string;
  uploader_name: string;
  uploader_email: string;
}): Promise<NoteItem | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const { data, error } = await supabase
    .from('notes')
    .insert({
      title: payload.title,
      subject: payload.subject,
      semester: payload.semester,
      unit: payload.unit,
      description: payload.description,
      tags: payload.tags,
      format: payload.format,
      file_name: payload.file_name,
      file_url: payload.file_url || null,
      storage_path: payload.storage_path,
      file_size: payload.file_size,
      page_count: payload.page_count,
      extracted_text: payload.extracted_text || null,
      status: 'pending',
      uploader_name: payload.uploader_name,
      uploader_email: payload.uploader_email.trim().toLowerCase(),
      downloads_count: 0,
    })
    .select('*')
    .single();

  if (error || !data) {
    console.error('Supabase note insert failed:', error);
    return null;
  }

  return mapNoteRowToNoteItem(data as SupabaseNoteRow);
}

export async function updateNoteInSupabase(
  noteId: string,
  patch: Partial<{
    title: string;
    description: string;
    subject: string;
    semester: string;
    unit: string;
    tags: string[];
    uploader_name: string;
    status: 'pending' | 'approved' | 'rejected' | 'unpublished';
    rejection_reason: string | null;
    downloads_count: number;
  }>
): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;
  const { error } = await supabase.from('notes').update(patch).eq('id', noteId);
  if (error) {
    console.error('Supabase note update failed:', error);
    return false;
  }
  return true;
}

export async function deleteNoteInSupabase(noteId: string, storagePath?: string): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;
  if (storagePath && storagePath.startsWith('uploads/')) {
    await supabase.storage.from(NOTES_STORAGE_BUCKET).remove([storagePath]);
  }
  const { error } = await supabase.from('notes').delete().eq('id', noteId);
  if (error) {
    console.error('Supabase note delete failed:', error);
    return false;
  }
  return true;
}

export async function incrementNoteDownloadsInSupabase(
  noteId: string,
  currentDownloads: number
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase.rpc('increment_note_downloads', { note_uuid: noteId });
  if (error) {
    await supabase
      .from('notes')
      .update({ downloads_count: currentDownloads + 1 })
      .eq('id', noteId);
  }
}

export async function syncBookmarkInSupabase(
  userEmail: string,
  noteId: string,
  shouldSave: boolean
): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || !userEmail) return false;
  const email = userEmail.trim().toLowerCase();
  if (shouldSave) {
    const { error } = await supabase
      .from('bookmarks')
      .upsert({ user_email: email, note_id: noteId }, { onConflict: 'user_email,note_id' });
    if (error) {
      console.error('Supabase bookmark insert failed:', error);
      return false;
    }
    return true;
  }
  const { error } = await supabase
    .from('bookmarks')
    .delete()
    .eq('user_email', email)
    .eq('note_id', noteId);
  if (error) {
    console.error('Supabase bookmark delete failed:', error);
    return false;
  }
  return true;
}

export async function insertReportInSupabase(payload: {
  noteId: string;
  noteTitle: string;
  reason: string;
  reporterEmail: string;
}): Promise<string | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase
    .from('reports')
    .insert({
      note_id: payload.noteId,
      note_title: payload.noteTitle,
      reason: payload.reason,
      reporter_email: payload.reporterEmail.trim().toLowerCase(),
      status: 'open',
    })
    .select('id')
    .single();
  if (error || !data) {
    console.error('Supabase report insert failed:', error);
    return null;
  }
  return (data as { id: string }).id;
}

export async function updateReportStatusInSupabase(
  reportId: string,
  status: 'open' | 'resolved' | 'dismissed'
): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;
  const { error } = await supabase.from('reports').update({ status }).eq('id', reportId);
  if (error) {
    console.error('Supabase report status update failed:', error);
    return false;
  }
  return true;
}

export async function upsertSubjectUnitRowInSupabase(
  semester: string,
  subjectCode: string,
  subjectName: string,
  units: UnitItem[]
): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;
  const { error } = await supabase.from('subjects_units').upsert(
    {
      semester: semester.trim(),
      subject_code: subjectCode.trim(),
      subject_name: subjectName.trim(),
      units: serializeUnitsJson(units),
    },
    { onConflict: 'semester,subject_code' }
  );
  if (error) {
    console.error('Supabase subjects_units upsert failed:', error);
    return false;
  }
  return true;
}

export async function deleteSubjectInSupabase(subjectCode: string, semester?: string): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;
  let query = supabase.from('subjects_units').delete().eq('subject_code', subjectCode);
  if (semester) {
    query = query.eq('semester', semester);
  }
  const { error } = await query;
  if (error) {
    console.error('Supabase subject delete failed:', error);
    return false;
  }
  return true;
}

export async function updateSubjectInSupabase(
  oldCode: string,
  oldName: string,
  newCode: string,
  newName: string,
  semesters: string[],
  unitsBySem: Record<string, UnitItem[]>
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;

  // Delete rows for semesters no longer assigned or if subject code changed
  const { data: existingRows } = await supabase
    .from('subjects_units')
    .select('id, semester, subject_code')
    .eq('subject_code', oldCode);

  if (Array.isArray(existingRows)) {
    for (const row of existingRows as Array<{ id: string; semester: string; subject_code: string }>) {
      if (oldCode !== newCode || !semesters.includes(row.semester)) {
        await supabase.from('subjects_units').delete().eq('id', row.id);
      }
    }
  }

  for (const sem of semesters) {
    await upsertSubjectUnitRowInSupabase(sem, newCode, newName, unitsBySem[sem] || []);
  }

  if (oldName !== newName) {
    await supabase.from('notes').update({ subject: newName }).eq('subject', oldName);
  }
}

export async function renameSemesterInSupabase(oldName: string, newName: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.from('subjects_units').update({ semester: newName }).eq('semester', oldName);
  await supabase.from('notes').update({ semester: newName }).eq('semester', oldName);
}

export async function deleteSemesterInSupabase(name: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.from('subjects_units').delete().eq('semester', name);
}
