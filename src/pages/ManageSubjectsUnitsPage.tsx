import React, { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SearchableSelect } from '../components/SearchableSelect';
import { useNoteNest } from '../context/NoteNestContext';

type PendingDelete =
  | { kind: 'semester'; name: string }
  | { kind: 'subject'; id: string; name: string }
  | { kind: 'unit'; subjectId: string; semester: string; index: number; label: string }
  | null;

export function ManageSubjectsUnitsPage() {
  const {
    state,
    navigate,
    addSemester,
    renameSemester,
    deleteSemester,
    addSubject,
    updateSubject,
    deleteSubject,
    addUnit,
    updateUnit,
    deleteUnit,
  } = useNoteNest();

  // Semester state
  const [newSemesterInput, setNewSemesterInput] = useState('');
  const [semErr, setSemErr] = useState('');
  const [editingSem, setEditingSem] = useState<string | null>(null);
  const [editingSemDraft, setEditingSemDraft] = useState('');

  // Subject state
  const [subjectSearch, setSubjectSearch] = useState('');
  const [showAddSubj, setShowAddSubj] = useState(false);
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjCode, setNewSubjCode] = useState('');
  const [newSubjSems, setNewSubjSems] = useState<string[]>(state.curriculum.semesters);
  const [newSubjErr, setNewSubjErr] = useState(false);

  const [editingSubjId, setEditingSubjId] = useState<string | null>(null);
  const [editSubjName, setEditSubjName] = useState('');
  const [editSubjCode, setEditSubjCode] = useState('');
  const [editSubjSems, setEditSubjSems] = useState<string[]>([]);

  // Unit state
  const [unitSubjId, setUnitSubjId] = useState(state.curriculum.subjects[0]?.id || '');
  const [unitSem, setUnitSem] = useState(state.curriculum.semesters[0] || '');
  const [newUnitNum, setNewUnitNum] = useState('');
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitErr, setNewUnitErr] = useState(false);

  const [editingUnitIdx, setEditingUnitIdx] = useState<number | null>(null);
  const [editUnitNum, setEditUnitNum] = useState('');
  const [editUnitName, setEditUnitName] = useState('');

  // Destructive action confirmation
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);

  // Keep selected subject & semester valid
  const activeUnitSubj =
    state.curriculum.subjects.find((s) => s.id === unitSubjId) || state.curriculum.subjects[0];
  const unitAvailableSems = activeUnitSubj
    ? activeUnitSubj.semesters.length > 0
      ? activeUnitSubj.semesters
      : state.curriculum.semesters
    : state.curriculum.semesters;
  const activeUnitSem = unitAvailableSems.includes(unitSem)
    ? unitSem
    : unitAvailableSems[0] || '';
  const activeUnits =
    activeUnitSubj && activeUnitSem ? activeUnitSubj.units[activeUnitSem] || [] : [];

  const filteredSubjects = state.curriculum.subjects.filter((s) => {
    const q = subjectSearch.trim().toLowerCase();
    return !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q);
  });

  const handleAddSemester = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newSemesterInput.trim();
    if (!val) {
      setSemErr('Please enter a semester name.');
      return;
    }
    if (state.curriculum.semesters.includes(val)) {
      setSemErr(`"${val}" already exists.`);
      return;
    }
    setSemErr('');
    addSemester(val);
    setNewSubjSems((prev) => (prev.includes(val) ? prev : [...prev, val]));
    setNewSemesterInput('');
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjName.trim() || newSubjSems.length === 0) {
      setNewSubjErr(true);
      return;
    }
    setNewSubjErr(false);
    const created = addSubject(newSubjName.trim(), newSubjCode.trim() || 'GEN101', newSubjSems);
    setNewSubjName('');
    setNewSubjCode('');
    setShowAddSubj(false);
    setUnitSubjId(created.id);
  };

  const handleAddUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitNum.trim() || !newUnitName.trim() || !activeUnitSubj || !activeUnitSem) {
      setNewUnitErr(true);
      return;
    }
    setNewUnitErr(false);
    addUnit(activeUnitSubj.id, activeUnitSem, {
      num: newUnitNum.trim(),
      name: newUnitName.trim(),
    });
    setNewUnitNum('');
    setNewUnitName('');
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === 'semester') {
      deleteSemester(pendingDelete.name);
    } else if (pendingDelete.kind === 'subject') {
      deleteSubject(pendingDelete.id);
      if (editingSubjId === pendingDelete.id) setEditingSubjId(null);
    } else if (pendingDelete.kind === 'unit') {
      deleteUnit(pendingDelete.subjectId, pendingDelete.semester, pendingDelete.index);
      if (editingUnitIdx === pendingDelete.index) setEditingUnitIdx(null);
    }
    setPendingDelete(null);
  };

  React.useEffect(() => {
    if (state.user.role !== 'moderator') {
      navigate('home');
    }
  }, [state.user.role, navigate]);

  if (state.user.role !== 'moderator') {
    return null;
  }

  return (
    <main className="flex-1 min-w-0 max-w-[1120px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#F5F0E7]">
          Manage Subjects &amp; Units
        </h1>
        <p className="font-body text-body-md text-[#E4CFC9]">
          Add, edit, or remove semesters, subjects, and syllabus units. Changes sync immediately to
          Browse Notes, Upload Notes, and Unit Coverage.
        </p>
      </div>

      {/* 1. Semester Management */}
      <section
        aria-labelledby="semesters-heading"
        className="luminous-panel border-t-2 border-t-[#D98B78] rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-gutter-xs">
            <h2
              id="semesters-heading"
              className="font-headline text-headline-sm text-light-on-surface"
            >
              Semester Management
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Define active academic semesters and associate subjects with them.
            </p>
          </div>
          <form onSubmit={handleAddSemester} className="flex items-center gap-gutter-xs">
            <input
              type="text"
              value={newSemesterInput}
              onChange={(e) => {
                setNewSemesterInput(e.target.value);
                if (semErr) setSemErr('');
              }}
              placeholder="e.g., Semester 4"
              className="px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-light-on-surface"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md shrink-0 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                add
              </span>
              <span>Add Semester</span>
            </button>
          </form>
        </div>

        {semErr && (
          <span role="alert" className="font-body text-body-sm text-light-error">
            {semErr}
          </span>
        )}

        <div className="flex flex-wrap gap-gutter-sm">
          {state.curriculum.semesters.map((sem) => (
            <div
              key={sem}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-[#EFE9DF]/75 border border-[#D98B78]/30"
            >
              {editingSem === sem ? (
                <div className="flex items-center gap-gutter-xs">
                  <input
                    type="text"
                    value={editingSemDraft}
                    onChange={(e) => setEditingSemDraft(e.target.value)}
                    className="w-28 px-gutter-xs py-0.5 rounded bg-light-surface border border-light-outline-variant text-body-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (editingSemDraft.trim()) {
                        renameSemester(sem, editingSemDraft.trim());
                      }
                      setEditingSem(null);
                    }}
                    className="px-gutter-xs py-0.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSem(null)}
                    className="px-gutter-xs py-0.5 rounded border border-light-outline-variant font-label text-label-sm"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <span className="font-label text-label-md text-light-on-surface">{sem}</span>
                  <button
                    type="button"
                    aria-label={`Edit ${sem}`}
                    onClick={() => {
                      setEditingSem(sem);
                      setEditingSemDraft(sem);
                    }}
                    className="text-light-on-surface-variant hover:text-light-primary"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      edit
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${sem}`}
                    disabled={state.curriculum.semesters.length <= 1}
                    onClick={() => setPendingDelete({ kind: 'semester', name: sem })}
                    className="text-light-on-surface-variant hover:text-light-error disabled:opacity-30"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2. Subject & Unit Management Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Subject Management (6 cols) */}
        <section
          aria-labelledby="subjects-mgmt-heading"
          className="lg:col-span-6 luminous-panel rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <h2
              id="subjects-mgmt-heading"
              className="font-headline text-headline-sm text-light-on-surface"
            >
              Subject Management
            </h2>
            <button
              type="button"
              onClick={() => {
                setNewSubjSems(state.curriculum.semesters);
                setShowAddSubj((v) => !v);
              }}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                add
              </span>
              <span>Add Subject</span>
            </button>
          </div>

          <label className="relative flex items-center">
            <span
              className="material-symbols-outlined absolute left-gutter-sm text-light-on-surface-variant text-[18px] pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={subjectSearch}
              onChange={(e) => setSubjectSearch(e.target.value)}
              placeholder="Search subjects by name or code…"
              className="w-full pl-9 pr-gutter-md py-gutter-xs rounded luminous-input text-body-md text-light-on-surface"
            />
          </label>

          {showAddSubj && (
            <form
              onSubmit={handleAddSubject}
              className="bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex flex-col gap-gutter-sm"
            >
              <span className="font-title text-title-sm text-light-on-surface">
                New Subject Details
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                <input
                  type="text"
                  value={newSubjName}
                  onChange={(e) => setNewSubjName(e.target.value)}
                  placeholder="Subject name (e.g., Operating Systems)"
                  className="sm:col-span-2 px-gutter-sm py-gutter-xs rounded bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface"
                />
                <input
                  type="text"
                  value={newSubjCode}
                  onChange={(e) => setNewSubjCode(e.target.value)}
                  placeholder="Code (e.g., CS204)"
                  className="px-gutter-sm py-gutter-xs rounded bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface"
                />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Associate with Semesters:
                </span>
                <div className="flex flex-wrap gap-gutter-sm">
                  {state.curriculum.semesters.map((sem) => {
                    const checked = newSubjSems.includes(sem);
                    return (
                      <label
                        key={sem}
                        className="inline-flex items-center gap-gutter-xs font-body text-body-sm text-light-on-surface"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewSubjSems((prev) =>
                              checked ? prev.filter((s) => s !== sem) : [...prev, sem]
                            )
                          }
                          className="rounded border-light-outline-variant text-light-primary"
                        />
                        <span>{sem}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              {newSubjErr && (
                <span role="alert" className="font-body text-body-sm text-light-error">
                  Please enter a subject name and select at least one semester.
                </span>
              )}
              <div className="flex justify-end gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setShowAddSubj(false)}
                  className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md"
                >
                  Save Subject
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col gap-gutter-sm">
            {filteredSubjects.length === 0 ? (
              <div className="p-gutter-md rounded border border-dashed border-light-outline-variant text-center font-body text-body-sm text-light-on-surface-variant">
                No matching subjects. Click <strong>Add Subject</strong> above to create one.
              </div>
            ) : (
              filteredSubjects.map((subj) => {
                const isEditing = editingSubjId === subj.id;
                return (
                  <div
                    key={subj.id}
                    className="bg-[#F5F0E7]/85 border border-[#D9D0C3] hover:border-[#D98B78] transition-colors duration-150 rounded p-gutter-md flex flex-col gap-gutter-sm"
                  >
                    <div className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex flex-col min-w-0">
                        <span className="font-title text-title-sm text-light-on-surface">
                          {subj.name}
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant">
                          {subj.code} · {subj.semesters.join(', ') || 'No semester'}
                        </span>
                      </div>
                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingSubjId(null);
                            } else {
                              setEditingSubjId(subj.id);
                              setEditSubjName(subj.name);
                              setEditSubjCode(subj.code);
                              setEditSubjSems(subj.semesters);
                            }
                          }}
                          className="px-gutter-sm py-0.5 rounded border border-light-outline-variant text-light-on-surface hover:border-light-primary font-label text-label-sm"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({ kind: 'subject', id: subj.id, name: subj.name })
                          }
                          className="px-gutter-sm py-0.5 rounded border border-light-outline-variant text-light-error hover:bg-light-error-container font-label text-label-sm"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="flex flex-col gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
                        <div className="grid grid-cols-3 gap-gutter-xs">
                          <input
                            type="text"
                            value={editSubjName}
                            onChange={(e) => setEditSubjName(e.target.value)}
                            className="col-span-2 px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-body-sm"
                          />
                          <input
                            type="text"
                            value={editSubjCode}
                            onChange={(e) => setEditSubjCode(e.target.value)}
                            className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-body-sm"
                          />
                        </div>
                        <div className="flex flex-wrap gap-gutter-sm">
                          {state.curriculum.semesters.map((sem) => {
                            const checked = editSubjSems.includes(sem);
                            return (
                              <label
                                key={sem}
                                className="inline-flex items-center gap-gutter-xs font-body text-body-sm text-light-on-surface"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setEditSubjSems((prev) =>
                                      checked ? prev.filter((s) => s !== sem) : [...prev, sem]
                                    )
                                  }
                                  className="rounded border-light-outline-variant text-light-primary"
                                />
                                <span>{sem}</span>
                              </label>
                            );
                          })}
                        </div>
                        <div className="flex justify-end gap-gutter-xs">
                          <button
                            type="button"
                            onClick={() => setEditingSubjId(null)}
                            className="px-gutter-sm py-0.5 rounded border border-light-outline-variant font-label text-label-sm"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editSubjName.trim()) {
                                updateSubject(
                                  subj.id,
                                  editSubjName.trim(),
                                  editSubjCode.trim(),
                                  editSubjSems
                                );
                                setEditingSubjId(null);
                              }
                            }}
                            className="px-gutter-sm py-0.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Unit Management (6 cols) */}
        <section
          aria-labelledby="units-mgmt-heading"
          className="lg:col-span-6 luminous-panel-soft rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex flex-col gap-gutter-xs">
            <h2
              id="units-mgmt-heading"
              className="font-headline text-headline-sm text-light-on-surface"
            >
              Unit Management
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Select a subject and semester to add, edit, or remove syllabus units.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface">Subject</span>
              <SearchableSelect
                ariaLabel="Select subject for unit management"
                value={activeUnitSubj?.id || ''}
                options={state.curriculum.subjects.map((s) => ({
                  value: s.id,
                  label: s.name,
                  meta: s.code,
                }))}
                onChange={(id) => {
                  setUnitSubjId(id);
                  setEditingUnitIdx(null);
                }}
              />
            </div>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface">Semester</span>
              <select
                value={activeUnitSem}
                onChange={(e) => {
                  setUnitSem(e.target.value);
                  setEditingUnitIdx(null);
                }}
                className="w-full px-gutter-sm py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
              >
                {unitAvailableSems.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            {activeUnits.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-dashed border-light-outline-variant rounded p-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
                No units added for {activeUnitSubj?.name} · {activeUnitSem} yet.
              </div>
            ) : (
              activeUnits.map((u, idx) => {
                const isEditing = editingUnitIdx === idx;
                return (
                  <div
                    key={`${u.num}-${idx}`}
                    className="luminous-card rounded p-gutter-sm flex flex-col gap-gutter-xs"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <span className="font-mono text-mono-sm text-light-primary shrink-0">
                          {u.num}
                        </span>
                        <span className="font-body text-body-md text-light-on-surface truncate">
                          {u.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingUnitIdx(null);
                            } else {
                              setEditingUnitIdx(idx);
                              setEditUnitNum(u.num);
                              setEditUnitName(u.name);
                            }
                          }}
                          className="px-gutter-xs py-0.5 rounded border border-light-outline-variant font-label text-label-sm hover:border-light-primary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (activeUnitSubj) {
                              setPendingDelete({
                                kind: 'unit',
                                subjectId: activeUnitSubj.id,
                                semester: activeUnitSem,
                                index: idx,
                                label: `${u.num} (${u.name})`,
                              });
                            }
                          }}
                          className="px-gutter-xs py-0.5 rounded border border-light-outline-variant text-light-error font-label text-label-sm"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
                        <input
                          type="text"
                          value={editUnitNum}
                          onChange={(e) => setEditUnitNum(e.target.value)}
                          className="w-24 px-gutter-xs py-1 rounded bg-light-surface border border-light-outline-variant text-body-sm"
                        />
                        <input
                          type="text"
                          value={editUnitName}
                          onChange={(e) => setEditUnitName(e.target.value)}
                          className="flex-1 min-w-[140px] px-gutter-xs py-1 rounded bg-light-surface border border-light-outline-variant text-body-sm"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (activeUnitSubj && editUnitNum.trim() && editUnitName.trim()) {
                              updateUnit(activeUnitSubj.id, activeUnitSem, idx, {
                                num: editUnitNum.trim(),
                                name: editUnitName.trim(),
                              });
                              setEditingUnitIdx(null);
                            }
                          }}
                          className="px-gutter-sm py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingUnitIdx(null)}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Add New Unit Form */}
          <form
            onSubmit={handleAddUnit}
            className="luminous-card rounded p-gutter-md flex flex-col gap-gutter-sm"
          >
            <span className="font-title text-title-sm text-light-on-surface">Add New Unit</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
              <input
                type="text"
                value={newUnitNum}
                onChange={(e) => {
                  setNewUnitNum(e.target.value);
                  if (newUnitErr) setNewUnitErr(false);
                }}
                placeholder="Unit 6"
                className="px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-light-on-surface"
              />
              <input
                type="text"
                value={newUnitName}
                onChange={(e) => {
                  setNewUnitName(e.target.value);
                  if (newUnitErr) setNewUnitErr(false);
                }}
                placeholder="Unit topic (e.g., File I/O & Streams)"
                className="sm:col-span-2 px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-light-on-surface"
              />
            </div>
            {newUnitErr && (
              <span role="alert" className="font-body text-body-sm text-light-error">
                Please enter both a unit number and topic name.
              </span>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add
                </span>
                <span>Add Unit</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Confirmation Dialog for Destructive Actions */}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.kind === 'semester'
            ? `Delete "${pendingDelete.name}"?`
            : pendingDelete?.kind === 'subject'
            ? `Delete "${pendingDelete.name}"?`
            : `Delete ${pendingDelete?.label || 'unit'}?`
        }
        message={
          pendingDelete?.kind === 'semester'
            ? 'Removing this semester will unlink its units from subjects. Existing uploaded notes will remain accessible.'
            : pendingDelete?.kind === 'subject'
            ? 'Removing this subject will remove it from Browse filters and Upload dropdowns.'
            : 'This unit will be removed from the subject syllabus and Upload dropdown.'
        }
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </main>
  );
}
