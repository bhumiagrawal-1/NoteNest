import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkIcon } from '../components/BookmarkIcon';
import { SearchableSelect } from '../components/SearchableSelect';
import { useNoteNest } from '../context/NoteNestContext';
import type { NoteItem, StudyAidMode, StudyAidResponse } from '../types';
import { downloadNoteAsPdf, resolveNotePdfBlob } from '../utils/pdfExport';

export function buildOfflineDemoStudyAid(note: NoteItem, mode: StudyAidMode): StudyAidResponse {
  const sourceText =
    note.rawPdfText?.trim() ||
    note.pagesContent.map((p) => `${p.heading}: ${p.body}`).join(' ') ||
    note.description;
  const sentences = sourceText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

  if (mode === 'summary') {
    return {
      mode: 'summary',
      result: {
        heading: `${note.unit} Summary (Mock Mode — Not Live Gemini)`,
        bullets: [
          {
            term: note.title,
            detail: sentences[0] || note.description,
          },
          {
            term: `${note.subject} (${note.semester})`,
            detail:
              sentences[1] ||
              `Extracted from ${note.filename} (${note.pages} pages) by ${note.contributor}.`,
          },
          {
            term: 'Core Exam Focus',
            detail:
              sentences[2] ||
              note.pagesContent[0]?.subBody ||
              note.snippet ||
              'Review definitions, derivations, and worked examples.',
          },
        ],
      },
    };
  }

  if (mode === 'explain') {
    return {
      mode: 'explain',
      result: {
        heading: 'Plain-Language Breakdown (Mock Mode — Not Live Gemini)',
        analogy: `Think of ${note.unit} in ${note.subject} like organizing a step-by-step lab checklist—each rule builds on the previous concept before solving exam problems.`,
        paragraphs: [
          sentences[0] || note.description,
          note.pagesContent[0]?.subBody ||
            sentences[1] ||
            `Refer back to ${note.filename} for the worked notation and examples.`,
        ],
      },
    };
  }

  if (mode === 'definitions') {
    return {
      mode: 'definitions',
      result: {
        heading: 'Extracted Definitions (Mock Mode — Not Live Gemini)',
        items: [
          {
            term: note.pagesContent[0]?.heading || note.title,
            definition: sentences[0] || note.description,
          },
          {
            term: note.pagesContent[0]?.subheading || `${note.unit} Key Principle`,
            definition:
              note.pagesContent[0]?.subBody ||
              sentences[1] ||
              `Core syllabus definition covered in ${note.filename}.`,
          },
        ],
      },
    };
  }

  return {
    mode: 'questions',
    result: {
      heading: 'Revision Questions (Mock Mode — Not Live Gemini)',
      questions: [
        {
          marks: '5 Marks',
          prompt: `Explain the core concepts introduced in "${note.title}" (${note.unit}).`,
          hint: sentences[0] || note.description,
        },
        {
          marks: '10 Marks',
          prompt: `With reference to ${note.subject}, illustrate a worked example or formula from ${note.unit}.`,
          hint: note.snippet || note.pagesContent[0]?.codeOrFormula || note.description,
        },
      ],
    },
  };
}

export function NoteDetailsPage() {
  const {
    state,
    selectedNoteId,
    aiCache,
    navigate,
    openNoteDetails,
    toggleSaveNote,
    incrementDownloadCount,
    updateNoteMetadata,
    reportNote,
    cacheStudyAid,
  } = useNoteNest();

  const note =
    state.notes.find((n) => n.id === selectedNoteId) ||
    state.notes.find((n) => n.status === 'approved') ||
    state.notes[0];

  const [page, setPage] = useState(1);
  const [viewerMode, setViewerMode] = useState<'reader' | 'pdf'>('reader');
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [hasUploadedPdfBlob, setHasUploadedPdfBlob] = useState(false);

  const [aiMode, setAiMode] = useState<StudyAidMode>('summary');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [geminiDisconnected, setGeminiDisconnected] = useState(false);
  const [demoPreviewMap, setDemoPreviewMap] = useState<
    Record<string, Partial<Record<StudyAidMode, StudyAidResponse>>>
  >({});
  const latestAiRequestRef = useRef(0);
  const prefersReduced = useReducedMotion();

  // Inline Edit Metadata state (restricted to owner or Class Rep)
  const [editing, setEditing] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editSavedBanner, setEditSavedBanner] = useState(false);
  const [editErrors, setEditErrors] = useState<{
    title?: boolean;
    subject?: boolean;
    semester?: boolean;
    unit?: boolean;
  }>({});
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editSemester, setEditSemester] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editContributor, setEditContributor] = useState('');
  const [editDept, setEditDept] = useState('');

  // Report modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Blurry or unreadable pages');
  const [customReportReason, setCustomReportReason] = useState('');
  const [reportedBanner, setReportedBanner] = useState(false);

  const [scannedPdfError, setScannedPdfError] = useState(false);

  useEffect(() => {
    setPage(1);
    setEditing(false);
    setEditSavedBanner(false);
    setEditErrors({});
    setReportedBanner(false);
    setAiError('');
    setGeminiDisconnected(false);
    setScannedPdfError(false);
  }, [note?.id]);

  // Resolve PDF blob from IndexedDB (or generated PDF) so authentic uploaded PDFs display directly
  useEffect(() => {
    if (!note) return;
    let revoked = false;
    let createdUrl: string | null = null;

    resolveNotePdfBlob(note)
      .then(({ blob, isOriginalUpload }) => {
        if (revoked) return;
        createdUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(createdUrl);
        setHasUploadedPdfBlob(isOriginalUpload);
        setViewerMode(isOriginalUpload ? 'pdf' : 'reader');
      })
      .catch(() => {
        if (!revoked) {
          setPdfBlobUrl(null);
          setHasUploadedPdfBlob(false);
          setViewerMode('reader');
        }
      });

    return () => {
      revoked = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [note?.id, note?.storage_path, note?.file_url]);

  const cachedAid: StudyAidResponse | undefined = note ? aiCache[note.id]?.[aiMode] : undefined;
  const demoAid: StudyAidResponse | undefined = note ? demoPreviewMap[note.id]?.[aiMode] : undefined;

  const fetchStudyAid = useCallback(
    async (mode: StudyAidMode, force = false) => {
      if (!note) return;

      const hasExtractableText =
        note.hasReadableText !== false &&
        (Boolean(note.rawPdfText?.trim()) ||
          note.pagesContent.some((p) =>
            Boolean(p.body?.trim() || p.subBody?.trim() || p.codeOrFormula?.trim())
          ));

      if (!hasExtractableText) {
        setScannedPdfError(true);
        setGeminiDisconnected(false);
        setAiLoading(false);
        setAiError(
          'This PDF appears to be scanned or image-only with no extractable text. Readable text or OCR is required before AI study aids can be generated.'
        );
        return;
      }

      if (!force && aiCache[note.id]?.[mode]) {
        setAiError('');
        setScannedPdfError(false);
        setAiLoading(false);
        return;
      }

      const reqId = ++latestAiRequestRef.current;
      setAiLoading(true);
      setAiError('');
      setScannedPdfError(false);

      try {
        const res = await fetch('/api/ai/study-aid', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            mode,
            note: {
              title: note.title,
              subject: note.subject,
              semester: note.semester,
              unit: note.unit,
              filename: note.filename,
              description: note.description,
              rawPdfText: note.rawPdfText,
              hasReadableText: note.hasReadableText,
              pagesContent: note.pagesContent,
            },
          }),
        });

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const rawText = await res.text();

        const activateLabelledMock = () => {
          const mock = buildOfflineDemoStudyAid(note, mode);
          setGeminiDisconnected(true);
          setScannedPdfError(false);
          setAiError('');
          setDemoPreviewMap((prev) => ({
            ...prev,
            [note.id]: {
              ...(prev[note.id] || {}),
              [mode]: mock,
            },
          }));
        };

        if (!contentType.includes('application/json')) {
          if (latestAiRequestRef.current === reqId) {
            activateLabelledMock();
          }
          return;
        }

        let data: { code?: string; error?: string; mode?: StudyAidMode; result?: unknown } | null =
          null;
        try {
          data = JSON.parse(rawText);
        } catch {
          if (latestAiRequestRef.current === reqId) {
            activateLabelledMock();
          }
          return;
        }

        if (!res.ok) {
          if (latestAiRequestRef.current === reqId) {
            if (data?.code === 'SCANNED_PDF_NO_TEXT' || res.status === 422) {
              setScannedPdfError(true);
              setGeminiDisconnected(false);
              setAiError(
                data?.error ||
                  'This PDF appears to be scanned or image-only with no extractable text. Readable text or OCR is required before AI study aids can be generated.'
              );
              return;
            }
            activateLabelledMock();
          }
          return;
        }

        if (!data || !data.result) {
          if (latestAiRequestRef.current === reqId) {
            activateLabelledMock();
          }
          return;
        }

        if (latestAiRequestRef.current === reqId) {
          setGeminiDisconnected(false);
          setScannedPdfError(false);
        }
        cacheStudyAid(note.id, mode, data as StudyAidResponse);
      } catch {
        if (latestAiRequestRef.current === reqId) {
          const mock = buildOfflineDemoStudyAid(note, mode);
          setGeminiDisconnected(true);
          setScannedPdfError(false);
          setAiError('');
          setDemoPreviewMap((prev) => ({
            ...prev,
            [note.id]: {
              ...(prev[note.id] || {}),
              [mode]: mock,
            },
          }));
        }
      } finally {
        if (latestAiRequestRef.current === reqId) {
          setAiLoading(false);
        }
      }
    },
    [note, aiCache, cacheStudyAid]
  );

  // Trigger Gemini summary automatically when opening a note if not cached yet
  useEffect(() => {
    if (note && !aiCache[note.id]?.[aiMode]) {
      void fetchStudyAid(aiMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note?.id, aiMode]);

  const relatedNotes = useMemo(() => {
    if (!note) return [];
    return state.notes
      .filter(
        (n) =>
          n.id !== note.id &&
          n.status === 'approved' &&
          (n.subject === note.subject || n.semester === note.semester)
      )
      .sort((a, b) => {
        const aSameSubj = a.subject === note.subject ? 1 : 0;
        const bSameSubj = b.subject === note.subject ? 1 : 0;
        if (bSameSubj !== aSameSubj) return bSameSubj - aSameSubj;
        return b.timestamp - a.timestamp;
      })
      .slice(0, 3);
  }, [note, state.notes]);

  if (!note) {
    return (
      <main className="flex-1 max-w-[1120px] w-full mx-auto px-gutter-md py-gutter-xl">
        <p className="font-body text-body-md text-[#F5F0E7]">Note not found.</p>
      </main>
    );
  }

  const canEditNote =
    state.user.role === 'moderator' ||
    (note.uploader_email &&
      note.uploader_email.toLowerCase() === state.user.email.toLowerCase()) ||
    note.uploader_id === state.user.id ||
    note.contributor === state.user.name;

  const isSaved = state.savedNoteIds.includes(note.id);
  const currentContent = note.pagesContent[page - 1] || {
    sectionTag: `${note.subject.toUpperCase()} · ${note.unit.toUpperCase()}`,
    heading: `${note.title} — Page ${page}`,
    body: note.description,
    codeOrFormula: note.snippet,
    subheading: 'Revision Notes & Worked Problems',
    subBody: `Additional university exam solved derivations and key points for ${note.subject} (${note.semester} · ${note.unit}).`,
  };

  const editSubjectObj = state.curriculum.subjects.find((s) => s.name === editSubject);
  const editSemesters =
    editSubjectObj && editSubjectObj.semesters.length > 0
      ? editSubjectObj.semesters
      : state.curriculum.semesters;
  const editUnits =
    editSubjectObj && editSemester && editSubjectObj.units[editSemester]
      ? editSubjectObj.units[editSemester]
      : [];

  const openEditForm = () => {
    setEditTitle(note.title);
    setEditDesc(note.description);
    setEditSubject(note.subject);
    setEditSemester(note.semester);
    setEditUnit(note.unit);
    setEditTags(note.tags.join(', '));
    setEditContributor(note.contributor);
    setEditDept(note.dept);
    setEditSavedBanner(false);
    setEditErrors({});
    setEditing(true);
  };

  const handleSaveMetadata = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingEdit) return;
    const nextErr = {
      title: !editTitle.trim(),
      subject: !editSubject.trim(),
      semester: !editSemester.trim(),
      unit: !editUnit.trim(),
    };
    setEditErrors(nextErr);
    if (nextErr.title || nextErr.subject || nextErr.semester || nextErr.unit) {
      return;
    }

    setIsSavingEdit(true);
    setTimeout(() => {
      updateNoteMetadata(note.id, {
        title: editTitle.trim(),
        description: editDesc.trim() || note.description,
        subject: editSubject.trim(),
        semester: editSemester.trim(),
        unit: editUnit.trim(),
        tags: editTags
          .split(',')
          .map((t) => t.trim().replace(/^#/, ''))
          .filter(Boolean),
        contributor: editContributor.trim() || note.contributor,
        dept: editDept.trim() || note.dept,
      });
      setIsSavingEdit(false);
      setEditing(false);
      setEditSavedBanner(true);
    }, 150);
  };

  const statusBadge =
    note.status === 'approved'
      ? {
          cls: 'bg-success-container text-on-success-container',
          icon: 'verified',
          label: 'Approved by Class Rep',
        }
      : note.status === 'pending'
      ? {
          cls: 'bg-warning-container text-on-warning-container',
          icon: 'schedule',
          label: 'Pending Review',
        }
      : {
          cls: 'bg-light-error-container text-light-on-error-container',
          icon: 'report',
          label: note.status === 'rejected' ? 'Rejected' : 'Unpublished',
        };

  const activeOutput = cachedAid || demoAid;
  const showingDemo = !cachedAid && Boolean(demoAid);

  return (
    <main className="flex-1 min-w-0 max-w-[1120px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg">
      {/* Breadcrumb / Back */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <button
          type="button"
          onClick={() => navigate('browse')}
          className="inline-flex items-center gap-gutter-xs text-[#E4CFC9] hover:text-[#FFB49A] transition-colors font-label text-label-lg shrink-0 whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
          <span>Back to Browse Notes</span>
        </button>
        <span
          role="status"
          className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full shrink-0 whitespace-nowrap ${statusBadge.cls}`}
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            {statusBadge.icon}
          </span>
          <span className="font-label text-label-sm">{statusBadge.label}</span>
        </span>
      </div>

      {/* Note Header & Primary Actions */}
      <section className="luminous-panel border-t-2 border-t-[#D98B78] rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs flex-1 min-w-0">
            <span className="font-mono text-mono-sm text-[#511D2B]">
              {note.subject} · {note.semester} · {note.unit}
            </span>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#252322] text-balance">
              {note.title}
            </h1>
            <p className="font-body text-body-md text-[#57524C]">{note.description}</p>
            <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs text-body-sm text-[#57524C]">
              <span>
                Contributed by <strong className="text-[#252322]">{note.contributor}</strong> (
                {note.dept})
              </span>
              <span className="font-mono text-mono-sm tabular-nums">
                {note.pages} pages · {note.size} · Uploaded {note.date}
              </span>
              {note.tags.length > 0 && (
                <span className="font-mono text-mono-sm text-[#511D2B]">
                  {note.tags.map((t) => `#${t}`).join(' · ')}
                </span>
              )}
            </div>
            {note.status === 'rejected' && note.rejectionReason && (
              <div className="mt-gutter-xs rounded bg-light-error-container text-light-on-error-container px-gutter-sm py-gutter-xs font-body text-body-sm">
                <strong>Rejection reason:</strong> {note.rejectionReason}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            {canEditNote && (
              <button
                type="button"
                onClick={openEditForm}
                className="btn-interactive inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-[#D9D0C3] bg-[#FCF9F2] text-[#252322] hover:border-[#D98B78] font-label text-label-lg whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  edit
                </span>
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => toggleSaveNote(note.id)}
              className={`btn-interactive inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border font-label text-label-lg whitespace-nowrap ${
                isSaved
                  ? 'bg-[#F5EAD4]/60 border-[#D98B78] text-[#511D2B]'
                  : 'border-[#D9D0C3] bg-[#FCF9F2] text-[#252322] hover:border-[#D98B78]'
              }`}
            >
              <BookmarkIcon saved={isSaved} size={18} />
              <span>{isSaved ? 'Saved in Library' : 'Save to Library'}</span>
            </button>
            <button
              type="button"
              onClick={() => void downloadNoteAsPdf(note, incrementDownloadCount)}
              className="btn-interactive inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-[#511D2B] text-[#F5F0E7] border border-[#D98B78]/60 hover:bg-[#6E3543] font-label text-label-lg whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px] text-[#FFB49A]" aria-hidden="true">
                download
              </span>
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="btn-interactive inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded text-light-on-surface-variant hover:text-light-error font-label text-label-md whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                flag
              </span>
              <span>{reportedBanner ? 'Reported' : 'Report'}</span>
            </button>
          </div>
        </div>

        {editSavedBanner && (
          <div
            role="status"
            className="bg-success-container text-on-success-container rounded px-gutter-md py-gutter-xs flex items-center gap-gutter-xs font-label text-label-md"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              check_circle
            </span>
            <span>Changes saved to note metadata.</span>
          </div>
        )}

        {reportedBanner && (
          <div
            role="status"
            className="bg-warning-container text-on-warning-container rounded px-gutter-md py-gutter-xs flex items-center gap-gutter-xs font-label text-label-md"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              flag
            </span>
            <span>Report sent to the Moderator Review queue.</span>
          </div>
        )}

        {/* Inline Edit Metadata Form */}
        {editing && canEditNote && (
          <form
            onSubmit={handleSaveMetadata}
            noValidate
            className="border-t border-light-outline-variant pt-gutter-md flex flex-col gap-gutter-md"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="md:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface">
                  Note Title *
                </span>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => {
                    setEditTitle(e.target.value);
                    if (e.target.value.trim()) setEditErrors((prev) => ({ ...prev, title: false }));
                  }}
                  className="w-full px-gutter-md py-gutter-xs rounded luminous-input text-body-md text-light-on-surface"
                />
                {editErrors.title && (
                  <span role="alert" className="font-body text-body-sm text-light-error">
                    Note title cannot be empty.
                  </span>
                )}
              </label>
              <label className="md:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface">Description</span>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full px-gutter-md py-gutter-xs rounded luminous-input text-body-md text-light-on-surface"
                />
              </label>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface">Subject *</span>
                <SearchableSelect
                  value={editSubject}
                  placeholder="Select subject…"
                  options={state.curriculum.subjects.map((s) => ({
                    value: s.name,
                    label: s.name,
                    meta: s.code,
                  }))}
                  onChange={(subjName) => {
                    setEditSubject(subjName);
                    setEditErrors((prev) => ({ ...prev, subject: false }));
                    const subj = state.curriculum.subjects.find((s) => s.name === subjName);
                    const sems =
                      subj && subj.semesters.length > 0
                        ? subj.semesters
                        : state.curriculum.semesters;
                    const nextSem = sems.includes(editSemester) ? editSemester : sems[0] || '';
                    setEditSemester(nextSem);
                    const nextUnits = subj?.units[nextSem] || [];
                    if (nextUnits.length > 0) setEditUnit(nextUnits[0].num);
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Semester *
                  </span>
                  <select
                    value={editSemester}
                    onChange={(e) => {
                      const nextSem = e.target.value;
                      setEditSemester(nextSem);
                      setEditErrors((prev) => ({ ...prev, semester: false }));
                      const nextUnits = editSubjectObj?.units[nextSem] || [];
                      if (nextUnits.length > 0) setEditUnit(nextUnits[0].num);
                    }}
                    className="w-full px-gutter-sm py-gutter-sm rounded bg-light-surface border border-light-outline-variant text-body-md text-light-on-surface"
                  >
                    {editSemesters.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                    {editSemester && !editSemesters.includes(editSemester) && (
                      <option value={editSemester}>{editSemester}</option>
                    )}
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-light-on-surface">Unit *</span>
                  <select
                    value={editUnit}
                    onChange={(e) => {
                      setEditUnit(e.target.value);
                      setEditErrors((prev) => ({ ...prev, unit: false }));
                    }}
                    className="w-full px-gutter-sm py-gutter-sm rounded bg-light-surface border border-light-outline-variant text-body-md text-light-on-surface"
                  >
                    {editUnits.map((u) => (
                      <option key={u.num} value={u.num}>
                        {u.num} — {u.name}
                      </option>
                    ))}
                    {editUnit && !editUnits.some((u) => u.num === editUnit) && (
                      <option value={editUnit}>{editUnit}</option>
                    )}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface">
                  Tags (comma-separated)
                </span>
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  className="w-full px-gutter-sm py-gutter-xs rounded bg-light-surface border border-light-outline-variant text-body-md text-light-on-surface"
                />
              </label>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Contributor
                  </span>
                  <input
                    type="text"
                    value={editContributor}
                    onChange={(e) => setEditContributor(e.target.value)}
                    className="w-full px-gutter-sm py-gutter-xs rounded bg-light-surface border border-light-outline-variant text-body-md text-light-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-light-on-surface">Department</span>
                  <input
                    type="text"
                    value={editDept}
                    onChange={(e) => setEditDept(e.target.value)}
                    className="w-full px-gutter-sm py-gutter-xs rounded bg-light-surface border border-light-outline-variant text-body-md text-light-on-surface"
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setEditing(false)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant font-label text-label-md text-light-on-surface disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingEdit}
                className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md disabled:opacity-50"
              >
                {isSavingEdit ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Two-Column Workspace: Document Viewer (7 cols) + AI Study Assistant Panel (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* PDF Preview Area */}
        <section
          aria-label="PDF document preview"
          className="lg:col-span-7 luminous-panel rounded-lg overflow-hidden flex flex-col"
        >
          <div className="px-gutter-md py-gutter-sm bg-[#EFE9DF]/75 border-b border-[#D9D0C3]/85 flex flex-wrap items-center justify-between gap-gutter-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-mono-sm text-[#252322] truncate">
                {note.filename}
              </span>
              {hasUploadedPdfBlob && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-success-container text-on-success-container shrink-0">
                  {note.file_url ? 'Cloud PDF' : 'IndexedDB PDF'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-gutter-sm shrink-0">
              {pdfBlobUrl && (
                <div className="inline-flex items-center rounded border border-[#D9D0C3] bg-[#FCF9F2] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewerMode('reader')}
                    className={`px-2 py-0.5 rounded font-label text-label-sm ${
                      viewerMode === 'reader'
                        ? 'bg-[#511D2B] text-[#F5F0E7]'
                        : 'text-[#57524C] hover:text-[#252322]'
                    }`}
                  >
                    Reader
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewerMode('pdf')}
                    className={`px-2 py-0.5 rounded font-label text-label-sm ${
                      viewerMode === 'pdf'
                        ? 'bg-[#511D2B] text-[#F5F0E7]'
                        : 'text-[#57524C] hover:text-[#252322]'
                    }`}
                  >
                    PDF Embed
                  </button>
                </div>
              )}

              {viewerMode === 'reader' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    aria-label="Previous page"
                    className="w-8 h-8 rounded border border-[#D9D0C3] bg-[#FCF9F2] hover:border-[#D98B78] inline-flex items-center justify-center text-[#252322] disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      chevron_left
                    </span>
                  </button>
                  <span className="font-mono text-mono-sm text-[#252322] tabular-nums">
                    Page {page} / {note.pages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(note.pages, p + 1))}
                    disabled={page >= note.pages}
                    aria-label="Next page"
                    className="w-8 h-8 rounded border border-[#D9D0C3] bg-[#FCF9F2] hover:border-[#D98B78] inline-flex items-center justify-center text-[#252322] disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      chevron_right
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {viewerMode === 'pdf' && pdfBlobUrl ? (
            <div className="bg-[#E6DDD0]/55 p-gutter-sm">
              <iframe
                title={`PDF document ${note.filename}`}
                src={pdfBlobUrl}
                className="w-full h-[540px] rounded border border-[#D9D0C3] bg-white"
              />
            </div>
          ) : (
            <div className="p-gutter-lg bg-[#E6DDD0]/55 min-h-[460px] flex justify-center">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${note.id}-page-${page}`}
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className="bg-[#FCF9F2]/96 border border-[#D9D0C3] rounded p-gutter-xl w-full max-w-xl flex flex-col gap-gutter-md shadow-[0_12px_32px_-16px_rgba(81,29,43,0.22)]"
                >
                  <div className="border-b border-[#D9D0C3] pb-gutter-sm flex items-center justify-between">
                    <span className="font-mono text-mono-sm text-[#511D2B]">
                      {currentContent.sectionTag}
                    </span>
                    <span className="font-mono text-mono-sm text-[#57524C] tabular-nums">
                      Page {page}
                    </span>
                  </div>
                  <h2 className="font-headline text-headline-sm text-[#252322]">
                    {currentContent.heading}
                  </h2>
                  <p className="font-body text-body-md text-[#252322]">{currentContent.body}</p>
                  {currentContent.codeOrFormula && (
                    <pre className="bg-[#EFE9DF] border border-[#D9D0C3] rounded p-gutter-md font-mono text-mono-md text-[#252322] overflow-x-auto whitespace-pre-wrap">
                      {currentContent.codeOrFormula}
                    </pre>
                  )}
                  {currentContent.subheading && (
                    <h3 className="font-title text-title-md text-[#252322]">
                      {currentContent.subheading}
                    </h3>
                  )}
                  {currentContent.subBody && (
                    <p className="font-body text-body-md text-[#252322]">
                      {currentContent.subBody}
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* AI Study Assistant Panel */}
        <aside
          aria-labelledby="ai-aid-heading"
          className="lg:col-span-5 luminous-panel-soft border-[#D98B78]/45 rounded-lg overflow-hidden flex flex-col shadow-[0_18px_42px_-20px_rgba(81,29,43,0.36)]"
        >
          <div
            className="relative p-gutter-lg border-b border-[#D98B78]/40 flex items-center justify-between gap-gutter-sm"
            style={{
              background:
                'linear-gradient(135deg, #511D2B 0%, #34111E 54%, #180A10 100%)',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 85% 22%, rgba(255, 180, 154, 0.24) 0%, rgba(146, 86, 136, 0.12) 45%, rgba(24, 10, 16, 0) 72%)',
              }}
            />
            <div className="relative z-10 flex items-center gap-gutter-sm">
              <div className="w-9 h-9 rounded-md bg-[#FFB49A]/15 border border-[#FFB49A]/45 text-[#FFB49A] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  auto_stories
                </span>
              </div>
              <div>
                <h2 id="ai-aid-heading" className="font-title text-title-md text-[#F5F0E7]">
                  AI Study Assistant
                </h2>
                <p className="font-body text-body-sm text-[#FFB49A]/90">
                  {scannedPdfError
                    ? 'OCR / Readable Text Required'
                    : geminiDisconnected || showingDemo
                    ? 'Labelled Mock Mode · Offline / Key Fallback'
                    : 'Live Gemini · Grounded in PDF'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void fetchStudyAid(aiMode, true)}
              disabled={aiLoading}
              title="Regenerate study aid"
              className="relative z-10 inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded border border-[#D98B78]/45 bg-[#180A10]/45 text-[#F5F0E7] hover:border-[#FFB49A] font-label text-label-sm disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                refresh
              </span>
              <span>Retry</span>
            </button>
          </div>

          <div className="p-gutter-lg flex flex-col gap-gutter-md">
            <div
              className={`rounded px-gutter-sm py-gutter-xs flex items-center justify-between gap-gutter-xs border ${
                scannedPdfError
                  ? 'bg-light-error-container/75 border-light-error/35 text-light-on-error-container'
                  : geminiDisconnected || showingDemo
                  ? 'bg-warning-container/80 border-warning/35 text-on-warning-container'
                  : 'bg-[#F5EAD4]/75 border-[#D98B78]/40 text-[#412D00]'
              }`}
            >
              <div className="flex items-center gap-gutter-xs min-w-0">
                <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                  {scannedPdfError
                    ? 'scan_delete'
                    : geminiDisconnected || showingDemo
                    ? 'science'
                    : 'picture_as_pdf'}
                </span>
                <span className="font-label text-label-sm truncate">
                  {scannedPdfError
                    ? `No readable text in ${note.filename} (OCR needed)`
                    : showingDemo || geminiDisconnected
                    ? `Labelled Mock Mode (Offline / No Key): ${note.filename}`
                    : `Source PDF: ${note.filename}`}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-gutter-xs" role="tablist" aria-label="Study aid modes">
              {(
                [
                  { mode: 'summary', icon: 'summarize', label: 'Summarize' },
                  { mode: 'explain', icon: 'lightbulb', label: 'Explain Key Concepts' },
                  { mode: 'definitions', icon: 'menu_book', label: 'Extract Definitions' },
                  { mode: 'questions', icon: 'quiz', label: 'Generate Revision Questions' },
                ] as const
              ).map((btn) => {
                const selected = aiMode === btn.mode;
                return (
                  <button
                    key={btn.mode}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    disabled={aiLoading}
                    onClick={() => {
                      setAiMode(btn.mode);
                      void fetchStudyAid(btn.mode);
                    }}
                    className={`text-left px-gutter-sm py-gutter-sm rounded font-label text-label-md flex items-center gap-gutter-xs transition-all duration-state-change disabled:opacity-60 ${
                      selected
                        ? 'bg-[#511D2B] text-[#F5F0E7] border border-[#D98B78]/65 shadow-[0_4px_14px_-4px_rgba(81,29,43,0.45)]'
                        : 'bg-[#FCF9F2] border border-[#D9D0C3] text-[#252322] hover:border-[#D98B78]'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[16px] ${
                        selected ? 'text-[#FFB49A]' : 'text-[#511D2B]'
                      }`}
                      aria-hidden="true"
                    >
                      {btn.icon}
                    </span>
                    <span>{btn.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="luminous-card rounded p-gutter-md flex flex-col gap-gutter-sm min-h-[190px] overflow-hidden">
              <AnimatePresence mode="wait" initial={false}>
                {aiLoading ? (
                  <motion.div
                    key="ai-loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="flex flex-col gap-gutter-sm"
                    aria-live="polite"
                  >
                    <div className="flex items-center gap-gutter-xs text-[#511D2B]">
                      <span
                        className={`inline-block w-3.5 h-3.5 rounded-full border-2 border-[#D98B78] border-t-[#511D2B] ${
                          prefersReduced ? '' : 'animate-spin'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-label text-label-sm text-[#511D2B]">
                        Synthesizing study aid from PDF…
                      </span>
                    </div>
                    <div className="h-4 w-2/3 rounded luminous-shimmer" />
                    <div className="h-3 w-full rounded luminous-shimmer" />
                    <div className="h-3 w-5/6 rounded luminous-shimmer" />
                    <div className="h-3 w-4/5 rounded luminous-shimmer" />
                  </motion.div>
                ) : aiError && !activeOutput ? (
                  <motion.div
                    key="ai-error"
                    initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col gap-gutter-sm"
                  >
                    <span className="font-label text-label-md text-light-error">
                      {scannedPdfError
                        ? 'Scanned PDF — Readable Text or OCR Required'
                        : geminiDisconnected
                        ? 'Configuration Required — Gemini Not Connected'
                        : 'Study Assistant Error'}
                    </span>
                    <p className="font-body text-body-sm text-[#57524C]">{aiError}</p>
                    {geminiDisconnected && !scannedPdfError && (
                      <p className="font-mono text-[11px] bg-[#EFE9DF] border border-[#D9D0C3] rounded p-2 text-[#252322]">
                        Setup: Set GEMINI_API_KEY in server environment (.env or Settings &gt; Secrets) and restart server.
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs">
                      <button
                        type="button"
                        onClick={() => void fetchStudyAid(aiMode, true)}
                        className="btn-interactive px-gutter-sm py-1.5 rounded bg-[#511D2B] text-[#F5F0E7] font-label text-label-sm hover:bg-[#6E3543]"
                      >
                        Retry Live Gemini
                      </button>
                      {geminiDisconnected && !scannedPdfError && (
                        <button
                          type="button"
                          onClick={() => {
                            const preview = buildOfflineDemoStudyAid(note, aiMode);
                            setDemoPreviewMap((prev) => ({
                              ...prev,
                              [note.id]: {
                                ...(prev[note.id] || {}),
                                [aiMode]: preview,
                              },
                            }));
                          }}
                          className="btn-interactive px-gutter-sm py-1.5 rounded border border-[#D9D0C3] text-[#252322] hover:border-[#D98B78] font-label text-label-sm"
                        >
                          Use Mock Mode (Not Live)
                        </button>
                      )}
                    </div>
                  </motion.div>
                ) : activeOutput ? (
                  <motion.div
                    key={`${note.id}-${activeOutput.mode}-${showingDemo ? 'demo' : 'live'}`}
                    initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col gap-gutter-sm"
                  >
                    {activeOutput.mode === 'summary' && (
                      <>
                        <span className="font-label text-label-md text-[#511D2B]">
                          {activeOutput.result.heading}
                        </span>
                        <ul className="list-disc pl-5 flex flex-col gap-gutter-xs font-body text-body-md text-[#252322]">
                          {activeOutput.result.bullets.map((b, idx) => (
                            <li key={idx}>
                              <strong>{b.term}:</strong> {b.detail}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}

                    {activeOutput.mode === 'explain' && (
                      <>
                        <span className="font-label text-label-md text-[#511D2B]">
                          {activeOutput.result.heading}
                        </span>
                        <div className="bg-brass-container/55 border border-[#D98B78]/35 rounded p-gutter-sm font-body text-body-sm text-on-brass-container">
                          <strong>Analogy:</strong> {activeOutput.result.analogy}
                        </div>
                        {activeOutput.result.paragraphs.map((p, idx) => (
                          <p key={idx} className="font-body text-body-md text-[#252322]">
                            {p}
                          </p>
                        ))}
                      </>
                    )}

                    {activeOutput.mode === 'definitions' && (
                      <>
                        <span className="font-label text-label-md text-[#511D2B]">
                          {activeOutput.result.heading}
                        </span>
                        <dl className="flex flex-col gap-gutter-sm font-body text-body-md text-[#252322]">
                          {activeOutput.result.items.map((item, idx) => (
                            <div key={idx}>
                              <dt className="font-semibold text-[#252322]">{item.term}</dt>
                              <dd className="text-[#57524C]">{item.definition}</dd>
                            </div>
                          ))}
                        </dl>
                      </>
                    )}

                    {activeOutput.mode === 'questions' && (
                      <>
                        <span className="font-label text-label-md text-[#511D2B]">
                          {activeOutput.result.heading}
                        </span>
                        <ol className="list-decimal pl-5 flex flex-col gap-gutter-sm font-body text-body-md text-[#252322]">
                          {activeOutput.result.questions.map((q, idx) => (
                            <li key={idx}>
                              <div className="flex flex-col gap-0.5">
                                <span>
                                  {q.prompt}{' '}
                                  <span className="font-mono text-mono-sm text-[#511D2B]">
                                    ({q.marks})
                                  </span>
                                </span>
                                <span className="font-body text-body-sm text-[#57524C]">
                                  Key hint: {q.hint}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ol>
                      </>
                    )}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </aside>
      </div>

      {/* Related Notes Section */}
      {relatedNotes.length > 0 && (
        <section
          aria-labelledby="related-notes-heading"
          className="luminous-panel-soft rounded-xl p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="related-notes-heading" className="font-headline text-headline-sm text-[#252322]">
              Related notes
            </h2>
            <button
              type="button"
              onClick={() =>
                navigate('browse', {
                  browsePrefill: { subject: note.subject },
                })
              }
              className="font-label text-label-md text-[#511D2B] hover:underline"
            >
              Browse all {note.subject}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            {relatedNotes.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => openNoteDetails(rel.id)}
                className="text-left luminous-card luminous-card-hover rounded-lg p-gutter-md flex flex-col justify-between gap-gutter-sm"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-mono-sm text-[#511D2B] truncate">
                    {rel.subject} · {rel.unit}
                  </span>
                  <h3 className="font-title text-title-sm text-[#252322] line-clamp-2">
                    {rel.title}
                  </h3>
                </div>
                <span className="font-body text-body-sm text-[#57524C] tabular-nums">
                  {rel.contributor} · {rel.pages} pages
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Report Note Modal */}
      <AnimatePresence>
        {reportOpen && (
          <motion.div
            key="report-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="fixed inset-0 z-50 bg-[#180A10]/55 backdrop-blur-[1px] flex items-center justify-center p-gutter-md"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setReportOpen(false);
            }}
          >
            <motion.div
              key="report-card"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="bg-[#FCF9F2] border border-[#D9D0C3] border-t-2 border-t-[#D98B78] rounded-lg max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
            >
              <h2 id="report-title" className="font-title text-title-lg text-[#252322]">
                Report Note
              </h2>
              <p className="font-body text-body-sm text-[#57524C]">
                Let your Class Representative know if there is an issue with this document.
              </p>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-gutter-sm py-gutter-sm rounded bg-[#F5F0E7] border border-[#D9D0C3] text-body-md text-[#252322]"
              >
                <option>Blurry or unreadable pages</option>
                <option>Wrong subject or unit tagged</option>
                <option>Duplicate note already exists</option>
                <option>Incomplete syllabus coverage</option>
                <option>Other (specify below)</option>
              </select>
              {reportReason === 'Other (specify below)' && (
                <textarea
                  rows={2}
                  value={customReportReason}
                  onChange={(e) => setCustomReportReason(e.target.value)}
                  placeholder="Describe the issue…"
                  className="w-full px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-[#252322]"
                />
              )}
              <div className="flex justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="btn-interactive px-gutter-md py-gutter-xs rounded border border-[#D9D0C3] font-label text-label-md hover:border-[#D98B78]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const finalReason =
                      reportReason === 'Other (specify below)'
                        ? customReportReason.trim() || 'Inaccurate or problematic note content'
                        : reportReason;
                    reportNote(note.id, finalReason);
                    setReportOpen(false);
                    setCustomReportReason('');
                    setReportedBanner(true);
                  }}
                  className="btn-interactive px-gutter-md py-gutter-xs rounded bg-light-error text-light-on-error font-label text-label-md"
                >
                  Submit Report
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
