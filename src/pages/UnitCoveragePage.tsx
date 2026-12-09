import React, { useMemo, useState } from 'react';
import { SearchableSelect } from '../components/SearchableSelect';
import { useNoteNest } from '../context/NoteNestContext';
import { computeUnitCoverage, type UnitCoverageStatus } from '../utils/coverage';

export function UnitCoveragePage() {
  const { state, navigate } = useNoteNest();

  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [semesterFilter, setSemesterFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | UnitCoverageStatus>('all');
  const [query, setQuery] = useState('');

  const allUnits = useMemo(
    () => computeUnitCoverage(state.curriculum, state.notes),
    [state.curriculum, state.notes]
  );

  const summary = useMemo(() => {
    const missing = allUnits.filter((u) => u.status === 'Missing').length;
    const low = allUnits.filter((u) => u.status === 'Low Coverage').length;
    const well = allUnits.filter((u) => u.status === 'Well Covered').length;
    const total = allUnits.length;
    const coveredPct = total > 0 ? Math.round(((low + well) / total) * 100) : 0;
    return { total, missing, low, well, coveredPct };
  }, [allUnits]);

  const subjectSummaries = useMemo(() => {
    return state.curriculum.subjects.map((subj) => {
      const units = allUnits.filter((u) => u.subjectId === subj.id);
      const missing = units.filter((u) => u.status === 'Missing').length;
      const low = units.filter((u) => u.status === 'Low Coverage').length;
      const well = units.filter((u) => u.status === 'Well Covered').length;
      const pct = units.length > 0 ? Math.round(((low + well) / units.length) * 100) : 0;
      return {
        id: subj.id,
        name: subj.name,
        code: subj.code,
        total: units.length,
        missing,
        low,
        well,
        pct,
      };
    });
  }, [state.curriculum.subjects, allUnits]);

  const filteredUnits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allUnits.filter((u) => {
      if (subjectFilter !== 'all' && u.subject !== subjectFilter) return false;
      if (semesterFilter !== 'all' && u.semester !== semesterFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (q) {
        const hay = `${u.subject} ${u.subjectCode} ${u.semester} ${u.unit} ${u.topic}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allUnits, subjectFilter, semesterFilter, statusFilter, query]);

  const hasFilters =
    subjectFilter !== 'all' || semesterFilter !== 'all' || statusFilter !== 'all' || query.trim() !== '';

  return (
    <main className="flex-1 min-w-0 max-w-[1120px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-[#FFB49A] uppercase tracking-[0.14em]">
            Syllabus Gap Finder
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#F5F0E7]">
            Unit Coverage
          </h1>
          <p className="font-body text-body-md text-[#E4CFC9] max-w-2xl">
            Live coverage calculated from approved notes across every subject, semester, and unit.
            Units with 0 approved notes are marked Missing, 1 approved note as Low Coverage, and 2+ as
            Well Covered.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
          <button
            type="button"
            onClick={() => navigate('upload')}
            className="btn-interactive inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-lg bg-[#511D2B] text-[#F5F0E7] border border-[#D98B78]/60 hover:bg-[#6E3543] font-label text-label-md whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[16px] text-[#FFB49A]" aria-hidden="true">
              upload_file
            </span>
            <span>Upload Notes</span>
          </button>
        </div>
      </div>

      {/* Real Data Summary Bar */}
      <section aria-label="Coverage totals" className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <div className="luminous-panel rounded-lg p-gutter-md flex flex-col gap-1">
          <span className="font-mono text-mono-sm text-[#57524C] uppercase">Syllabus Units</span>
          <span className="font-headline text-headline-md text-[#252322] tabular-nums">
            {summary.total}
          </span>
          <span className="font-body text-body-sm text-[#57524C] tabular-nums">
            {summary.coveredPct}% have approved notes
          </span>
        </div>
        <div className="luminous-panel rounded-lg p-gutter-md flex flex-col gap-1 border-t-2 border-t-light-error">
          <span className="font-mono text-mono-sm text-light-error uppercase">Missing (0 notes)</span>
          <span className="font-headline text-headline-md text-light-error tabular-nums">
            {summary.missing}
          </span>
          <span className="font-body text-body-sm text-[#57524C]">Need first peer-reviewed upload</span>
        </div>
        <div className="luminous-panel rounded-lg p-gutter-md flex flex-col gap-1 border-t-2 border-t-brass">
          <span className="font-mono text-mono-sm text-on-warning-container uppercase">
            Low Coverage (1 note)
          </span>
          <span className="font-headline text-headline-md text-on-warning-container tabular-nums">
            {summary.low}
          </span>
          <span className="font-body text-body-sm text-[#57524C]">Benefit from a 2nd perspective</span>
        </div>
        <div className="luminous-panel rounded-lg p-gutter-md flex flex-col gap-1 border-t-2 border-t-on-success-container">
          <span className="font-mono text-mono-sm text-on-success-container uppercase">
            Well Covered (2+)
          </span>
          <span className="font-headline text-headline-md text-on-success-container tabular-nums">
            {summary.well}
          </span>
          <span className="font-body text-body-sm text-[#57524C]">Multiple verified references</span>
        </div>
      </section>

      {/* Subject Progress Strip */}
      <section aria-label="Coverage by subject" className="luminous-panel rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <h2 className="font-title text-title-md text-[#252322]">Subject Coverage Snapshot</h2>
          <span className="font-body text-body-sm text-[#57524C]">
            Click a subject to filter its units below
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
          {subjectSummaries.map((subj) => {
            const isSelected = subjectFilter === subj.name;
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => setSubjectFilter(isSelected ? 'all' : subj.name)}
                className={`text-left rounded-lg p-gutter-sm border transition-all duration-150 flex flex-col gap-2 ${
                  isSelected
                    ? 'bg-[#511D2B]/10 border-[#511D2B] shadow-sm'
                    : 'bg-[#FCF9F2]/90 border-[#D9D0C3] hover:border-[#D98B78]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-title text-title-sm text-[#252322] leading-snug">
                    {subj.name}
                  </span>
                  <span className="font-mono text-mono-sm text-[#511D2B] shrink-0">{subj.code}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E6DDD1] overflow-hidden">
                  <div
                    className="h-full bg-[#511D2B] transition-all duration-300"
                    style={{ width: `${subj.pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-[#57524C] tabular-nums">
                  <span>{subj.well} well · {subj.low} low</span>
                  <span className={subj.missing > 0 ? 'text-light-error font-medium' : ''}>
                    {subj.missing} missing
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filter Bar */}
      <section aria-label="Filter syllabus units" className="luminous-panel-soft rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
          <label className="relative flex items-center">
            <span
              className="material-symbols-outlined absolute left-gutter-sm text-light-on-surface-variant text-[18px] pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search unit or topic…"
              className="w-full pl-9 pr-gutter-md py-gutter-sm rounded luminous-input text-body-sm text-light-on-surface"
            />
          </label>

          <SearchableSelect
            ariaLabel="Filter coverage by subject"
            value={subjectFilter}
            options={[
              { value: 'all', label: 'All Subjects' },
              ...state.curriculum.subjects.map((s) => ({
                value: s.name,
                label: s.name,
                meta: s.code,
              })),
            ]}
            onChange={setSubjectFilter}
          />

          <select
            aria-label="Filter coverage by semester"
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="w-full px-gutter-sm py-gutter-sm rounded luminous-input text-body-sm text-light-on-surface"
          >
            <option value="all">All Semesters</option>
            {state.curriculum.semesters.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by coverage status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | UnitCoverageStatus)}
            className="w-full px-gutter-sm py-gutter-sm rounded luminous-input text-body-sm text-light-on-surface"
          >
            <option value="all">All Statuses</option>
            <option value="Missing">Missing (0 approved)</option>
            <option value="Low Coverage">Low Coverage (1 approved)</option>
            <option value="Well Covered">Well Covered (2+ approved)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <span className="font-body text-body-sm text-[#57524C] tabular-nums">
            Showing {filteredUnits.length} of {allUnits.length} syllabus units
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSubjectFilter('all');
                setSemesterFilter('all');
                setStatusFilter('all');
                setQuery('');
              }}
              className="font-label text-label-sm text-[#511D2B] hover:underline"
            >
              Clear Filters
            </button>
          )}
        </div>
      </section>

      {/* Unit Coverage Cards */}
      {filteredUnits.length === 0 ? (
        <div className="luminous-panel rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-[36px] text-[#511D2B]" aria-hidden="true">
            fact_check
          </span>
          <h2 className="font-title text-title-md text-[#252322]">No units match these filters</h2>
          <p className="font-body text-body-sm text-[#57524C]">
            Clear your filters or ask a Class Representative to add new syllabus units.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {filteredUnits.map((item) => {
            const badgeCls =
              item.status === 'Missing'
                ? 'bg-light-error-container text-light-on-error-container'
                : item.status === 'Low Coverage'
                ? 'bg-warning-container text-on-warning-container'
                : 'bg-success-container text-on-success-container';

            return (
              <article
                key={`${item.subjectId}-${item.semester}-${item.unit}`}
                className="luminous-card luminous-card-hover rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <span className="font-mono text-mono-sm text-[#511D2B]">
                      {item.subject} · {item.semester} · {item.unit}
                    </span>
                    <span
                      className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm shrink-0 ${badgeCls}`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <h3 className="font-title text-title-md text-[#252322]">{item.topic}</h3>
                  <div className="flex flex-wrap items-center gap-gutter-sm font-body text-body-sm text-[#57524C] tabular-nums">
                    <span>
                      <strong>{item.approvedCount}</strong> approved{' '}
                      {item.approvedCount === 1 ? 'note' : 'notes'}
                    </span>
                    {item.pendingCount > 0 && (
                      <span className="text-on-warning-container">
                        · {item.pendingCount} pending review
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                  {item.approvedCount > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        navigate('browse', {
                          browsePrefill: {
                            subject: item.subject,
                            semester: item.semester,
                            unit: item.unit,
                          },
                        })
                      }
                      className="btn-interactive inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-[#D9D0C3] text-[#252322] hover:border-[#D98B78] font-label text-label-sm"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        menu_book
                      </span>
                      <span>Browse Notes</span>
                    </button>
                  ) : (
                    <span className="font-body text-body-sm text-[#57524C]">
                      No approved PDFs yet
                    </span>
                  )}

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
                    className="btn-interactive inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-[#511D2B] text-[#F5F0E7] hover:bg-[#6E3543] font-label text-label-sm"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      add_circle
                    </span>
                    <span>Contribute Notes</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
