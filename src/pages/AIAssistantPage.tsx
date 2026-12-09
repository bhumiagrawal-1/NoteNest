import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SearchableSelect } from '../components/SearchableSelect';
import { useNoteNest } from '../context/NoteNestContext';
import type { NoteItem, StudyAidMode, StudyAidResponse } from '../types';
import { validatePdfFileSignature } from '../utils/pdfSignature';
import { extractPdfContent } from '../utils/pdfTextExtractor';
import { buildOfflineDemoStudyAid } from './NoteDetailsPage';

export function AIAssistantPage() {
  const { state, aiCache, cacheStudyAid, openNoteDetails } = useNoteNest();

  const selectableNotes = useMemo(
    () =>
      state.notes.filter(
        (n) =>
          n.status === 'approved' ||
          (n.uploader_email &&
            n.uploader_email.toLowerCase() === state.user.email.toLowerCase()) ||
          n.uploader_id === state.user.id ||
          n.contributor === state.user.name
      ),
    [state.notes, state.user.email, state.user.id, state.user.name]
  );

  const [sourceMode, setSourceMode] = useState<'archive' | 'local'>('archive');
  const [selectedNoteId, setSelectedNoteId] = useState<string>(
    selectableNotes[0]?.id || state.notes[0]?.id || ''
  );
  const [localNote, setLocalNote] = useState<NoteItem | null>(null);
  const [localError, setLocalError] = useState('');
  const [localParsing, setLocalParsing] = useState(false);

  const [aiMode, setAiMode] = useState<StudyAidMode>('summary');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [scannedPdfError, setScannedPdfError] = useState(false);
  const [geminiDisconnected, setGeminiDisconnected] = useState(false);
  const [geminiServerReady, setGeminiServerReady] = useState<boolean | null>(null);
  const [mockMap, setMockMap] = useState<
    Record<string, Partial<Record<StudyAidMode, StudyAidResponse>>>
  >({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const latestReqRef = useRef(0);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.geminiConfigured === 'boolean') {
          setGeminiServerReady(data.geminiConfigured);
        }
      })
      .catch(() => {
        setGeminiServerReady(false);
      });
  }, []);

  const activeNote: NoteItem | null = useMemo(() => {
    if (sourceMode === 'local') return localNote;
    return (
      selectableNotes.find((n) => n.id === selectedNoteId) || selectableNotes[0] || null
    );
  }, [sourceMode, localNote, selectableNotes, selectedNoteId]);

  const activeAid: StudyAidResponse | undefined = activeNote
    ? aiCache[activeNote.id]?.[aiMode] || mockMap[activeNote.id]?.[aiMode]
    : undefined;
  const isShowingMock = Boolean(
    activeNote && !aiCache[activeNote.id]?.[aiMode] && mockMap[activeNote.id]?.[aiMode]
  );

  const runStudyAid = useCallback(
    async (mode: StudyAidMode, force = false) => {
      if (!activeNote) return;

      const hasExtractableText =
        activeNote.hasReadableText !== false &&
        (Boolean(activeNote.rawPdfText?.trim()) ||
          activeNote.pagesContent.some((p) =>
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

      if (!force && aiCache[activeNote.id]?.[mode]) {
        setAiError('');
        setScannedPdfError(false);
        setAiLoading(false);
        return;
      }

      const reqId = ++latestReqRef.current;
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
              title: activeNote.title,
              subject: activeNote.subject,
              semester: activeNote.semester,
              unit: activeNote.unit,
              filename: activeNote.filename,
              description: activeNote.description,
              rawPdfText: activeNote.rawPdfText,
              hasReadableText: activeNote.hasReadableText,
              pagesContent: activeNote.pagesContent,
            },
          }),
        });

        const activateLabelledMock = () => {
          const demo = buildOfflineDemoStudyAid(activeNote, mode);
          setGeminiDisconnected(true);
          setScannedPdfError(false);
          setAiError('');
          setMockMap((prev) => ({
            ...prev,
            [activeNote.id]: {
              ...(prev[activeNote.id] || {}),
              [mode]: demo,
            },
          }));
        };

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const rawText = await res.text();
        if (!contentType.includes('application/json')) {
          if (latestReqRef.current === reqId) activateLabelledMock();
          return;
        }

        let data: {
          code?: string;
          error?: string;
          mode?: StudyAidMode;
          result?: unknown;
        } | null = null;
        try {
          data = JSON.parse(rawText);
        } catch {
          if (latestReqRef.current === reqId) activateLabelledMock();
          return;
        }

        if (!res.ok) {
          if (latestReqRef.current === reqId) {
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
          if (latestReqRef.current === reqId) activateLabelledMock();
          return;
        }

        if (latestReqRef.current === reqId) {
          setGeminiDisconnected(false);
          setScannedPdfError(false);
        }
        cacheStudyAid(activeNote.id, mode, data as StudyAidResponse);
      } catch {
        if (latestReqRef.current === reqId) {
          const demo = buildOfflineDemoStudyAid(activeNote, mode);
          setGeminiDisconnected(true);
          setScannedPdfError(false);
          setAiError('');
          setMockMap((prev) => ({
            ...prev,
            [activeNote.id]: {
              ...(prev[activeNote.id] || {}),
              [mode]: demo,
            },
          }));
        }
      } finally {
        if (latestReqRef.current === reqId) {
          setAiLoading(false);
        }
      }
    },
    [activeNote, aiCache, cacheStudyAid]
  );

  const handleLocalFile = async (file: File) => {
    setLocalError('');
    setAiError('');
    setScannedPdfError(false);
    setLocalParsing(true);

    try {
      const sig = await validatePdfFileSignature(file);
      if (!sig.valid) {
        setLocalError(
          sig.errorMessage ||
            'Security Alert: Only authentic PDF files (%PDF / 25 50 44 46) can be analyzed.'
        );
        setLocalNote(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      const extracted = await extractPdfContent(file, {
        title: file.name.replace(/\.pdf$/i, ''),
        subject: 'Local Study Document',
        unit: 'Uploaded PDF',
      });

      const syntheticNote: NoteItem = {
        id: `local-ai-${Date.now()}`,
        uploader_id: state.user.id,
        title: file.name.replace(/\.pdf$/i, ''),
        description: `Local PDF selected for AI study aid analysis (${extracted.pageCount} pages).`,
        subject: 'Local Study Document',
        semester: 'Current Session',
        unit: 'Local PDF',
        fileType: 'PDF',
        filename: file.name,
        storage_path: '',
        pages: extracted.pageCount,
        size: `${Math.max(0.1, file.size / (1024 * 1024)).toFixed(1)} MB`,
        date: new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
        timestamp: Date.now(),
        contributor: state.user.name,
        dept: state.user.department,
        savesCount: 0,
        status: 'pending',
        tags: ['local-pdf'],
        snippet: extracted.extractedText.slice(0, 180),
        pagesContent: extracted.pagesContent,
        rawPdfText: extracted.extractedText,
        hasReadableText: extracted.hasReadableText,
      };
      setLocalNote(syntheticNote);
      if (!extracted.hasReadableText) {
        setScannedPdfError(true);
        setAiError(
          'This PDF appears to be scanned or image-only with no extractable text. Readable text or OCR is required before AI study aids can be generated.'
        );
      }
    } catch {
      setLocalError('Unable to read the selected PDF file.');
    } finally {
      setLocalParsing(false);
    }
  };

  const modes: Array<{ id: StudyAidMode; label: string; icon: string }> = [
    { id: 'summary', label: 'Summarize', icon: 'summarize' },
    { id: 'explain', label: 'Explain Key Concepts', icon: 'lightbulb' },
    { id: 'definitions', label: 'Extract Definitions', icon: 'menu_book' },
    { id: 'questions', label: 'Generate Revision Questions', icon: 'quiz' },
  ];

  return (
    <main className="flex-1 min-w-0 max-w-[1120px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-[#FFB49A] uppercase tracking-[0.14em]">
            Note-Grounded Study Workbench
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#F5F0E7]">
            AI Study Assistant
          </h1>
          <p className="font-body text-body-md text-[#E4CFC9] max-w-2xl">
            Generate structured summaries, plain-language explanations, exam definitions, and
            practice questions grounded directly in extracted PDF text.
          </p>
        </div>

        <span
          className={`self-start sm:self-auto inline-flex items-center gap-1.5 px-gutter-sm py-1 rounded-full font-label text-label-sm border ${
            geminiServerReady
              ? 'bg-success-container text-on-success-container border-on-success-container/25'
              : 'bg-[#1E0A11]/85 text-[#FFB49A] border-[#D98B78]/40'
          }`}
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            {geminiServerReady ? 'auto_awesome' : 'info'}
          </span>
          <span>
            {geminiServerReady === null
              ? 'Checking Gemini Status…'
              : geminiServerReady
              ? 'Live Gemini Ready (gemini-4-hydrogen)'
              : 'Labelled Mock Mode Fallback Active'}
          </span>
        </span>
      </div>

      {/* Source Selection Card */}
      <section aria-label="Select study document" className="luminous-panel rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs p-1 rounded-lg bg-[#EFE9DF] border border-[#D9D0C3]">
            <button
              type="button"
              onClick={() => setSourceMode('archive')}
              className={`px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors ${
                sourceMode === 'archive'
                  ? 'bg-[#511D2B] text-[#F5F0E7]'
                  : 'text-[#57524C] hover:text-[#252322]'
              }`}
            >
              Choose from NoteNest Archive
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('local')}
              className={`px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors ${
                sourceMode === 'local'
                  ? 'bg-[#511D2B] text-[#F5F0E7]'
                  : 'text-[#57524C] hover:text-[#252322]'
              }`}
            >
              Analyze a Local PDF
            </button>
          </div>

          {sourceMode === 'archive' && activeNote && (
            <button
              type="button"
              onClick={() => openNoteDetails(activeNote.id)}
              className="font-label text-label-sm text-[#511D2B] hover:underline inline-flex items-center gap-1"
            >
              <span>Open Full Note Details</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                open_in_new
              </span>
            </button>
          )}
        </div>

        {sourceMode === 'archive' ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-end">
            <div className="md:col-span-8 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-[#252322]">Select Lecture Note</span>
              <SearchableSelect
                ariaLabel="Select lecture note for AI Study Assistant"
                value={selectedNoteId}
                options={selectableNotes.map((n) => ({
                  value: n.id,
                  label: n.title,
                  meta: `${n.subject} · ${n.unit}`,
                }))}
                onChange={(id) => {
                  setSelectedNoteId(id);
                  setAiError('');
                  setScannedPdfError(false);
                }}
              />
            </div>
            <div className="md:col-span-4 flex justify-end">
              <button
                type="button"
                disabled={!activeNote || aiLoading}
                onClick={() => void runStudyAid(aiMode, true)}
                className="btn-interactive w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-[#511D2B] text-[#F5F0E7] hover:bg-[#6E3543] font-label text-label-md disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px] text-[#FFB49A]" aria-hidden="true">
                  auto_awesome
                </span>
                <span>{aiLoading ? 'Analyzing PDF…' : 'Generate Study Aid'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-md">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleLocalFile(file);
                }}
                className="hidden"
                id="ai-local-pdf-input"
              />
              <label
                htmlFor="ai-local-pdf-input"
                className="btn-interactive cursor-pointer inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-[#D98B78] bg-[#FCF9F2] text-[#511D2B] hover:bg-[#511D2B] hover:text-[#F5F0E7] font-label text-label-md"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  upload_file
                </span>
                <span>{localParsing ? 'Validating & Extracting PDF…' : 'Choose Local PDF'}</span>
              </label>

              {localNote && (
                <div className="flex items-center gap-gutter-sm">
                  <span className="font-mono text-mono-sm text-[#252322]">
                    {localNote.filename} · {localNote.pages} pages ·{' '}
                    {localNote.hasReadableText ? 'Readable text extracted' : 'Scanned / no text'}
                  </span>
                  <button
                    type="button"
                    disabled={aiLoading || localNote.hasReadableText === false}
                    onClick={() => void runStudyAid(aiMode, true)}
                    className="btn-interactive px-gutter-md py-gutter-xs rounded bg-[#511D2B] text-[#F5F0E7] font-label text-label-sm disabled:opacity-45"
                  >
                    Generate Study Aid
                  </button>
                </div>
              )}
            </div>

            {localError && (
              <div
                role="alert"
                className="rounded-lg border border-light-error/50 bg-light-error-container p-gutter-sm flex items-start gap-gutter-xs text-light-on-error-container font-body text-body-sm"
              >
                <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                  gpp_bad
                </span>
                <span>{localError}</span>
              </div>
            )}
          </div>
        )}

        {activeNote && (
          <div className="rounded border border-[#D9D0C3] bg-[#F5F0E7]/85 p-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-col">
              <span className="font-title text-title-sm text-[#252322]">{activeNote.title}</span>
              <span className="font-mono text-mono-sm text-[#57524C]">
                {activeNote.subject} · {activeNote.semester} · {activeNote.unit} ·{' '}
                {activeNote.filename}
              </span>
            </div>
            <span className="font-mono text-mono-sm text-[#511D2B]">
              {activeNote.rawPdfText?.trim()
                ? `${activeNote.rawPdfText.trim().length} extracted chars`
                : `${activeNote.pagesContent.length} structured sections`}
            </span>
          </div>
        )}
      </section>

      {/* AI Output Workspace */}
      <section aria-label="AI Study Aid Output" className="luminous-panel border-t-2 border-t-[#D98B78] rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
        <div role="tablist" aria-label="AI Study Modes" className="flex flex-wrap gap-gutter-xs">
          {modes.map((m) => {
            const active = aiMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setAiMode(m.id);
                  void runStudyAid(m.id);
                }}
                className={`btn-interactive inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-lg border font-label text-label-md transition-colors ${
                  active
                    ? 'bg-[#511D2B] text-[#F5F0E7] border-[#D98B78]/60'
                    : 'bg-[#FCF9F2] text-[#252322] border-[#D9D0C3] hover:border-[#D98B78]'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  {m.icon}
                </span>
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {isShowingMock && (
          <div className="rounded border border-brass/40 bg-warning-container/60 px-gutter-md py-gutter-xs flex items-center gap-gutter-xs text-on-warning-container font-body text-body-sm">
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              science
            </span>
            <span>
              <strong>Labelled Mock Mode (Not Live Gemini):</strong> Generated cleanly from
              extracted PDF text while offline or without a configured server{' '}
              <code>GEMINI_API_KEY</code>.
            </span>
          </div>
        )}

        {aiLoading && (
          <div className="rounded-lg border border-[#D9D0C3] bg-[#FCF9F2] p-gutter-lg flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[22px] text-[#511D2B] animate-spin" aria-hidden="true">
              progress_activity
            </span>
            <span className="font-body text-body-md text-[#252322]">
              Analyzing extracted PDF text for &ldquo;{activeNote?.title}&rdquo;…
            </span>
          </div>
        )}

        {!aiLoading && scannedPdfError && (
          <div
            role="alert"
            className="rounded-lg border border-light-error/45 bg-light-error-container p-gutter-md flex flex-col gap-gutter-xs text-light-on-error-container"
          >
            <div className="flex items-center gap-gutter-xs font-title text-title-sm">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                document_scanner
              </span>
              <span>Scanned / Image-Only PDF Detected</span>
            </div>
            <p className="font-body text-body-sm">
              {aiError ||
                'No selectable text could be extracted from this PDF. Run OCR or select a text-based PDF before generating AI study aids.'}
            </p>
          </div>
        )}

        {!aiLoading && !scannedPdfError && aiError && !activeAid && (
          <div className="rounded-lg border border-[#D98B78]/45 bg-[#FCF9F2] p-gutter-md flex flex-col gap-gutter-sm">
            <p className="font-body text-body-sm text-[#511D2B]">{aiError}</p>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => void runStudyAid(aiMode, true)}
                className="btn-interactive px-gutter-md py-gutter-xs rounded border border-[#D9D0C3] font-label text-label-sm text-[#252322]"
              >
                Retry Live Gemini
              </button>
              {geminiDisconnected && activeNote && (
                <button
                  type="button"
                  onClick={() => {
                    const demo = buildOfflineDemoStudyAid(activeNote, aiMode);
                    setMockMap((prev) => ({
                      ...prev,
                      [activeNote.id]: {
                        ...(prev[activeNote.id] || {}),
                        [aiMode]: demo,
                      },
                    }));
                    setAiError('');
                  }}
                  className="btn-interactive px-gutter-md py-gutter-xs rounded bg-[#511D2B] text-[#F5F0E7] font-label text-label-sm"
                >
                  Preview in Mock Mode (Not Live Gemini)
                </button>
              )}
            </div>
          </div>
        )}

        {!aiLoading && activeAid && (
          <div className="rounded-lg border border-[#D9D0C3] bg-[#FCF9F2] p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-sm text-[#252322]">
              {activeAid.result.heading}
            </h2>

            {activeAid.mode === 'summary' && (
              <ul className="flex flex-col gap-gutter-sm">
                {activeAid.result.bullets.map((b, i) => (
                  <li key={i} className="flex items-start gap-gutter-sm font-body text-body-md text-[#252322]">
                    <span className="font-mono text-mono-sm text-[#511D2B] mt-1">0{i + 1}</span>
                    <span>
                      <strong>{b.term}:</strong> {b.detail}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {activeAid.mode === 'explain' && (
              <div className="flex flex-col gap-gutter-sm">
                <div className="rounded bg-[#F5F0E7] border border-[#D98B78]/35 p-gutter-sm font-body text-body-md text-[#252322]">
                  <strong>Intuitive Analogy:</strong> {activeAid.result.analogy}
                </div>
                {activeAid.result.paragraphs.map((p, i) => (
                  <p key={i} className="font-body text-body-md text-[#252322]">
                    {p}
                  </p>
                ))}
              </div>
            )}

            {activeAid.mode === 'definitions' && (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                {activeAid.result.items.map((item, i) => (
                  <div key={i} className="rounded border border-[#D9D0C3] bg-[#F5F0E7]/75 p-gutter-sm">
                    <dt className="font-title text-title-sm text-[#511D2B]">{item.term}</dt>
                    <dd className="font-body text-body-sm text-[#252322] mt-1">{item.definition}</dd>
                  </div>
                ))}
              </dl>
            )}

            {activeAid.mode === 'questions' && (
              <ol className="flex flex-col gap-gutter-sm">
                {activeAid.result.questions.map((q, i) => (
                  <li key={i} className="rounded border border-[#D9D0C3] bg-[#F5F0E7]/75 p-gutter-sm flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-mono-sm text-[#511D2B]">Question {i + 1}</span>
                      <span className="font-mono text-mono-sm px-2 py-0.5 rounded bg-[#511D2B]/10 text-[#511D2B]">
                        {q.marks}
                      </span>
                    </div>
                    <p className="font-title text-title-sm text-[#252322]">{q.prompt}</p>
                    <p className="font-body text-body-sm text-[#57524C]">
                      <strong>Answer Hint:</strong> {q.hint}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {!aiLoading && !aiError && !activeAid && activeNote && (
          <div className="rounded-lg border border-dashed border-[#D9D0C3] p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
            <p className="font-body text-body-md text-[#57524C]">
              Select a study mode above or click <strong>Generate Study Aid</strong> to analyze{' '}
              <strong>{activeNote.title}</strong>.
            </p>
            <button
              type="button"
              onClick={() => void runStudyAid(aiMode, true)}
              className="btn-interactive px-gutter-md py-gutter-xs rounded bg-[#511D2B] text-[#F5F0E7] font-label text-label-md"
            >
              Generate {modes.find((m) => m.id === aiMode)?.label}
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
