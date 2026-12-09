import React, { useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useNoteNest } from '../context/NoteNestContext';
import type { NoteItem } from '../types';

type ContributionFilter = 'all' | 'pending' | 'approved' | 'rejected' | 'unpublished';

export function MyContributionsPage() {
  const {
    state,
    navigate,
    openNoteDetails,
    updateNoteMetadata,
    resubmitNote,
    deleteContribution,
  } = useNoteNest();

  const [statusFilter, setStatusFilter] = useState<ContributionFilter>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editSemester, setEditSemester] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTags, setEditTags] = useState('');
  const [pendingDelete, setPendingDelete] = useState<NoteItem | null>(null);

  const myNotes = useMemo(() => {
    const cleanEmail = state.user.email.trim().toLowerCase();
    return state.notes
      .filter(
        (n) =>
          (n.uploader_email && n.uploader_email.toLowerCase() === cleanEmail) ||
          n.uploader_id === state.user.id ||
          n.contributor === state.user.name
      )
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [state.notes, state.user.email, state.user.id, state.user.name]);

  const counts = useMemo(
    () => ({
      all: myNotes.length,
      pending: myNotes.filter((n) => n.status === 'pending').length,
      approved: myNotes.filter((n) => n.status === 'approved').length,
      rejected: myNotes.filter((n) => n.status === 'rejected').length,
      unpublished: myNotes.filter((n) => n.status === 'unpublished').length,
    }),
    [myNotes]
  );

  const filteredNotes = useMemo(() => {
    if (statusFilter === 'all') return myNotes;
    return myNotes.filter((n) => n.status === statusFilter);
  }, [myNotes, statusFilter]);

  const startEdit = (note: NoteItem) => {
    setEditingId(note.id);
    setEditTitle(note.title);
    setEditSubject(note.subject);
    setEditSemester(note.semester);
    setEditUnit(note.unit);
    setEditDesc(note.description);
    setEditTags(note.tags.join(', '));
  };

  const editSubjectObj = state.curriculum.subjects.find((s) => s.name === editSubject);
  const editSemesters = editSubjectObj?.semesters?.length
    ? editSubjectObj.semesters
    : state.curriculum.semesters;
  const editUnits =
    editSubjectObj && editSemester ? editSubjectObj.units[editSemester] || [] : [];

  const handleSaveEdit = (noteId: string) => {
    if (!editTitle.trim() || !editSubject || !editSemester || !editUnit) return;
    const parsedTags = editTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    updateNoteMetadata(noteId, {
      title: editTitle.trim(),
      subject: editSubject,
      semester: editSemester,
      unit: editUnit,
      description: editDesc.trim(),
      tags: parsedTags,
    });
    setEditingId(null);
  };

  const statusTabs: Array<{ id: ContributionFilter; label: string; count: number }> = [
    { id: 'all', label: 'All Submissions', count: counts.all },
    { id: 'pending', label: 'Pending Review', count: counts.pending },
    { id: 'approved', label: 'Approved', count: counts.approved },
    { id: 'rejected', label: 'Rejected', count: counts.rejected },
  ];
  if (counts.unpublished > 0) {
    statusTabs.push({ id: 'unpublished', label: 'Unpublished', count: counts.unpublished });
  }

  return (
    <main className="flex-1 min-w-0 max-w-[1120px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-[#FFB49A] uppercase tracking-[0.14em]">
            Contributor Workspace
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#F5F0E7]">
            My Contributions
          </h1>
          <p className="font-body text-body-md text-[#E4CFC9]">
            Track your uploaded lecture PDFs, respond to Class Rep review feedback, or resubmit
            updated metadata.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('upload')}
          className="btn-interactive self-start sm:self-auto inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-lg bg-[#511D2B] text-[#F5F0E7] border border-[#D98B78]/60 hover:bg-[#6E3543] font-label text-label-md whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[16px] text-[#FFB49A]" aria-hidden="true">
            upload_file
          </span>
          <span>Upload New Note</span>
        </button>
      </div>

      {/* Status Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter my contributions by status"
        className="flex flex-wrap items-center gap-gutter-md border-b border-[#D98B78]/25"
      >
        {statusTabs.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatusFilter(tab.id)}
              className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                active
                  ? 'border-[#FFB49A] text-[#FFE2D4]'
                  : 'border-transparent text-[#D5C0BA] hover:text-[#F5F0E7]'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
      </div>

      {/* Contributions List */}
      {filteredNotes.length === 0 ? (
        <div className="luminous-panel rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
          <span className="material-symbols-outlined text-[40px] text-[#511D2B]" aria-hidden="true">
            upload_file
          </span>
          <div className="flex flex-col gap-gutter-xs max-w-md">
            <h2 className="font-headline text-headline-sm text-[#252322]">
              {myNotes.length === 0
                ? 'You have not uploaded any notes yet'
                : `No ${statusFilter} submissions`}
            </h2>
            <p className="font-body text-body-md text-[#57524C]">
              Upload clean, legible PDF lecture notes to help your batch and improve unit coverage.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('upload')}
            className="btn-interactive px-gutter-lg py-gutter-sm rounded-lg bg-[#511D2B] text-[#F5F0E7] font-label text-label-md"
          >
            Upload Notes
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {filteredNotes.map((note) => {
            const isEditing = editingId === note.id;
            const badgeCls =
              note.status === 'approved'
                ? 'bg-success-container text-on-success-container'
                : note.status === 'rejected'
                ? 'bg-light-error-container text-light-on-error-container'
                : note.status === 'unpublished'
                ? 'bg-light-surface-container text-light-on-surface-variant'
                : 'bg-warning-container text-on-warning-container';

            const badgeLabel =
              note.status === 'approved'
                ? 'Approved & Published'
                : note.status === 'rejected'
                ? 'Needs Revision (Rejected)'
                : note.status === 'unpublished'
                ? 'Unpublished'
                : 'Pending Review';

            return (
              <article
                key={note.id}
                className="luminous-card luminous-card-hover rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-gutter-sm">
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <span className="font-mono text-mono-sm text-[#511D2B]">
                      {note.subject} · {note.semester} · {note.unit}
                    </span>
                    <h2 className="font-title text-title-lg text-[#252322]">{note.title}</h2>
                    <p className="font-body text-body-sm text-[#57524C] line-clamp-2">
                      {note.description}
                    </p>
                    <span className="font-mono text-mono-sm text-[#57524C]">
                      {note.filename} · {note.size} · {note.pages} pages · Submitted {note.date}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm shrink-0 self-start ${badgeCls}`}
                  >
                    {badgeLabel}
                  </span>
                </div>

                {note.status === 'rejected' && note.rejectionReason && (
                  <div
                    role="alert"
                    className="rounded border border-light-error/30 bg-light-error-container/55 px-gutter-md py-gutter-sm flex items-start gap-gutter-xs text-light-on-error-container"
                  >
                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                      feedback
                    </span>
                    <div className="flex flex-col">
                      <span className="font-label text-label-sm">Class Rep Review Feedback</span>
                      <span className="font-body text-body-sm">{note.rejectionReason}</span>
                    </div>
                  </div>
                )}

                {isEditing && (
                  <div className="rounded-lg border border-[#D98B78]/40 bg-[#F5F0E7]/90 p-gutter-md flex flex-col gap-gutter-sm">
                    <span className="font-title text-title-sm text-[#252322]">
                      Edit Contribution Metadata
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                      <label className="flex flex-col gap-1 sm:col-span-2">
                        <span className="font-label text-label-sm text-[#252322]">Title</span>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-[#252322]"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-[#252322]">Subject</span>
                        <select
                          value={editSubject}
                          onChange={(e) => {
                            const nextSubj = e.target.value;
                            setEditSubject(nextSubj);
                            const obj = state.curriculum.subjects.find((s) => s.name === nextSubj);
                            const nextSem = obj?.semesters[0] || editSemester;
                            setEditSemester(nextSem);
                            const nextUnit = obj?.units[nextSem]?.[0]?.num || 'Unit 1';
                            setEditUnit(nextUnit);
                          }}
                          className="px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-[#252322]"
                        >
                          {state.curriculum.subjects.map((s) => (
                            <option key={s.id} value={s.name}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="grid grid-cols-2 gap-gutter-xs">
                        <label className="flex flex-col gap-1">
                          <span className="font-label text-label-sm text-[#252322]">Semester</span>
                          <select
                            value={editSemester}
                            onChange={(e) => {
                              const nextSem = e.target.value;
                              setEditSemester(nextSem);
                              const nextUnit = editSubjectObj?.units[nextSem]?.[0]?.num || editUnit;
                              setEditUnit(nextUnit);
                            }}
                            className="px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-[#252322]"
                          >
                            {editSemesters.map((sem) => (
                              <option key={sem} value={sem}>
                                {sem}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="font-label text-label-sm text-[#252322]">Unit</span>
                          <select
                            value={editUnit}
                            onChange={(e) => setEditUnit(e.target.value)}
                            className="px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-[#252322]"
                          >
                            {editUnits.length > 0 ? (
                              editUnits.map((u) => (
                                <option key={u.num} value={u.num}>
                                  {u.num} — {u.name}
                                </option>
                              ))
                            ) : (
                              <option value={editUnit}>{editUnit}</option>
                            )}
                          </select>
                        </label>
                      </div>
                      <label className="flex flex-col gap-1 sm:col-span-2">
                        <span className="font-label text-label-sm text-[#252322]">Description</span>
                        <textarea
                          rows={2}
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          className="px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-[#252322]"
                        />
                      </label>
                      <label className="flex flex-col gap-1 sm:col-span-2">
                        <span className="font-label text-label-sm text-[#252322]">
                          Tags (comma-separated)
                        </span>
                        <input
                          type="text"
                          value={editTags}
                          onChange={(e) => setEditTags(e.target.value)}
                          className="px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-[#252322]"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-gutter-sm py-gutter-xs rounded border border-[#D9D0C3] font-label text-label-sm text-[#252322]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(note.id)}
                        className="px-gutter-md py-gutter-xs rounded bg-[#511D2B] text-[#F5F0E7] font-label text-label-sm"
                      >
                        Save Metadata
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => openNoteDetails(note.id)}
                      className="btn-interactive px-gutter-sm py-gutter-xs rounded border border-[#D9D0C3] text-[#252322] hover:border-[#D98B78] font-label text-label-sm"
                    >
                      Open Details
                    </button>
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : startEdit(note))}
                      className="btn-interactive px-gutter-sm py-gutter-xs rounded border border-[#D9D0C3] text-[#252322] hover:border-[#D98B78] font-label text-label-sm"
                    >
                      {isEditing ? 'Close Editor' : 'Edit Metadata'}
                    </button>
                    {(note.status === 'rejected' || note.status === 'unpublished') && (
                      <button
                        type="button"
                        onClick={() => resubmitNote(note.id)}
                        className="btn-interactive px-gutter-md py-gutter-xs rounded bg-[#511D2B] text-[#F5F0E7] hover:bg-[#6E3543] font-label text-label-sm"
                      >
                        Resubmit for Review
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setPendingDelete(note)}
                    className="btn-interactive px-gutter-sm py-gutter-xs rounded border border-light-error/40 text-light-error hover:bg-light-error-container font-label text-label-sm"
                  >
                    Delete Submission
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete contribution?"
        message={`"${pendingDelete?.title || ''}" will be permanently removed from NoteNest along with its stored PDF copy.`}
        confirmLabel="Delete Submission"
        onConfirm={() => {
          if (pendingDelete) deleteContribution(pendingDelete.id);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </main>
  );
}
