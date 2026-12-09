import React, { useMemo, useState } from 'react';
import { useNoteNest } from '../context/NoteNestContext';
import { downloadNoteAsPdf } from '../utils/pdfExport';

export function MyLibraryPage() {
  const { state, navigate, openNoteDetails, toggleSaveNote, incrementDownloadCount } = useNoteNest();
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [semesterFilter, setSemesterFilter] = useState('all');

  const savedNotes = useMemo(
    () => state.notes.filter((n) => state.savedNoteIds.includes(n.id)),
    [state.notes, state.savedNoteIds]
  );

  const recentNotes = useMemo(() => {
    return state.recentViews
      .map((rv) => {
        const note = state.notes.find((n) => n.id === rv.noteId);
        return note ? { note, viewedAtLabel: rv.viewedAtLabel } : null;
      })
      .filter((x): x is { note: NonNullable<typeof x>['note']; viewedAtLabel: string } => Boolean(x))
      .slice(0, 3);
  }, [state.recentViews, state.notes]);

  const savedSubjects = useMemo(() => {
    const set = new Set<string>();
    savedNotes.forEach((n) => set.add(n.subject));
    return Array.from(set);
  }, [savedNotes]);

  const savedSemesters = useMemo(() => {
    const set = new Set<string>();
    savedNotes.forEach((n) => set.add(n.semester));
    return Array.from(set);
  }, [savedNotes]);

  const filteredSaved = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedNotes.filter((note) => {
      const matchQ =
        !q ||
        note.title.toLowerCase().includes(q) ||
        note.subject.toLowerCase().includes(q) ||
        note.unit.toLowerCase().includes(q) ||
        note.contributor.toLowerCase().includes(q) ||
        note.tags.some((t) => t.toLowerCase().includes(q));
      const matchSubj = subjectFilter === 'all' || note.subject === subjectFilter;
      const matchSem = semesterFilter === 'all' || note.semester === semesterFilter;
      return matchQ && matchSubj && matchSem;
    });
  }, [savedNotes, searchQuery, subjectFilter, semesterFilter]);

  return (
    <main className="flex-1 min-w-0 max-w-[1120px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-section">
      {/* Page Header + Search & Filters */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#F5F0E7]">
            My Library
          </h1>
          <p className="font-body text-body-md text-[#E4CFC9]">
            Bookmarked notes saved for {state.user.name}, plus recently viewed documents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <label className="relative flex items-center luminous-dark-search rounded-xl transition-all duration-150">
            <span
              className="material-symbols-outlined absolute left-gutter-sm text-[#FFB49A]/85 text-[18px] pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved notes…"
              className="pl-9 pr-gutter-md py-gutter-xs rounded-xl bg-transparent text-body-md text-[#F5F0E7] placeholder:text-[#C8B2AD] focus:outline-none"
            />
          </label>
          <select
            aria-label="Filter saved notes by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-gutter-sm py-gutter-xs rounded-xl bg-[#1C0910]/90 border border-[#D98B78]/35 text-body-md text-[#F5F0E7] focus:outline-none focus:border-[#FFB49A]"
          >
            <option value="all" className="bg-[#1C0910] text-[#F5F0E7]">
              All Subjects
            </option>
            {savedSubjects.map((s) => (
              <option key={s} value={s} className="bg-[#1C0910] text-[#F5F0E7]">
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter saved notes by semester"
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="px-gutter-sm py-gutter-xs rounded-xl bg-[#1C0910]/90 border border-[#D98B78]/35 text-body-md text-[#F5F0E7] focus:outline-none focus:border-[#FFB49A]"
          >
            <option value="all" className="bg-[#1C0910] text-[#F5F0E7]">
              All Semesters
            </option>
            {savedSemesters.map((sem) => (
              <option key={sem} value={sem} className="bg-[#1C0910] text-[#F5F0E7]">
                {sem}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Recently Viewed Notes */}
      {recentNotes.length > 0 && (
        <section aria-labelledby="recent-viewed-heading" className="flex flex-col gap-gutter-md">
          <h2 id="recent-viewed-heading" className="font-headline text-headline-sm text-[#F5F0E7]">
            Recently viewed
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            {recentNotes.map(({ note, viewedAtLabel }) => (
              <button
                key={note.id}
                type="button"
                onClick={() => openNoteDetails(note.id)}
                className="text-left luminous-panel-soft luminous-card-hover rounded-lg p-gutter-md flex items-center justify-between gap-gutter-sm"
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-title-sm text-[#252322] truncate">
                    {note.title}
                  </span>
                  <span className="font-mono text-mono-sm text-[#57524C] truncate">
                    {note.subject} · {note.unit} · {viewedAtLabel}
                  </span>
                </div>
                <span
                  className="material-symbols-outlined text-[#511D2B] text-[20px] shrink-0"
                  aria-hidden="true"
                >
                  arrow_forward
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Saved Notes Organized by Subject */}
      {savedNotes.length > 0 ? (
        <section
          aria-labelledby="saved-heading"
          className="luminous-panel border-t-2 border-t-[#D98B78] rounded-2xl p-gutter-lg flex flex-col gap-gutter-lg"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <h2 id="saved-heading" className="font-headline text-headline-sm text-[#252322]">
              Saved notes
            </h2>
            <span className="font-mono text-mono-sm text-[#57524C] tabular-nums">
              {filteredSaved.length} saved
            </span>
          </div>

          {filteredSaved.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {filteredSaved.map((note) => (
                <article
                  key={note.id}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('button')) return;
                    openNoteDetails(note.id);
                  }}
                  className="cursor-pointer luminous-card luminous-card-hover rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md"
                >
                  <div className="flex items-start gap-gutter-sm">
                    <div
                      aria-hidden="true"
                      className="w-10 h-13 rounded border border-[#D9D0C3] bg-[#F5F0E7] flex flex-col items-center justify-center shrink-0"
                    >
                      <span className="material-symbols-outlined text-[17px] text-[#511D2B]">
                        description
                      </span>
                      <span className="font-mono text-[9px] text-[#57524C] uppercase">
                        {note.fileType}
                      </span>
                    </div>
                    <div className="flex flex-col gap-gutter-xs min-w-0">
                      <span className="font-mono text-mono-sm text-[#511D2B]">
                        {note.subject} · {note.semester} · {note.unit}
                      </span>
                      <h3 className="font-title text-title-lg text-[#252322]">{note.title}</h3>
                      <p className="font-body text-body-sm text-[#57524C] tabular-nums">
                        By {note.contributor} · {note.pages} pages · {note.size}
                      </p>
                    </div>
                  </div>
                  <footer className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-[#D9D0C3]">
                    <button
                      type="button"
                      onClick={() => toggleSaveNote(note.id)}
                      className="btn-interactive inline-flex items-center gap-gutter-xs text-[#57524C] hover:text-light-error font-label text-label-md"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        bookmark_remove
                      </span>
                      <span>Remove</span>
                    </button>
                    <div className="flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        aria-label={`Download ${note.title}`}
                        onClick={() => void downloadNoteAsPdf(note, incrementDownloadCount)}
                        className="btn-interactive w-9 h-9 rounded border border-[#D9D0C3] text-[#57524C] hover:text-[#511D2B] hover:border-[#D98B78] inline-flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          download
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openNoteDetails(note.id)}
                        className="btn-interactive px-gutter-md py-gutter-xs rounded bg-[#511D2B] text-[#F5F0E7] font-label text-label-md hover:bg-[#6E3543]"
                      >
                        Open Note
                      </button>
                    </div>
                  </footer>
                </article>
              ))}
            </div>
          ) : (
            <div className="luminous-panel rounded-lg p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
              <p className="font-body text-body-md text-light-on-surface-variant">
                No saved notes match your search filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSubjectFilter('all');
                  setSemesterFilter('all');
                }}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant font-label text-label-md hover:border-light-primary"
              >
                Clear filters
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="luminous-panel rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
          <span
            className="material-symbols-outlined text-light-primary text-[40px]"
            aria-hidden="true"
          >
            bookmarks
          </span>
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            Your library is empty
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Save verified notes from your subjects so you can revise them quickly before exams.
          </p>
          <button
            type="button"
            onClick={() => navigate('browse')}
            className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
          >
            Browse Notes
          </button>
        </section>
      )}
    </main>
  );
}
