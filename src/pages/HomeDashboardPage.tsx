import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { useMemo, useState } from 'react';
import { BookmarkIcon } from '../components/BookmarkIcon';
import { HeroLuminousWave } from '../components/HeroLuminousWave';
import { useNoteNest } from '../context/NoteNestContext';
import { computeUnitCoverage } from '../utils/coverage';
import { downloadNoteAsPdf } from '../utils/pdfExport';

export function HomeDashboardPage() {
  const {
    state,
    navigate,
    openNoteDetails,
    toggleSaveNote,
    markNotificationsRead,
  } = useNoteNest();

  const [notifOpen, setNotifOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [searchSubject, setSearchSubject] = useState('all');
  const [quickFilter, setQuickFilter] = useState<string>('all');
  const [coverageExpanded, setCoverageExpanded] = useState(false);
  const prefersReduced = useReducedMotion();

  const unreadCount = state.notifications.filter((n) => !n.read).length;

  const approvedNotes = useMemo(
    () =>
      state.notes
        .filter((n) => n.status === 'approved')
        .sort((a, b) => b.timestamp - a.timestamp),
    [state.notes]
  );

  const recentlyViewedNotes = useMemo(() => {
    return state.recentViews
      .map((rv) => {
        const note = state.notes.find((n) => n.id === rv.noteId && n.status === 'approved');
        return note ? { note, viewedAtLabel: rv.viewedAtLabel } : null;
      })
      .filter((x): x is { note: NonNullable<typeof x>['note']; viewedAtLabel: string } => Boolean(x))
      .slice(0, 3);
  }, [state.recentViews, state.notes]);

  const savedShortcutNotes = useMemo(
    () =>
      state.notes
        .filter((n) => state.savedNoteIds.includes(n.id) && n.status === 'approved')
        .slice(0, 2),
    [state.notes, state.savedNoteIds]
  );

  const featuredAiNote = approvedNotes[0] || state.notes[0];

  const quickFilterOptions = useMemo(() => {
    const sems = state.curriculum.semesters.slice(0, 2).map((s) => ({
      key: `sem:${s}`,
      label: s,
    }));
    const subjs = state.curriculum.subjects.slice(0, 2).map((s) => ({
      key: `subj:${s.name}`,
      label: s.name,
    }));
    return [{ key: 'all', label: 'All Notes' }, ...sems, ...subjs];
  }, [state.curriculum]);

  const filteredRecentNotes = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return approvedNotes
      .filter((note) => {
        let matchChip = true;
        if (quickFilter.startsWith('sem:')) {
          matchChip = note.semester === quickFilter.slice(4);
        } else if (quickFilter.startsWith('subj:')) {
          matchChip = note.subject === quickFilter.slice(5);
        }
        const matchSubjSelect = searchSubject === 'all' || note.subject === searchSubject;
        const matchQuery =
          !q ||
          note.title.toLowerCase().includes(q) ||
          note.subject.toLowerCase().includes(q) ||
          note.description.toLowerCase().includes(q) ||
          note.contributor.toLowerCase().includes(q) ||
          note.tags.some((t) => t.toLowerCase().includes(q));
        return matchChip && matchSubjSelect && matchQuery;
      })
      .slice(0, 4);
  }, [approvedNotes, quickFilter, searchInput, searchSubject]);

  const allUnitCoverage = useMemo(
    () => computeUnitCoverage(state.curriculum, state.notes),
    [state.curriculum, state.notes]
  );

  const coverageSummary = useMemo(() => {
    const missing = allUnitCoverage.filter((i) => i.status === 'Missing').length;
    const low = allUnitCoverage.filter((i) => i.status === 'Low Coverage').length;
    const covered = allUnitCoverage.filter((i) => i.status === 'Well Covered').length;
    return { missing, low, covered };
  }, [allUnitCoverage]);

  const displayedCoverage = useMemo(() => {
    if (coverageExpanded) return allUnitCoverage;
    const missing = allUnitCoverage.find((i) => i.status === 'Missing');
    const low = allUnitCoverage.find((i) => i.status === 'Low Coverage');
    const covered = allUnitCoverage.find((i) => i.status === 'Well Covered');
    const compact = [missing, low, covered].filter(
      (x): x is (typeof allUnitCoverage)[number] => Boolean(x)
    );
    if (compact.length < 3) {
      for (const item of allUnitCoverage) {
        if (compact.length >= 3) break;
        if (!compact.includes(item)) compact.push(item);
      }
    }
    return compact;
  }, [allUnitCoverage, coverageExpanded]);

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate('browse', {
      browsePrefill: {
        query: searchInput.trim() || undefined,
        subject: searchSubject !== 'all' ? searchSubject : undefined,
      },
    });
  };

  const scrollToFeatures = () => {
    const el = document.getElementById('features-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const tickerItems = useMemo(() => {
    const items: Array<{
      id: string;
      icon: string;
      tag: string;
      label: string;
      onClick: () => void;
    }> = [];

    // 1. Recently added approved notes (real data)
    approvedNotes.slice(0, 3).forEach((note, index) => {
      items.push({
        id: `note-${note.id}`,
        icon: index === 0 ? 'verified' : 'description',
        tag: index === 0 ? 'New Note' : 'Verified',
        label: `${note.title} · ${note.subject} (${note.unit})`,
        onClick: () => openNoteDetails(note.id),
      });
    });

    // 2. Subjects with missing or low-coverage units (real data)
    allUnitCoverage
      .filter((u) => u.status === 'Missing' || u.status === 'Low Coverage')
      .slice(0, 2)
      .forEach((gap, idx) => {
        items.push({
          id: `gap-${idx}-${gap.subject}-${gap.unit}`,
          icon: gap.status === 'Missing' ? 'find_in_page' : 'upload_file',
          tag: gap.status === 'Missing' ? 'Missing Unit' : 'Low Coverage',
          label: `${gap.subject} · ${gap.unit} (${gap.topic})`,
          onClick: () =>
            navigate('upload', {
              uploadPrefill: {
                subject: gap.subject,
                semester: gap.semester,
                unit: gap.unit,
              },
            }),
        });
      });

    // 3. AI Study Assistant capability anchored to a real note
    if (featuredAiNote) {
      items.push({
        id: `ai-${featuredAiNote.id}`,
        icon: 'auto_stories',
        tag: 'AI Study Assistant',
        label: `Summarize, explain concepts & extract exam definitions for ${featuredAiNote.subject}`,
        onClick: () => navigate('ai-assistant', { noteId: featuredAiNote.id }),
      });
    }

    // 4. Saved library shortcut based on real saved count
    items.push({
      id: 'library-action',
      icon: 'bookmarks',
      tag: 'My Library',
      label:
        state.savedNoteIds.length > 0
          ? `${state.savedNoteIds.length} saved note${state.savedNoteIds.length === 1 ? '' : 's'} organized for quick revision`
          : 'Bookmark verified notes into My Library for quick revision',
      onClick: () => navigate('library'),
    });

    return items;
  }, [approvedNotes, allUnitCoverage, featuredAiNote, state.savedNoteIds.length, openNoteDetails, navigate]);

  return (
    <div className="flex-1 min-w-0 flex flex-col relative">
      <main className="flex-1 max-w-[1140px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-xl">
        {/* 1. Top Search Bar + Notification Bell + Upload Notes CTA */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-gutter-sm">
          <form
            onSubmit={handleHeroSearchSubmit}
            className="flex-1 luminous-dark-search rounded-xl p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5"
          >
            <div className="flex-1 relative flex items-center min-w-0">
              <span
                className="material-symbols-outlined absolute left-3 text-[#FFB49A]/85 text-[20px] pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search notes, topics or contributors"
                placeholder="Search notes, subjects, or topics…"
                className="w-full pl-10 pr-3 py-2 rounded bg-transparent text-body-md text-[#F5F0E7] placeholder:text-[#D5C0BA]/75 focus:outline-none"
              />
            </div>

            <div className="hidden sm:block w-px h-6 bg-[#D98B78]/25" aria-hidden="true" />

            <select
              aria-label="Filter search by subject"
              value={searchSubject}
              onChange={(e) => setSearchSubject(e.target.value)}
              className="sm:w-48 px-3 py-2 rounded bg-[#18080E] text-body-md text-[#F5F0E7] focus:outline-none"
            >
              <option value="all">All Subjects</option>
              {state.curriculum.subjects.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="btn-interactive px-gutter-md py-2 rounded-lg bg-[#511D2B] text-[#F5F0E7] border border-[#D98B78]/45 hover:bg-[#6E3543] font-label text-label-md whitespace-nowrap shrink-0"
            >
              Find Notes
            </button>
          </form>

          <div className="flex items-center justify-end gap-gutter-sm shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next && unreadCount > 0) {
                    markNotificationsRead();
                  }
                }}
                aria-label={`Notifications (${unreadCount} unread)`}
                aria-expanded={notifOpen}
                className="btn-interactive relative inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#D98B78]/35 bg-[#1C0910]/75 text-[#F5F0E7] hover:border-[#FFB49A]"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  notifications
                </span>
                {unreadCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-[#FFB49A] text-[#180A10] font-label text-label-sm font-semibold tabular-nums"
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 mt-gutter-sm w-80 max-w-[calc(100vw-2rem)] bg-[#FCF9F2] text-[#252322] border border-[#D9D0C3] rounded-md shadow-xl p-gutter-md z-40 origin-top-right"
                  >
                    <div className="flex items-center justify-between pb-gutter-sm border-b border-[#D9D0C3]">
                      <span className="font-title text-title-sm text-[#252322]">Notifications</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="font-label text-label-sm text-[#511D2B] hover:underline"
                      >
                        Close
                      </button>
                    </div>
                    <div className="flex flex-col gap-gutter-xs pt-gutter-sm max-h-64 overflow-y-auto">
                      {state.notifications.map((notif) => (
                        <div key={notif.id} className="p-gutter-sm rounded bg-[#EFE9DF]">
                          <p className="font-body text-body-sm text-[#252322]">{notif.message}</p>
                          <span className="font-label text-label-sm text-[#57524C]">
                            {notif.timeAgo}
                          </span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={() => navigate('upload')}
              className="btn-interactive inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-2.5 rounded-lg bg-gradient-to-r from-[#6B2135] via-[#4A1725] to-[#280D16] text-[#F5F0E7] border border-[#FFB49A]/55 shadow-[0_8px_24px_-6px_rgba(255,160,132,0.45)] hover:border-[#FFE2D4] font-label text-label-lg whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[19px] text-[#FFB49A]" aria-hidden="true">
                upload_file
              </span>
              <span>Upload Notes</span>
            </button>
          </div>
        </div>

        {/* 2. Open Luminous Hero Composition */}
        <section
          aria-labelledby="hero-heading"
          className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center py-gutter-xs"
        >
          <div className="lg:col-span-6 flex flex-col gap-gutter-md">
            <span className="inline-flex items-center gap-gutter-xs self-start px-gutter-md py-1 rounded-full bg-[#240B14]/75 border border-[#D98B78]/35 font-label text-label-sm text-[#FFB49A]">
              GLA University · Academic Companion
            </span>
            <h1
              id="hero-heading"
              className="font-headline text-display-lg-mobile md:text-[50px] md:leading-[54px] font-semibold tracking-tight text-[#F5F0E7] text-balance"
            >
              Your Academic Notes,{' '}
              <em className="italic font-medium text-[#F2B090]">Reimagined.</em>
            </h1>
            <p className="font-body text-body-lg text-[#EBD9D2] max-w-lg text-pretty">
              Organize, verify, and revise peer-reviewed PDFs by subject, semester, and unit.
            </p>
            <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                onClick={() => navigate('browse')}
                className="btn-interactive inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 rounded-lg bg-gradient-to-r from-[#8E243B] via-[#681C2E] to-[#4A1422] text-[#F5F0E7] border border-[#FFB49A]/65 shadow-[0_8px_26px_-4px_rgba(255,140,120,0.58)] hover:border-[#FFE2D4] font-label text-label-lg font-semibold whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px] text-[#FFB49A]" aria-hidden="true">
                  search
                </span>
                <span>Browse Notes</span>
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
              <button
                type="button"
                onClick={scrollToFeatures}
                className="btn-interactive inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 rounded-lg border border-[#F5F0E7]/25 bg-[#220B13]/65 text-[#F5F0E7] hover:border-[#FFB49A]/65 hover:bg-[#32121D]/75 font-label text-label-lg whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px] text-[#FFB49A]" aria-hidden="true">
                  play_arrow
                </span>
                <span>Explore Workspace</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroLuminousWave />
          </div>
        </section>

        {/* Academic Information Ticker (Compact Animated Marquee Bar) */}
        <section aria-label="Academic archive highlights" className="w-full min-w-0">
          <div className="relative overflow-hidden rounded-xl border border-[#D98B78]/30 bg-gradient-to-r from-[#230B14]/92 via-[#33111E]/88 to-[#230B14]/92 shadow-[0_10px_28px_-16px_rgba(10,4,8,0.8),inset_0_1px_0_rgba(255,180,154,0.22)] flex items-center">
            <div className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 border-r border-[#D98B78]/25 bg-[#18070D]/80 shrink-0 z-10">
              <span className="material-symbols-outlined text-[15px] text-[#FFB49A]" aria-hidden="true">
                auto_awesome
              </span>
              <span className="font-mono text-[11px] tracking-wide uppercase text-[#FFB49A] whitespace-nowrap">
                Archive Feed
              </span>
            </div>

            <div className="notenest-ticker-viewport flex-1 min-w-0 py-2">
              <div className="notenest-ticker-track items-center">
                <div className="flex items-center shrink-0">
                  {tickerItems.map((item) => (
                    <React.Fragment key={item.id}>
                      <button
                        type="button"
                        onClick={item.onClick}
                        className="group inline-flex items-center gap-2 px-4 text-left whitespace-nowrap rounded focus-visible:outline-2 focus-visible:outline-[#FFB49A] transition-colors duration-150"
                      >
                        <span
                          className="material-symbols-outlined text-[15px] text-[#FFB49A] shrink-0"
                          aria-hidden="true"
                        >
                          {item.icon}
                        </span>
                        <span className="font-mono text-[11px] uppercase tracking-wide text-[#F2B090] group-hover:text-[#FFE2D4]">
                          {item.tag}:
                        </span>
                        <span className="font-body text-body-sm text-[#F5F0E7]/90 group-hover:text-[#FFFFFF] group-hover:underline underline-offset-2">
                          {item.label}
                        </span>
                      </button>
                      <span
                        aria-hidden="true"
                        className="text-[#D98B78]/50 text-[10px] select-none px-1"
                      >
                        ◆
                      </span>
                    </React.Fragment>
                  ))}
                </div>

                <div
                  aria-hidden="true"
                  className="notenest-ticker-duplicate flex items-center shrink-0"
                >
                  {tickerItems.map((item) => (
                    <React.Fragment key={`dup-${item.id}`}>
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={item.onClick}
                        className="group inline-flex items-center gap-2 px-4 text-left whitespace-nowrap transition-colors duration-150"
                      >
                        <span className="material-symbols-outlined text-[15px] text-[#FFB49A] shrink-0">
                          {item.icon}
                        </span>
                        <span className="font-mono text-[11px] uppercase tracking-wide text-[#F2B090] group-hover:text-[#FFE2D4]">
                          {item.tag}:
                        </span>
                        <span className="font-body text-body-sm text-[#F5F0E7]/90 group-hover:text-[#FFFFFF] group-hover:underline underline-offset-2">
                          {item.label}
                        </span>
                      </button>
                      <span className="text-[#D98B78]/50 text-[10px] select-none px-1">◆</span>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Study Workspace Strip */}
        <section
          id="features-section"
          aria-labelledby="quick-actions-heading"
          className="flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <h2
              id="quick-actions-heading"
              className="font-headline text-headline-md text-[#F5F0E7]"
            >
              Study workspace
            </h2>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs overflow-x-auto">
                {quickFilterOptions.map((chip) => {
                  const active = quickFilter === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setQuickFilter(chip.key)}
                      className={`px-gutter-sm py-1 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 transition-all duration-150 ${
                        active
                          ? 'bg-gradient-to-r from-[#8E243B] to-[#511D2B] text-[#F5F0E7] border border-[#FFB49A]/65 shadow-[0_4px_14px_-4px_rgba(255,160,132,0.5)]'
                          : 'bg-[#220B13]/70 text-[#EBD9D2] border border-[#D98B78]/25 hover:border-[#FFB49A]/55'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => navigate('upload')}
                className="inline-flex items-center gap-gutter-xs text-[#FFB49A] hover:underline font-label text-label-md whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add
                </span>
                <span>Add Subject</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
            <button
              type="button"
              onClick={() => navigate('browse')}
              className="text-left luminous-dark-card luminous-card-hover h-full rounded-xl p-gutter-md flex items-center justify-between gap-gutter-sm"
            >
              <div className="flex items-center gap-gutter-sm min-w-0">
                <div className="w-10 h-10 rounded-lg bg-[#FFB49A]/15 border border-[#FFB49A]/25 text-[#FFB49A] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                    library_books
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <h3 className="font-title text-title-sm text-[#F5F0E7] truncate">Browse Notes</h3>
                  <p className="font-body text-body-sm text-[#E4CFC9] tabular-nums truncate">
                    {approvedNotes.length} verified PDFs
                  </p>
                </div>
              </div>
              <span className="w-7 h-7 rounded-full border border-[#F5F0E7]/20 text-[#F5F0E7]/85 inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('upload')}
              className="text-left luminous-dark-card luminous-card-hover h-full rounded-xl p-gutter-md flex items-center justify-between gap-gutter-sm"
            >
              <div className="flex items-center gap-gutter-sm min-w-0">
                <div className="w-10 h-10 rounded-lg bg-[#FFB49A]/15 border border-[#FFB49A]/25 text-[#F5F0E7] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                    upload_file
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <h3 className="font-title text-title-sm text-[#F5F0E7] truncate">Upload Notes</h3>
                  <p className="font-body text-body-sm text-[#E4CFC9] truncate">
                    Share your PDFs
                  </p>
                </div>
              </div>
              <span className="w-7 h-7 rounded-full border border-[#F5F0E7]/20 text-[#F5F0E7]/85 inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('library')}
              className="text-left luminous-dark-card luminous-card-hover h-full rounded-xl p-gutter-md flex items-center justify-between gap-gutter-sm"
            >
              <div className="flex items-center gap-gutter-sm min-w-0">
                <div className="w-10 h-10 rounded-lg bg-[#FFB49A]/15 border border-[#FFB49A]/25 text-[#F5F0E7] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                    bookmarks
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <h3 className="font-title text-title-sm text-[#F5F0E7] truncate">My Library</h3>
                  <p className="font-body text-body-sm text-[#E4CFC9] tabular-nums truncate">
                    {state.savedNoteIds.length} saved notes
                  </p>
                </div>
              </div>
              <span className="w-7 h-7 rounded-full border border-[#F5F0E7]/20 text-[#F5F0E7]/85 inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('ai-assistant', { noteId: featuredAiNote?.id })}
              className="relative overflow-hidden text-left luminous-card-hover h-full rounded-xl p-gutter-md flex items-center justify-between gap-gutter-sm border border-[#D98B78]/45 shadow-[0_14px_34px_-14px_rgba(128,58,166,0.55)]"
              style={{
                background:
                  'linear-gradient(135deg, rgba(66, 20, 42, 0.92) 0%, rgba(102, 42, 134, 0.72) 62%, rgba(40, 14, 46, 0.94) 100%)',
              }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at 82% 28%, rgba(255, 180, 154, 0.24) 0%, rgba(186, 108, 224, 0.20) 44%, rgba(24, 10, 16, 0) 76%)',
                }}
              />
              <div className="relative z-10 flex items-center gap-gutter-sm min-w-0">
                <div className="w-10 h-10 rounded-lg bg-[#FFB49A]/20 border border-[#FFB49A]/40 text-[#FFB49A] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                    auto_stories
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <h3 className="font-title text-title-sm text-[#F5F0E7] truncate">
                    AI Study Assistant
                  </h3>
                  <p className="font-body text-body-sm text-[#EBD9D2] truncate">
                    Summarize &amp; revise PDFs
                  </p>
                </div>
              </div>
              <span className="relative z-10 inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full border border-[#F5F0E7]/30 bg-[#180A10]/65 text-[#F5F0E7] font-label text-label-sm whitespace-nowrap shrink-0">
                <span>Open</span>
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  arrow_forward
                </span>
              </span>
            </button>
          </div>
        </section>

        {/* 4. Recently Viewed & Saved Notes Shortcuts (Compact, Spacious) */}
        {(recentlyViewedNotes.length > 0 || savedShortcutNotes.length > 0) && (
          <section
            aria-label="Recently viewed and saved shortcuts"
            className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-stretch"
          >
            {recentlyViewedNotes.length > 0 && (
              <div className="lg:col-span-7 luminous-dark-card rounded-xl p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-title text-title-sm text-[#F5F0E7]">Recently viewed</h2>
                  <button
                    type="button"
                    onClick={() => navigate('library')}
                    className="font-label text-label-sm text-[#FFB49A] hover:underline whitespace-nowrap"
                  >
                    View history
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                  {recentlyViewedNotes.map(({ note, viewedAtLabel }) => (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => openNoteDetails(note.id)}
                      className="text-left rounded-lg border border-[#D98B78]/25 bg-[#180A10]/55 hover:border-[#FFB49A]/65 px-gutter-sm py-gutter-sm flex flex-col gap-1 transition-colors"
                    >
                      <span className="font-mono text-[10px] text-[#FFB49A] truncate">
                        {note.subject} · {note.unit}
                      </span>
                      <span className="font-title text-label-md text-[#F5F0E7] line-clamp-1">
                        {note.title}
                      </span>
                      <span className="font-body text-[11px] text-[#D5C0BA] truncate">
                        {viewedAtLabel}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div
              className={`${
                recentlyViewedNotes.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'
              } luminous-dark-card rounded-xl p-gutter-md flex flex-col justify-between gap-gutter-sm`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-title text-title-sm text-[#F5F0E7]">Saved notes shortcut</h2>
                <button
                  type="button"
                  onClick={() => navigate('library')}
                  className="inline-flex items-center gap-1 font-label text-label-sm text-[#FFB49A] hover:underline whitespace-nowrap"
                >
                  <span>My Library ({state.savedNoteIds.length})</span>
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </div>
              {savedShortcutNotes.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  {savedShortcutNotes.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => openNoteDetails(note.id)}
                      className="text-left rounded-lg border border-[#D98B78]/20 bg-[#180A10]/50 hover:border-[#FFB49A]/60 px-gutter-sm py-2 flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="material-symbols-outlined text-[16px] text-[#FFB49A] shrink-0"
                          aria-hidden="true"
                        >
                          bookmark
                        </span>
                        <span className="font-label text-label-md text-[#F5F0E7] truncate">
                          {note.title}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-[#D5C0BA] shrink-0">
                        {note.unit}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="font-body text-body-sm text-[#D5C0BA]">
                  Bookmark verified notes to keep them pinned here for quick exam revision.
                </p>
              )}
            </div>
          </section>
        )}

        {/* 5. Warm Cream-Ivory Reading Panels: Recently Added Approved Notes */}
        <section aria-labelledby="recent-notes-heading" className="luminous-panel rounded-2xl p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <h2
              id="recent-notes-heading"
              className="font-headline text-headline-md text-[#252322]"
            >
              Recently added approved notes
            </h2>
            <button
              type="button"
              onClick={() => navigate('browse')}
              className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-[#511D2B] hover:underline shrink-0 whitespace-nowrap"
            >
              <span>View all ({approvedNotes.length})</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>

          {filteredRecentNotes.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-stretch">
              {filteredRecentNotes.map((note) => {
                const isSaved = state.savedNoteIds.includes(note.id);
                return (
                  <article
                    key={note.id}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('button')) return;
                      openNoteDetails(note.id);
                    }}
                    className="cursor-pointer luminous-card luminous-card-hover h-full rounded-xl p-gutter-lg flex flex-col justify-between gap-gutter-md"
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
                          <div className="flex items-center justify-between gap-gutter-sm">
                            <span className="font-mono text-mono-sm text-[#511D2B] truncate">
                              {note.subject} · {note.semester} · {note.unit}
                            </span>
                            <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-success-container shrink-0">
                              <span
                                className="material-symbols-outlined text-[14px]"
                                aria-hidden="true"
                              >
                                verified
                              </span>
                              <span>Approved</span>
                            </span>
                          </div>
                          <h3 className="font-title text-title-lg text-[#252322]">{note.title}</h3>
                        </div>
                      </div>

                      <p className="font-body text-body-md text-[#57524C] line-clamp-2">
                        {note.description}
                      </p>
                    </div>

                    <footer className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-[#D9D0C3]">
                      <span className="font-body text-body-sm text-[#57524C] truncate tabular-nums">
                        {note.contributor} · {note.pages} pages
                      </span>
                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <button
                          type="button"
                          aria-label={isSaved ? 'Remove bookmark' : 'Save note'}
                          onClick={() => toggleSaveNote(note.id)}
                          className={`btn-interactive w-9 h-9 rounded border inline-flex items-center justify-center ${
                            isSaved
                              ? 'border-[#D98B78] bg-[#F5EAD4]/50 text-[#511D2B]'
                              : 'border-[#D9D0C3] text-[#57524C] hover:text-[#511D2B] hover:border-[#D98B78]'
                          }`}
                        >
                          <BookmarkIcon saved={isSaved} size={18} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Download ${note.title}`}
                          onClick={() => void downloadNoteAsPdf(note)}
                          className="btn-interactive w-9 h-9 rounded border border-[#D9D0C3] text-[#57524C] hover:text-[#511D2B] hover:border-[#D98B78] inline-flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            download
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openNoteDetails(note.id)}
                          className="btn-interactive px-gutter-md py-1.5 rounded bg-[#511D2B] text-[#F5F0E7] font-label text-label-md hover:bg-[#6E3543] whitespace-nowrap"
                        >
                          Open
                        </button>
                      </div>
                    </footer>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="luminous-card rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
              <p className="font-body text-body-md text-[#57524C]">
                No approved notes match your current filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuickFilter('all');
                  setSearchSubject('all');
                  setSearchInput('');
                }}
                className="px-gutter-md py-gutter-xs rounded bg-[#511D2B] text-[#F5F0E7] font-label text-label-md"
              >
                Show all approved notes
              </button>
            </div>
          )}
        </section>

        {/* 6. Unit Coverage / Notes Gap Finder */}
        <section
          aria-labelledby="gap-finder-heading"
          className="luminous-panel-soft rounded-2xl p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h2
                id="gap-finder-heading"
                className="font-headline text-headline-md text-[#252322]"
              >
                Unit Coverage
              </h2>
              <p className="font-body text-body-md text-[#57524C]">
                Calculated from approved notes across syllabus units:{' '}
                <strong className="text-light-error tabular-nums">
                  {coverageSummary.missing} Missing
                </strong>{' '}
                ·{' '}
                <strong className="text-warning tabular-nums">
                  {coverageSummary.low} Low Coverage
                </strong>{' '}
                ·{' '}
                <strong className="text-success tabular-nums">
                  {coverageSummary.covered} Well Covered
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
              {allUnitCoverage.length > 3 && (
                <button
                  type="button"
                  onClick={() => setCoverageExpanded((v) => !v)}
                  aria-expanded={coverageExpanded}
                  className="btn-interactive inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-[#D9D0C3] bg-[#FCF9F2] text-[#252322] hover:border-[#D98B78] font-label text-label-md whitespace-nowrap"
                >
                  <span>
                    {coverageExpanded
                      ? 'Show priority gaps'
                      : `Preview all (${allUnitCoverage.length})`}
                  </span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {coverageExpanded ? 'expand_less' : 'expand_more'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('coverage')}
                className="btn-interactive inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-[#511D2B] text-[#F5F0E7] hover:bg-[#6E3543] font-label text-label-md whitespace-nowrap"
              >
                <span>Open Full Coverage</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            {displayedCoverage.map((item) => {
              const isCovered = item.status === 'Well Covered';
              const statusColor =
                item.status === 'Missing'
                  ? 'text-light-error'
                  : item.status === 'Low Coverage'
                  ? 'text-warning'
                  : 'text-success';
              const statusIcon =
                item.status === 'Missing'
                  ? 'error_outline'
                  : item.status === 'Low Coverage'
                  ? 'schedule'
                  : 'check_circle';

              return (
                <div
                  key={`${item.subject}-${item.semester}-${item.unit}`}
                  className="luminous-card luminous-card-hover rounded-xl p-gutter-md flex flex-col justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-gutter-xs">
                      <span className="font-mono text-mono-sm text-[#57524C]">
                        {item.semester} · {item.unit}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-label text-label-sm shrink-0 ${statusColor}`}
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          {statusIcon}
                        </span>
                        <span>{item.status}</span>
                      </span>
                    </div>
                    <h3 className="font-title text-title-md text-[#252322]">{item.subject}</h3>
                    <p className="font-body text-body-sm text-[#57524C]">{item.topic}</p>
                  </div>

                  <div className="flex items-center justify-between gap-gutter-xs pt-gutter-xs border-t border-[#D9D0C3]">
                    <span className="font-mono text-mono-sm text-[#57524C] tabular-nums">
                      {item.approvedCount} approved
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        navigate('upload', {
                          uploadPrefill: {
                            subject: item.subject,
                            semester: item.semester,
                            unit: item.unit,
                          },
                        })
                      }
                      className={`btn-interactive inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded font-label text-label-sm whitespace-nowrap transition-colors duration-150 ${
                        isCovered
                          ? 'border border-[#D9D0C3] text-[#252322] hover:border-[#D98B78]'
                          : 'bg-[#511D2B] text-[#F5F0E7] hover:bg-[#6E3543]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        upload_file
                      </span>
                      <span>Contribute Notes</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer with Mandatory 4-Page Sequence */}
      <footer className="border-t border-[#D98B78]/30 bg-[#F6EAE0]/85 mt-auto">
        <div className="max-w-[1140px] mx-auto px-gutter-md md:px-gutter-xl py-gutter-md flex flex-col sm:flex-row items-center justify-between gap-gutter-sm">
          <span className="font-body text-body-sm text-[#57524C]">
            GLA University · Department of Computer Engineering &amp; Applications
          </span>
          <div className="flex flex-wrap items-center gap-gutter-md">
            <button
              type="button"
              onClick={() => navigate('browse')}
              className="font-label text-label-sm text-[#57524C] hover:text-[#511D2B]"
            >
              1. Browse Notes
            </button>
            <button
              type="button"
              onClick={() => navigate('upload')}
              className="font-label text-label-sm text-[#57524C] hover:text-[#511D2B]"
            >
              2. Upload Notes
            </button>
            <button
              type="button"
              onClick={() => {
                if (approvedNotes[0]) openNoteDetails(approvedNotes[0].id);
                else navigate('browse');
              }}
              className="font-label text-label-sm text-[#57524C] hover:text-[#511D2B]"
            >
              3. Note Details
            </button>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="font-label text-label-sm text-[#57524C] hover:text-[#511D2B]"
            >
              4. My Library
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
