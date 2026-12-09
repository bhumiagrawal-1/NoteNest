import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { useEffect, useMemo, useState } from 'react';
import { BookmarkIcon } from '../components/BookmarkIcon';
import { SearchableSelect } from '../components/SearchableSelect';
import { useNoteNest } from '../context/NoteNestContext';
import type { NoteItem } from '../types';
import { downloadNoteAsPdf, resolveNotePdfBlob } from '../utils/pdfExport';

type ViewStateMode = 'results' | 'loading' | 'no-results' | 'empty';

export function BrowseNotesPage() {
  const {
    state,
    browseFilters,
    setBrowseFilters,
    resetBrowseFilters,
    navigate,
    openNoteDetails,
    toggleSaveNote,
    incrementDownloadCount,
    reportNote,
  } = useNoteNest();

  const [manualViewState, setManualViewState] = useState<ViewStateMode | null>(null);
  const [previewNote, setPreviewNote] = useState<NoteItem | null>(null);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<NoteItem | null>(null);
  const [reportReason, setReportReason] = useState('Blurry or unreadable pages');
  const [customReason, setCustomReason] = useState('');
  const prefersReduced = useReducedMotion();

  const {
    query: searchQuery,
    subject: subjectFilter,
    semester: semesterFilter,
    unit: unitFilter,
    fileType: fileTypeFilter,
    sortBy,
  } = browseFilters;

  useEffect(() => {
    let activeUrl: string | null = null;
    if (!previewNote) {
      setPreviewPdfUrl(null);
      return;
    }
    resolveNotePdfBlob(previewNote)
      .then(({ blob, isOriginalUpload }) => {
        if (isOriginalUpload) {
          activeUrl = URL.createObjectURL(blob);
          setPreviewPdfUrl(activeUrl);
        } else {
          setPreviewPdfUrl(null);
        }
      })
      .catch(() => setPreviewPdfUrl(null));

    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [previewNote]);

  const approvedNotes = useMemo(
    () => state.notes.filter((n) => n.status === 'approved'),
    [state.notes]
  );

  // Build quick unit topic lookup from curriculum so searching by syllabus topic works too
  const unitTopicLookup = useMemo(() => {
    const map = new Map<string, string>();
    state.curriculum.subjects.forEach((s) => {
      Object.entries(s.units).forEach(([sem, list]) => {
        list.forEach((u) => {
          map.set(`${s.name}::${sem}::${u.num}`, u.name.toLowerCase());
        });
      });
    });
    return map;
  }, [state.curriculum.subjects]);

  // Dependent unit options based on selected subject & semester
  const availableUnits = useMemo(() => {
    const unitSet = new Set<string>();
    const targetSubjects =
      subjectFilter === 'all'
        ? state.curriculum.subjects
        : state.curriculum.subjects.filter((s) => s.name === subjectFilter);

    targetSubjects.forEach((s) => {
      if (semesterFilter === 'all') {
        Object.values(s.units).forEach((list) => list.forEach((u) => unitSet.add(u.num)));
      } else {
        (s.units[semesterFilter] || []).forEach((u) => unitSet.add(u.num));
      }
    });

    approvedNotes
      .filter(
        (n) =>
          (subjectFilter === 'all' || n.subject === subjectFilter) &&
          (semesterFilter === 'all' || n.semester === semesterFilter)
      )
      .forEach((n) => unitSet.add(n.unit));

    return Array.from(unitSet).sort();
  }, [state.curriculum.subjects, approvedNotes, subjectFilter, semesterFilter]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matches = approvedNotes.filter((note) => {
      const unitTopic = unitTopicLookup.get(`${note.subject}::${note.semester}::${note.unit}`) || '';
      const matchQ =
        !q ||
        note.title.toLowerCase().includes(q) ||
        note.description.toLowerCase().includes(q) ||
        note.subject.toLowerCase().includes(q) ||
        note.unit.toLowerCase().includes(q) ||
        unitTopic.includes(q) ||
        note.contributor.toLowerCase().includes(q) ||
        note.tags.some((t) => t.toLowerCase().includes(q));
      const matchSubject = subjectFilter === 'all' || note.subject === subjectFilter;
      const matchSemester = semesterFilter === 'all' || note.semester === semesterFilter;
      const matchUnit = unitFilter === 'all' || note.unit === unitFilter;
      const matchFileType = fileTypeFilter === 'all' || note.fileType === fileTypeFilter;
      return matchQ && matchSubject && matchSemester && matchUnit && matchFileType;
    });

    const relevanceScore = (n: NoteItem) => {
      if (!q) return 0;
      let score = 0;
      if (n.title.toLowerCase().includes(q)) score += 5;
      if (n.subject.toLowerCase().includes(q)) score += 3;
      if (n.tags.some((t) => t.toLowerCase().includes(q))) score += 3;
      if (n.unit.toLowerCase().includes(q)) score += 2;
      if (n.description.toLowerCase().includes(q)) score += 1;
      return score;
    };

    return [...matches].sort((a, b) => {
      if (sortBy === 'saved') return b.savesCount - a.savesCount;
      if (sortBy === 'relevance' && q) {
        const diff = relevanceScore(b) - relevanceScore(a);
        if (diff !== 0) return diff;
      }
      return b.timestamp - a.timestamp;
    });
  }, [
    approvedNotes,
    unitTopicLookup,
    searchQuery,
    subjectFilter,
    semesterFilter,
    unitFilter,
    fileTypeFilter,
    sortBy,
  ]);

  const activeViewState: ViewStateMode = useMemo(() => {
    if (manualViewState) return manualViewState;
    if (approvedNotes.length === 0) return 'empty';
    if (filteredNotes.length === 0) return 'no-results';
    return 'results';
  }, [manualViewState, approvedNotes.length, filteredNotes.length]);

  const clearFilters = () => {
    resetBrowseFilters();
    setManualViewState(null);
  };

  const handleSubmitReport = () => {
    if (!reportTarget) return;
    const finalReason =
      reportReason === 'Other (specify below)'
        ? customReason.trim() || 'Inaccurate or problematic note content'
        : reportReason;
    reportNote(reportTarget.id, finalReason);
    setReportTarget(null);
    setCustomReason('');
    setReportReason('Blurry or unreadable pages');
  };

  return (
    <main className="flex-1 min-w-0 max-w-[1120px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Page Title & View State Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#F5F0E7]">
            Browse Notes
          </h1>
          <p className="font-body text-body-md text-[#E4CFC9]">
            Search and filter Class Rep-approved notes by subject, semester, unit, and tags.
          </p>
        </div>

        <div className="inline-flex items-center gap-gutter-xs p-1 rounded-lg bg-[#1E0A11]/80 border border-[#D98B78]/30 self-start overflow-x-auto max-w-full">
          {(
            [
              { key: 'results', label: `Approved (${filteredNotes.length})` },
              { key: 'loading', label: 'Loading' },
              { key: 'no-results', label: 'No Results' },
              { key: 'empty', label: 'Empty' },
            ] as const
          ).map((item) => {
            const selected = activeViewState === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setManualViewState(item.key === 'results' ? null : item.key)}
                className={`px-gutter-sm py-1 rounded font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                  selected
                    ? 'bg-[#511D2B] text-[#F5F0E7] border border-[#FFB49A]/45 shadow-sm'
                    : 'text-[#D5C0BA] hover:text-[#F5F0E7] border border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search, Searchable Subject & Dependent Filters */}
      <section
        aria-label="Search and filters"
        className="luminous-panel border-t-2 border-t-[#D98B78] rounded-lg p-gutter-md flex flex-col gap-gutter-md"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-gutter-sm items-center">
          <label className="sm:col-span-2 lg:col-span-4 relative flex items-center luminous-search-shell rounded border border-[#D9D0C3] transition-all duration-150">
            <span
              className="material-symbols-outlined absolute left-gutter-md text-[#57524C] text-[20px] pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setBrowseFilters((prev) => ({ ...prev, query: e.target.value }));
                setManualViewState(null);
              }}
              placeholder="Search title, subject, topic, or #tag…"
              className="w-full pl-10 pr-gutter-md py-gutter-sm rounded bg-transparent text-body-md text-[#252322] placeholder:text-[#6B655D] focus:outline-none"
            />
          </label>

          <SearchableSelect
            className="lg:col-span-2"
            ariaLabel="Filter by subject"
            value={subjectFilter}
            includeAllOption={{ value: 'all', label: 'All Subjects' }}
            options={state.curriculum.subjects.map((s) => ({
              value: s.name,
              label: s.name,
              meta: s.code,
            }))}
            onChange={(val) => {
              setBrowseFilters((prev) => ({ ...prev, subject: val, unit: 'all' }));
              setManualViewState(null);
            }}
          />

          <select
            aria-label="Filter by semester"
            value={semesterFilter}
            onChange={(e) => {
              setBrowseFilters((prev) => ({ ...prev, semester: e.target.value, unit: 'all' }));
              setManualViewState(null);
            }}
            className="lg:col-span-2 px-gutter-sm py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
          >
            <option value="all">All Semesters</option>
            {state.curriculum.semesters.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by unit"
            value={unitFilter}
            onChange={(e) => {
              setBrowseFilters((prev) => ({ ...prev, unit: e.target.value }));
              setManualViewState(null);
            }}
            className="lg:col-span-2 px-gutter-sm py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
          >
            <option value="all">All Units</option>
            {availableUnits.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort notes"
            value={sortBy}
            onChange={(e) =>
              setBrowseFilters((prev) => ({
                ...prev,
                sortBy: e.target.value as 'recent' | 'saved' | 'relevance',
              }))
            }
            className="sm:col-span-2 lg:col-span-2 px-gutter-sm py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
          >
            <option value="recent">Sort: Recently Added</option>
            <option value="relevance">Sort: Relevance</option>
            <option value="saved">Sort: Most Saved</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant mr-gutter-xs">
              Format:
            </span>
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'PDF', label: 'PDF' },
                { key: 'Slides', label: 'Lecture Slides' },
              ] as const
            ).map((chip) => {
              const active = fileTypeFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => {
                    setBrowseFilters((prev) => ({ ...prev, fileType: chip.key }));
                    setManualViewState(null);
                  }}
                  className={`px-gutter-sm py-1 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 transition-all duration-state-change ${
                    active
                      ? 'bg-[#511D2B] text-[#F5F0E7] border border-[#D98B78]/60'
                      : 'bg-[#F5F0E7] text-[#252322] border border-[#D9D0C3] hover:border-[#D98B78]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-gutter-md">
            {(searchQuery ||
              subjectFilter !== 'all' ||
              semesterFilter !== 'all' ||
              unitFilter !== 'all' ||
              fileTypeFilter !== 'all') && (
              <button
                type="button"
                onClick={clearFilters}
                className="font-label text-label-sm text-light-primary hover:underline"
              >
                Clear filters
              </button>
            )}
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              Showing {filteredNotes.length} approved note{filteredNotes.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>
      </section>

      {/* Results Grid */}
      {activeViewState === 'results' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
          {filteredNotes.map((note) => {
            const isSaved = state.savedNoteIds.includes(note.id);
            return (
              <article
                key={note.id}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('button, a')) return;
                  openNoteDetails(note.id);
                }}
                className="cursor-pointer luminous-card luminous-card-hover h-full rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex items-start gap-gutter-sm">
                    <div
                      aria-hidden="true"
                      className="w-11 h-14 rounded border border-[#D9D0C3] bg-[#F5F0E7] flex flex-col items-center justify-center shrink-0"
                    >
                      <span className="material-symbols-outlined text-[18px] text-[#511D2B]">
                        description
                      </span>
                      <span className="font-mono text-[9px] text-[#57524C] uppercase">
                        {note.fileType}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <span className="font-mono text-mono-sm text-[#511D2B] truncate">
                          {note.subject} · {note.semester} · {note.unit}
                        </span>
                        <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-success-container shrink-0">
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            verified
                          </span>
                          <span>Approved</span>
                        </span>
                      </div>
                      <h2 className="font-title text-title-lg text-[#252322]">{note.title}</h2>
                    </div>
                  </div>

                  <p className="font-body text-body-md text-[#57524C] line-clamp-2">
                    {note.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-mono-sm text-[#57524C] tabular-nums pt-gutter-xs">
                    <span>
                      {note.fileType} · {note.pages} {note.fileType === 'Slides' ? 'slides' : 'pages'} ·{' '}
                      {note.size} · {note.savesCount} saves
                    </span>
                    {note.tags.length > 0 && (
                      <span className="text-[#511D2B]/80">
                        {note.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}
                      </span>
                    )}
                  </div>
                </div>

                <footer className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-[#D9D0C3]">
                  <span className="font-body text-body-sm text-[#57524C]">
                    By <strong className="text-[#252322]">{note.contributor}</strong>
                  </span>
                  <div className="flex items-center gap-gutter-xs">
                    <button
                      type="button"
                      aria-label={`Report ${note.title}`}
                      title="Report note"
                      onClick={() => setReportTarget(note)}
                      className="btn-interactive w-9 h-9 rounded border border-[#D9D0C3] text-[#57524C] hover:text-light-error hover:border-light-error/50 inline-flex items-center justify-center"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        flag
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewNote(note)}
                      className="btn-interactive inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-[#D9D0C3] text-[#252322] hover:border-[#D98B78] font-label text-label-md whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        visibility
                      </span>
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSaveNote(note.id)}
                      className={`btn-interactive inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border font-label text-label-md whitespace-nowrap ${
                        isSaved
                          ? 'bg-[#F5EAD4]/60 border-[#D98B78] text-[#511D2B]'
                          : 'border-[#D9D0C3] text-[#252322] hover:border-[#D98B78]'
                      }`}
                    >
                      <BookmarkIcon saved={isSaved} size={16} />
                      <span>{isSaved ? 'Saved' : 'Save'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void downloadNoteAsPdf(note, incrementDownloadCount)}
                      className="btn-interactive inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-[#511D2B] text-[#F5F0E7] hover:bg-[#6E3543] font-label text-label-md whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        download
                      </span>
                      <span>Download</span>
                    </button>
                  </div>
                </footer>
              </article>
            );
          })}
        </section>
      )}

      {/* Loading Skeleton State */}
      {activeViewState === 'loading' && (
        <section
          className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg"
          aria-label="Loading notes"
        >
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="luminous-panel rounded-lg p-gutter-lg flex flex-col gap-gutter-md animate-pulse"
            >
              <div className="h-4 w-1/2 rounded bg-light-surface-container" />
              <div className="h-6 w-3/4 rounded bg-light-surface-container" />
              <div className="h-12 rounded bg-light-surface-container" />
              <div className="h-9 w-full rounded bg-light-surface-container" />
            </div>
          ))}
        </section>
      )}

      {/* No Results State */}
      {activeViewState === 'no-results' && (
        <section className="luminous-panel rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
          <span
            className="material-symbols-outlined text-light-on-surface-variant text-[40px]"
            aria-hidden="true"
          >
            search_off
          </span>
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            No notes match your filters
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Try clearing a semester or unit filter, or contribute notes if this unit still needs coverage.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
            <button
              type="button"
              onClick={clearFilters}
              className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
            >
              Clear all filters
            </button>
            <button
              type="button"
              onClick={() =>
                navigate('upload', {
                  uploadPrefill: {
                    subject: subjectFilter !== 'all' ? subjectFilter : undefined,
                    semester: semesterFilter !== 'all' ? semesterFilter : undefined,
                    unit: unitFilter !== 'all' ? unitFilter : undefined,
                  },
                })
              }
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:border-light-primary"
            >
              Contribute Notes
            </button>
          </div>
        </section>
      )}

      {/* Empty State */}
      {activeViewState === 'empty' && (
        <section className="luminous-panel rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
          <span
            className="material-symbols-outlined text-light-primary text-[40px]"
            aria-hidden="true"
          >
            menu_book
          </span>
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            No approved notes available yet
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Be the first student in your batch to upload notes for Class Representative review.
          </p>
          <button
            type="button"
            onClick={() => navigate('upload')}
            className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
          >
            Upload Notes
          </button>
        </section>
      )}

      {/* Quick PDF Preview Modal */}
      <AnimatePresence>
        {previewNote && (
          <motion.div
            key="preview-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="fixed inset-0 z-50 bg-[#180A10]/55 backdrop-blur-[1px] flex items-center justify-center p-gutter-md"
            role="dialog"
            aria-modal="true"
            aria-labelledby="preview-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewNote(null);
            }}
          >
            <motion.div
              key="preview-card"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="bg-[#FCF9F2] border border-[#D9D0C3] border-t-2 border-t-[#D98B78] rounded-lg max-w-2xl w-full p-gutter-lg flex flex-col gap-gutter-md shadow-xl max-h-[90dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-gutter-sm border-b border-[#D9D0C3] pb-gutter-sm">
                <div className="min-w-0">
                  <span className="font-mono text-mono-sm text-[#511D2B]">
                    {previewNote.subject} · {previewNote.semester} · {previewNote.unit}
                  </span>
                  <h2
                    id="preview-modal-title"
                    className="font-title text-title-lg text-[#252322] truncate"
                  >
                    {previewNote.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewNote(null)}
                  aria-label="Close preview"
                  className="btn-interactive w-8 h-8 rounded border border-[#D9D0C3] inline-flex items-center justify-center text-[#57524C] hover:text-[#252322] hover:border-[#D98B78] shrink-0"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              {previewPdfUrl ? (
                <iframe
                  title={`PDF preview for ${previewNote.title}`}
                  src={previewPdfUrl}
                  className="w-full h-[380px] rounded border border-[#D9D0C3] bg-white"
                />
              ) : (
                <div className="bg-[#F5F0E7] border border-[#D9D0C3] rounded p-gutter-lg flex flex-col gap-gutter-sm">
                  <span className="font-mono text-mono-sm text-[#511D2B] tabular-nums">
                    Page 1 of {previewNote.pages} · Verified Academic {previewNote.fileType}
                  </span>
                  {previewNote.pagesContent[0] ? (
                    <>
                      <h3 className="font-headline text-headline-sm text-[#252322]">
                        {previewNote.pagesContent[0].heading}
                      </h3>
                      <p className="font-body text-body-md text-[#252322]">
                        {previewNote.pagesContent[0].body}
                      </p>
                      {previewNote.pagesContent[0].codeOrFormula && (
                        <pre className="bg-[#EFE9DF] border border-[#D9D0C3] rounded p-gutter-sm font-mono text-mono-sm text-[#252322] overflow-x-auto">
                          {previewNote.pagesContent[0].codeOrFormula}
                        </pre>
                      )}
                    </>
                  ) : (
                    <p className="font-body text-body-md text-[#252322]">
                      {previewNote.description}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => {
                    const target = previewNote;
                    setPreviewNote(null);
                    setReportTarget(target);
                  }}
                  className="btn-interactive inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded text-light-on-surface-variant hover:text-light-error font-label text-label-md"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    flag
                  </span>
                  <span>Report Note</span>
                </button>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => void downloadNoteAsPdf(previewNote, incrementDownloadCount)}
                    className="btn-interactive px-gutter-md py-gutter-sm rounded border border-[#D9D0C3] text-[#252322] font-label text-label-lg hover:border-[#D98B78]"
                  >
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = previewNote.id;
                      setPreviewNote(null);
                      openNoteDetails(id);
                    }}
                    className="btn-interactive px-gutter-md py-gutter-sm rounded bg-[#511D2B] text-[#F5F0E7] font-label text-label-lg hover:bg-[#6E3543]"
                  >
                    Open Note Details
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Report Note Modal */}
      <AnimatePresence>
        {reportTarget && (
          <motion.div
            key="browse-report-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="fixed inset-0 z-50 bg-[#180A10]/55 backdrop-blur-[1px] flex items-center justify-center p-gutter-md"
            role="dialog"
            aria-modal="true"
            aria-labelledby="browse-report-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setReportTarget(null);
            }}
          >
            <motion.div
              key="browse-report-card"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="bg-[#FCF9F2] border border-[#D9D0C3] border-t-2 border-t-[#D98B78] rounded-lg max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
            >
              <h2 id="browse-report-title" className="font-title text-title-lg text-[#252322]">
                Report &ldquo;{reportTarget.title}&rdquo;
              </h2>
              <p className="font-body text-body-sm text-[#57524C]">
                Flag incorrect unit tagging, duplicate notes, or unreadable pages for Class Rep review.
              </p>
              <select
                aria-label="Report reason"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-gutter-sm py-gutter-sm rounded bg-[#F5F0E7] border border-[#D9D0C3] text-body-md text-[#252322]"
              >
                <option>Blurry or unreadable pages</option>
                <option>Wrong subject or unit tagged</option>
                <option>Duplicate note already exists</option>
                <option>Incomplete or inaccurate syllabus coverage</option>
                <option>Other (specify below)</option>
              </select>
              {reportReason === 'Other (specify below)' && (
                <textarea
                  rows={2}
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder="Describe the issue…"
                  className="w-full px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-[#252322]"
                />
              )}
              <div className="flex justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="btn-interactive px-gutter-md py-gutter-xs rounded border border-[#D9D0C3] font-label text-label-md hover:border-[#D98B78]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSubmitReport}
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
