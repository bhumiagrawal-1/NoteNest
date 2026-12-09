import React, { useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useNoteNest } from '../context/NoteNestContext';
import { resolveNotePdfBlob } from '../utils/pdfExport';

type PendingConfirm =
  | { kind: 'approve'; id: string; title: string }
  | { kind: 'reject'; id: string; title: string; reason: string }
  | { kind: 'unpublish'; id: string; noteTitle: string }
  | null;

export function ModeratorReviewPage() {
  const {
    state,
    moderatorTab,
    setModeratorTab,
    navigate,
    approveNote,
    rejectNote,
    dismissReport,
    fixReportUnitTag,
    unpublishReportedNote,
  } = useNoteNest();

  const [previewNoteId, setPreviewNoteId] = useState<string>('');
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'summary' | 'pdf'>('summary');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [fixingReportId, setFixingReportId] = useState<string | null>(null);
  const [fixUnitDraft, setFixUnitDraft] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);

  const reviewItems = useMemo(() => {
    return [...state.notes]
      .filter(
        (n) =>
          n.status === 'pending' ||
          n.id === 'linalg-unit2-reviewed' ||
          n.status === 'rejected'
      )
      .sort((a, b) => {
        const rank = (s: string) => (s === 'pending' ? 0 : s === 'rejected' ? 1 : 2);
        return rank(a.status) - rank(b.status) || b.timestamp - a.timestamp;
      });
  }, [state.notes]);

  const pendingCount = state.notes.filter((n) => n.status === 'pending').length;

  const previewNote =
    state.notes.find((n) => n.id === previewNoteId) ||
    reviewItems.find((n) => n.status === 'pending') ||
    reviewItems[0] ||
    state.notes[0];

  useEffect(() => {
    if (!previewNote) return;
    let cancelled = false;
    let objectUrl: string | null = null;

    resolveNotePdfBlob(previewNote)
      .then(({ blob, isOriginalUpload }) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewPdfUrl(objectUrl);
        if (isOriginalUpload) setPreviewMode('pdf');
      })
      .catch(() => {
        if (!cancelled) setPreviewPdfUrl(null);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [previewNote?.id, previewNote?.storage_path, previewNote?.file_url]);

  useEffect(() => {
    if (state.user.role !== 'moderator') {
      navigate('home');
    }
  }, [state.user.role, navigate]);

  if (state.user.role !== 'moderator') {
    return null;
  }

  const executeConfirmedAction = () => {
    if (!pendingConfirm || busyId) return;
    const action = pendingConfirm;
    setPendingConfirm(null);
    setBusyId(action.id);

    setTimeout(() => {
      if (action.kind === 'approve') {
        approveNote(action.id);
        setRejectingId(null);
      } else if (action.kind === 'reject') {
        rejectNote(action.id, action.reason);
        setRejectingId(null);
      } else if (action.kind === 'unpublish') {
        unpublishReportedNote(action.id);
      }
      setBusyId(null);
    }, 120);
  };

  return (
    <main className="flex-1 min-w-0 max-w-[1120px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-[#FFB49A] uppercase tracking-[0.14em]">
            Class Representative Portal
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#F5F0E7]">
            Moderator Review Dashboard
          </h1>
          <p className="font-body text-body-md text-[#E4CFC9]">
            Inspect PDF submissions, confirm approvals or rejections, and resolve flagged student
            reports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('manage')}
          className="btn-interactive self-start sm:self-auto inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-lg border border-[#D98B78]/35 bg-[#1E0A11]/80 text-[#F5F0E7] hover:border-[#FFB49A] font-label text-label-md whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[16px] text-[#FFB49A]" aria-hidden="true">
            tune
          </span>
          <span>Manage Subjects &amp; Units</span>
        </button>
      </div>

      {/* Queue Tabs */}
      <div className="w-full flex flex-col gap-gutter-lg">
        <div
          role="tablist"
          aria-label="Moderator queues"
          className="flex items-center gap-gutter-lg border-b border-[#D98B78]/25"
        >
          <button
            role="tab"
            type="button"
            aria-selected={moderatorTab === 'pending'}
            onClick={() => setModeratorTab('pending')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              moderatorTab === 'pending'
                ? 'border-[#FFB49A] text-[#FFE2D4]'
                : 'border-transparent text-[#D5C0BA] hover:text-[#F5F0E7]'
            }`}
          >
            Pending Notes ({pendingCount})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={moderatorTab === 'reports'}
            onClick={() => setModeratorTab('reports')}
            className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
              moderatorTab === 'reports'
                ? 'border-[#FFB49A] text-[#FFE2D4]'
                : 'border-transparent text-[#D5C0BA] hover:text-[#F5F0E7]'
            }`}
          >
            Reports Queue ({state.reports.length})
          </button>
        </div>

        {/* Pending Notes Panel */}
        {moderatorTab === 'pending' && (
          <div role="tabpanel" className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            {/* Pending Queue List (7 cols) */}
            <div className="lg:col-span-7 flex flex-col gap-gutter-md">
              {reviewItems.length === 0 ? (
                <div className="luminous-panel rounded-lg p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
                  No submissions in the review queue right now.
                </div>
              ) : (
                reviewItems.map((item) => {
                  const isRejectOpen = rejectingId === item.id;
                  const isBusy = busyId === item.id;
                  const isPreviewed = previewNote?.id === item.id;
                  const statusBadgeCls =
                    item.status === 'approved'
                      ? 'bg-success-container text-on-success-container'
                      : item.status === 'rejected'
                      ? 'bg-light-error-container text-light-on-error-container'
                      : 'bg-warning-container text-on-warning-container';
                  const statusLabel =
                    item.status === 'approved'
                      ? 'Approved'
                      : item.status === 'rejected'
                      ? 'Rejected'
                      : 'Pending';

                  return (
                    <article
                      key={item.id}
                      className={`luminous-card luminous-card-hover rounded-lg p-gutter-lg flex flex-col gap-gutter-md ${
                        isPreviewed ? 'ring-2 ring-[#D98B78]/60' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-gutter-sm">
                        <div className="flex flex-col gap-gutter-xs">
                          <span className="font-mono text-mono-sm text-[#511D2B]">
                            {item.subject} · {item.semester} · {item.unit}
                          </span>
                          <h2 className="font-title text-title-lg text-light-on-surface">
                            {item.title}
                          </h2>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            Submitted by <strong>{item.contributor}</strong> ({item.dept}) ·{' '}
                            {item.date} · {item.size} {item.fileType}
                          </span>
                          {item.tags.length > 0 && (
                            <span className="font-mono text-mono-sm text-[#57524C]">
                              Tags: {item.tags.join(', ')}
                            </span>
                          )}
                        </div>
                        <span
                          className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-sm shrink-0 ${statusBadgeCls}`}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      {item.status === 'rejected' && item.rejectionReason && (
                        <p className="font-body text-body-sm text-light-error bg-light-error-container/50 rounded px-gutter-sm py-gutter-xs">
                          Rejection note: {item.rejectionReason}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                        <button
                          type="button"
                          onClick={() => setPreviewNoteId(item.id)}
                          className="btn-interactive px-gutter-sm py-gutter-xs rounded border border-[#D9D0C3] text-[#252322] hover:border-[#D98B78] font-label text-label-md"
                        >
                          Preview Note
                        </button>
                        {item.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setPendingConfirm({
                                kind: 'approve',
                                id: item.id,
                                title: item.title,
                              })
                            }
                            className="btn-interactive px-gutter-md py-gutter-xs rounded bg-[#511D2B] text-[#F5F0E7] hover:bg-[#6E3543] font-label text-label-md disabled:opacity-50"
                          >
                            {isBusy ? 'Approving…' : 'Approve'}
                          </button>
                        )}
                        {item.status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setRejectingId(isRejectOpen ? null : item.id)}
                            className="btn-interactive px-gutter-md py-gutter-xs rounded border border-light-error text-light-error hover:bg-light-error-container font-label text-label-md disabled:opacity-50"
                          >
                            Reject
                          </button>
                        )}
                      </div>

                      {isRejectOpen && (
                        <div className="flex flex-col gap-gutter-xs pt-gutter-xs">
                          <label className="flex flex-col gap-gutter-xs">
                            <span className="font-label text-label-sm text-light-on-surface">
                              Rejection reason (sent to contributor)
                            </span>
                            <input
                              type="text"
                              value={rejectReasons[item.id] || ''}
                              onChange={(e) =>
                                setRejectReasons((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              placeholder="e.g., Pages 3–5 are blurry; please re-scan in higher contrast."
                              className="w-full px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm text-light-on-surface"
                            />
                          </label>
                          <div className="flex justify-end gap-gutter-xs">
                            <button
                              type="button"
                              onClick={() => setRejectingId(null)}
                              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant font-label text-label-sm"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || !(rejectReasons[item.id] || '').trim()}
                              onClick={() => {
                                const trimmedReason = (rejectReasons[item.id] || '').trim();
                                if (!trimmedReason) return;
                                setPendingConfirm({
                                  kind: 'reject',
                                  id: item.id,
                                  title: item.title,
                                  reason: trimmedReason,
                                });
                              }}
                              className="px-gutter-md py-gutter-xs rounded bg-light-error text-light-on-error font-label text-label-sm disabled:opacity-50"
                            >
                              {isBusy ? 'Rejecting…' : 'Confirm Rejection'}
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>

            {/* Moderator Preview Pane (5 cols) */}
            <aside
              aria-label="Submission preview"
              className="lg:col-span-5 luminous-panel-soft rounded-lg p-gutter-lg flex flex-col gap-gutter-md lg:sticky lg:top-6"
            >
              {previewNote ? (
                <>
                  <div className="flex items-start justify-between gap-gutter-sm border-b border-[#D9D0C3] pb-gutter-sm">
                    <div className="flex flex-col min-w-0">
                      <h2 className="font-title text-title-md text-[#252322] truncate">
                        Preview: {previewNote.title}
                      </h2>
                      <span className="font-mono text-mono-sm text-[#57524C] tabular-nums">
                        {previewNote.filename} · {previewNote.pages} pages · {previewNote.size}
                      </span>
                    </div>
                    {previewPdfUrl && (
                      <div className="inline-flex rounded border border-[#D9D0C3] overflow-hidden shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewMode('summary')}
                          className={`px-2 py-0.5 font-label text-label-sm ${
                            previewMode === 'summary'
                              ? 'bg-[#511D2B] text-[#F5F0E7]'
                              : 'bg-[#FCF9F2] text-[#252322]'
                          }`}
                        >
                          Text
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode('pdf')}
                          className={`px-2 py-0.5 font-label text-label-sm ${
                            previewMode === 'pdf'
                              ? 'bg-[#511D2B] text-[#F5F0E7]'
                              : 'bg-[#FCF9F2] text-[#252322]'
                          }`}
                        >
                          PDF
                        </button>
                      </div>
                    )}
                  </div>

                  {previewMode === 'pdf' && previewPdfUrl ? (
                    <iframe
                      title={`PDF Preview for ${previewNote.title}`}
                      src={previewPdfUrl}
                      className="w-full h-[360px] rounded border border-[#D9D0C3] bg-white"
                    />
                  ) : (
                    <div className="luminous-card rounded p-gutter-md flex flex-col gap-gutter-sm min-h-[260px]">
                      <span className="font-mono text-mono-sm text-[#511D2B]">
                        {previewNote.subject} · {previewNote.semester} · {previewNote.unit}
                      </span>
                      <p className="font-body text-body-md text-light-on-surface">
                        {previewNote.pagesContent[0]?.body || previewNote.description}
                      </p>
                      {(previewNote.pagesContent[0]?.codeOrFormula ||
                        previewNote.rawPdfText ||
                        previewNote.snippet) && (
                        <pre className="bg-light-surface-container-low rounded p-gutter-sm font-mono text-mono-sm text-light-on-surface-variant overflow-x-auto whitespace-pre-wrap max-h-52">
                          {previewNote.pagesContent[0]?.codeOrFormula ||
                            previewNote.rawPdfText?.slice(0, 600) ||
                            previewNote.snippet}
                        </pre>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-body-sm font-body text-[#57524C]">
                    <span>Uploader ID: {previewNote.uploader_id}</span>
                    <span className="font-mono text-[11px] text-[#511D2B]">
                      {previewNote.storage_path}
                    </span>
                  </div>
                </>
              ) : (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Select a submission to inspect its pages.
                </p>
              )}
            </aside>
          </div>
        )}

        {/* Reports Queue Panel */}
        {moderatorTab === 'reports' && (
          <div role="tabpanel" className="flex flex-col gap-gutter-md">
            {state.reports.length === 0 ? (
              <div className="luminous-panel rounded-lg p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
                All student reports have been resolved.
              </div>
            ) : (
              state.reports.map((rep) => (
                <article
                  key={rep.id}
                  className="luminous-card luminous-card-hover rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
                          Reported
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant">
                          {rep.subject} · {rep.unit} · {rep.reportedAt} · Reporter: {rep.user_id}
                        </span>
                      </div>
                      <h2 className="font-title text-title-md text-light-on-surface">
                        {rep.noteTitle}
                      </h2>
                      <p className="font-body text-body-md text-light-error">
                        Report reason: &ldquo;{rep.reason}&rdquo;
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewNoteId(rep.noteId);
                          setModeratorTab('pending');
                        }}
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant font-label text-label-md hover:border-light-primary"
                      >
                        Inspect in Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFixingReportId(fixingReportId === rep.id ? null : rep.id);
                          setFixUnitDraft(rep.unit);
                        }}
                        className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant font-label text-label-md hover:border-light-primary"
                      >
                        Fix Unit Tag
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissReport(rep.id)}
                        className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant font-label text-label-md hover:border-light-primary"
                      >
                        Dismiss Report
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingConfirm({
                            kind: 'unpublish',
                            id: rep.id,
                            noteTitle: rep.noteTitle,
                          })
                        }
                        className="px-gutter-md py-gutter-xs rounded bg-light-error text-light-on-error font-label text-label-md"
                      >
                        Unpublish Note
                      </button>
                    </div>
                  </div>

                  {fixingReportId === rep.id && (
                    <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center gap-gutter-sm">
                      <label className="font-label text-label-sm text-light-on-surface">
                        Corrected Unit:
                      </label>
                      <input
                        type="text"
                        value={fixUnitDraft}
                        onChange={(e) => setFixUnitDraft(e.target.value)}
                        placeholder="e.g., Unit 3"
                        className="px-gutter-sm py-gutter-xs rounded luminous-input text-body-sm"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (fixUnitDraft.trim()) {
                            fixReportUnitTag(rep.id, fixUnitDraft.trim());
                            setFixingReportId(null);
                          }
                        }}
                        className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm"
                      >
                        Save &amp; Resolve
                      </button>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={
          pendingConfirm?.kind === 'approve'
            ? 'Approve & publish note?'
            : pendingConfirm?.kind === 'reject'
            ? 'Reject note submission?'
            : 'Unpublish reported note?'
        }
        message={
          pendingConfirm?.kind === 'approve'
            ? `"${pendingConfirm.title}" will be published immediately to Browse Notes and counted in Unit Coverage.`
            : pendingConfirm?.kind === 'reject'
            ? `"${pendingConfirm.title}" will be marked Rejected with feedback: "${pendingConfirm.reason}".`
            : `"${pendingConfirm?.noteTitle || ''}" will be removed from public Browse Notes and the report will be marked resolved.`
        }
        confirmLabel={
          pendingConfirm?.kind === 'approve'
            ? 'Approve & Publish'
            : pendingConfirm?.kind === 'reject'
            ? 'Reject Submission'
            : 'Unpublish Note'
        }
        tone={pendingConfirm?.kind === 'approve' ? 'primary' : 'danger'}
        onConfirm={executeConfirmedAction}
        onCancel={() => setPendingConfirm(null)}
      />
    </main>
  );
}
