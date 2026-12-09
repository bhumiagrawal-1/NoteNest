import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { SEED_WORKSPACE_STATE } from '../data/seedData';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  deleteNoteInSupabase,
  deleteSemesterInSupabase,
  deleteSubjectInSupabase,
  fetchWorkspaceFromSupabase,
  incrementNoteDownloadsInSupabase,
  insertNoteInSupabase,
  insertReportInSupabase,
  renameSemesterInSupabase,
  syncBookmarkInSupabase,
  updateNoteInSupabase,
  updateReportStatusInSupabase,
  updateSubjectInSupabase,
  upsertSubjectUnitRowInSupabase,
} from '../lib/supabaseDb';
import type {
  AppPage,
  BookmarkRecord,
  BrowseFiltersState,
  BrowsePrefill,
  CurriculumState,
  ModeratorTab,
  NoteItem,
  NoteNestWorkspaceState,
  RecentViewItem,
  ReportItem,
  StudyAidMode,
  StudyAidResponse,
  SubjectItem,
  ToastMessage,
  UnitItem,
  UploadPrefill,
  UserProfile,
  UserRole,
} from '../types';
import { deletePdfBlob } from '../utils/pdfStorage';

const LOCAL_STORAGE_KEY = 'notenest_workspace_v2';
const SESSION_STORAGE_KEY = 'notenest_session_v2';

const DEFAULT_BROWSE_FILTERS: BrowseFiltersState = {
  query: '',
  subject: 'all',
  semester: 'all',
  unit: 'all',
  fileType: 'all',
  sortBy: 'recent',
};

export type SubmitNotePayload = Omit<
  NoteItem,
  'id' | 'uploader_id' | 'storage_path' | 'date' | 'timestamp' | 'savesCount' | 'status'
> & { storage_path?: string; file_url?: string };

interface NoteNestContextValue {
  state: NoteNestWorkspaceState;
  currentPage: AppPage;
  moderatorTab: ModeratorTab;
  setModeratorTab: React.Dispatch<React.SetStateAction<ModeratorTab>>;
  selectedNoteId: string;
  uploadPrefill: UploadPrefill | null;
  browsePrefill: BrowsePrefill | null;
  browseFilters: BrowseFiltersState;
  setBrowseFilters: React.Dispatch<React.SetStateAction<BrowseFiltersState>>;
  resetBrowseFilters: () => void;
  aiCache: Record<string, Partial<Record<StudyAidMode, StudyAidResponse>>>;
  toasts: ToastMessage[];
  showToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  navigate: (
    page: AppPage,
    opts?: {
      noteId?: string;
      uploadPrefill?: UploadPrefill | null;
      browsePrefill?: BrowsePrefill | null;
      moderatorTab?: ModeratorTab;
      roleOverride?: UserRole;
    }
  ) => void;
  openNoteDetails: (noteId: string) => void;
  toggleSaveNote: (noteId: string) => void;
  incrementDownloadCount: (noteId: string) => void;
  submitNoteUpload: (payload: SubmitNotePayload) => Promise<NoteItem>;
  updateNoteMetadata: (
    noteId: string,
    updates: Partial<
      Pick<
        NoteItem,
        'title' | 'description' | 'subject' | 'semester' | 'unit' | 'tags' | 'contributor' | 'dept'
      >
    >
  ) => void;
  resubmitNote: (noteId: string) => void;
  deleteContribution: (noteId: string) => void;
  reportNote: (noteId: string, reason: string) => void;
  approveNote: (noteId: string) => void;
  rejectNote: (noteId: string, reason: string) => void;
  dismissReport: (reportId: string) => void;
  fixReportUnitTag: (reportId: string, newUnit: string, newSubject?: string) => void;
  unpublishReportedNote: (reportId: string) => void;
  addSemester: (name: string) => void;
  renameSemester: (oldName: string, newName: string) => void;
  deleteSemester: (name: string) => void;
  addSubject: (name: string, code: string, semesters: string[], category?: string) => SubjectItem;
  updateSubject: (id: string, name: string, code: string, semesters?: string[]) => void;
  associateSubjectSemester: (subjectId: string, semester: string) => void;
  deleteSubject: (id: string) => void;
  addUnit: (subjectId: string, semester: string, unit: UnitItem) => void;
  updateUnit: (subjectId: string, semester: string, index: number, unit: UnitItem) => void;
  deleteUnit: (subjectId: string, semester: string, index: number) => void;
  updateCurriculumDirect: (updater: (prev: CurriculumState) => CurriculumState) => void;
  markNotificationsRead: () => void;
  setRole: (role: UserRole) => void;
  signInUser: (profile: Partial<UserProfile>) => void;
  logout: () => void;
  cacheStudyAid: (noteId: string, mode: StudyAidMode, response: StudyAidResponse) => void;
}

const NoteNestContext = createContext<NoteNestContextValue | null>(null);

function deriveSavedIdsForUser(
  bookmarks: BookmarkRecord[],
  userId: string,
  userEmail?: string
): string[] {
  const cleanEmail = userEmail?.trim().toLowerCase();
  const seen = new Set<string>();
  const result: string[] = [];
  for (const b of bookmarks) {
    const matchesUser =
      b.user_id === userId ||
      (cleanEmail &&
        (b.user_email?.toLowerCase() === cleanEmail || b.user_id.toLowerCase() === cleanEmail));
    if (matchesUser && !seen.has(b.note_id)) {
      seen.add(b.note_id);
      result.push(b.note_id);
    }
  }
  return result;
}

function makeUserIdFromEmail(email: string, role: UserRole): string {
  const clean = email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (!clean) return role === 'moderator' ? 'rep-kavya' : 'student-bhumi';
  return `${role === 'moderator' ? 'rep' : 'student'}-${clean.slice(0, 28)}`;
}

const STUDENT_ONLY_PAGES: AppPage[] = [
  'home',
  'browse',
  'upload',
  'details',
  'library',
  'coverage',
  'contributions',
  'ai-assistant',
];

const CR_ONLY_PAGES: AppPage[] = ['moderator', 'manage'];

function pathToPage(pathname: string): AppPage | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  switch (clean) {
    case '/':
      return 'home';
    case '/browse':
      return 'browse';
    case '/upload':
      return 'upload';
    case '/details':
      return 'details';
    case '/library':
      return 'library';
    case '/coverage':
      return 'coverage';
    case '/contributions':
      return 'contributions';
    case '/ai-assistant':
      return 'ai-assistant';
    case '/moderator':
      return 'moderator';
    case '/manage':
      return 'manage';
    case '/login':
      return 'login';
    default:
      return null;
  }
}

function pageToPath(page: AppPage): string {
  return page === 'home' ? '/' : `/${page}`;
}

function enforceRolePage(page: AppPage, role: UserRole): AppPage {
  if (page === 'login') return 'login';
  if (role === 'moderator') {
    return CR_ONLY_PAGES.includes(page) ? page : 'moderator';
  }
  return STUDENT_ONLY_PAGES.includes(page) ? page : 'home';
}

function migrateUserProfile(rawUser: Partial<UserProfile> | undefined, seedUser: UserProfile): UserProfile {
  const rawRole: UserRole = rawUser?.role === 'moderator' ? 'moderator' : 'student';
  const isLegacyAarav =
    rawUser?.id === 'student-aarav' ||
    rawUser?.name === 'Aarav Mehta' ||
    rawUser?.email === 'aarav.mehta_cs26@gla.ac.in';

  if (!rawUser?.name) return seedUser;
  if (isLegacyAarav && rawRole === 'student') return seedUser;
  if (rawRole === 'moderator' && (rawUser.id === 'rep-kavya' || rawUser.name === 'Kavya Iyer')) {
    return {
      id: 'rep-kavya',
      name: 'Kavya Iyer',
      initials: 'KI',
      department: 'CSE Class Rep',
      email: 'kavya.iyer_cr@gla.ac.in',
      role: 'moderator',
    };
  }
  return {
    id: rawUser.id || (rawRole === 'moderator' ? 'rep-kavya' : 'student-bhumi'),
    name: rawUser.name,
    initials: rawUser.initials || 'BA',
    department: rawUser.department || 'B.Tech CSE · GLA University',
    email: rawUser.email || 'bhumi.agrawal_cs26@gla.ac.in',
    role: rawRole,
  };
}

function migrateWorkspaceState(raw: unknown): NoteNestWorkspaceState {
  const seed = structuredClone(SEED_WORKSPACE_STATE);
  if (!raw || typeof raw !== 'object') return seed;
  const candidate = raw as Partial<NoteNestWorkspaceState>;
  if (!candidate.curriculum || !Array.isArray(candidate.notes)) return seed;

  const user = migrateUserProfile(candidate.user, seed.user);

  let bookmarks: BookmarkRecord[] = Array.isArray(candidate.bookmarks)
    ? candidate.bookmarks
        .filter((b) => b && b.user_id && b.note_id)
        .map((b) => ({
          ...b,
          user_id: b.user_id === 'student-aarav' ? 'student-bhumi' : b.user_id,
        }))
    : [];

  if (bookmarks.length === 0 && Array.isArray(candidate.savedNoteIds)) {
    bookmarks = candidate.savedNoteIds.map((noteId) => ({
      user_id: user.id,
      user_email: user.email,
      note_id: noteId,
    }));
  } else if (!Array.isArray(candidate.bookmarks) && !Array.isArray(candidate.savedNoteIds)) {
    bookmarks = seed.bookmarks;
  }

  const savedNoteIds = deriveSavedIdsForUser(bookmarks, user.id, user.email);

  return {
    user,
    curriculum: {
      semesters:
        Array.isArray(candidate.curriculum.semesters) && candidate.curriculum.semesters.length > 0
          ? candidate.curriculum.semesters
          : seed.curriculum.semesters,
      subjects: Array.isArray(candidate.curriculum.subjects)
        ? candidate.curriculum.subjects.map((s) => ({
            ...s,
            semesters: Array.isArray(s.semesters) ? s.semesters : [],
            units: s.units && typeof s.units === 'object' ? s.units : {},
          }))
        : seed.curriculum.subjects,
    },
    notes: candidate.notes.map((n) => {
      const migratedLegacyOwner =
        n.uploader_id === 'student-aarav' || n.contributor === 'Aarav Mehta';
      return {
        ...n,
        uploader_id: migratedLegacyOwner
          ? 'student-bhumi'
          : n.uploader_id ||
            `student-${n.contributor.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'peer'}`,
        contributor: migratedLegacyOwner ? 'Bhumi Agrawal' : n.contributor,
        storage_path: n.storage_path || `seed/${n.filename}`,
        tags: Array.isArray(n.tags) ? n.tags : [],
        pagesContent: Array.isArray(n.pagesContent) ? n.pagesContent : [],
      };
    }),
    bookmarks,
    savedNoteIds,
    recentViews: Array.isArray(candidate.recentViews) ? candidate.recentViews : seed.recentViews,
    reports: Array.isArray(candidate.reports)
      ? candidate.reports.map((r) => ({
          ...r,
          user_id: r.user_id || 'student-peer',
          note_id: r.note_id || r.noteId,
          noteId: r.noteId || r.note_id,
        }))
      : seed.reports,
    notifications: Array.isArray(candidate.notifications)
      ? candidate.notifications
      : seed.notifications,
  };
}

function loadInitialState(): NoteNestWorkspaceState {
  if (isSupabaseConfigured) {
    const seed = structuredClone(SEED_WORKSPACE_STATE);
    try {
      const sessionRaw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (sessionRaw) {
        const parsed = JSON.parse(sessionRaw) as {
          user?: Partial<UserProfile>;
          recentViews?: RecentViewItem[];
        };
        const user = migrateUserProfile(parsed.user, seed.user);
        return {
          ...seed,
          user,
          recentViews: Array.isArray(parsed.recentViews) ? parsed.recentViews : [],
          savedNoteIds: [],
          bookmarks: [],
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      ...seed,
      bookmarks: [],
      savedNoteIds: [],
    };
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      return migrateWorkspaceState(JSON.parse(raw));
    }
  } catch {
    // ignore storage errors
  }
  return structuredClone(SEED_WORKSPACE_STATE);
}

export function NoteNestProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<NoteNestWorkspaceState>(loadInitialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const [currentPage, setCurrentPage] = useState<AppPage>(() => {
    const initial = loadInitialState();
    const urlPage =
      typeof window !== 'undefined' ? pathToPage(window.location.pathname) : null;
    const requested = urlPage || (initial.user.role === 'moderator' ? 'moderator' : 'home');
    return enforceRolePage(requested, initial.user.role);
  });
  const [moderatorTab, setModeratorTab] = useState<ModeratorTab>('pending');
  const [selectedNoteId, setSelectedNoteId] = useState<string>('java-unit2');
  const [uploadPrefill, setUploadPrefill] = useState<UploadPrefill | null>(null);
  const [browsePrefill, setBrowsePrefill] = useState<BrowsePrefill | null>(null);
  const [browseFilters, setBrowseFilters] = useState<BrowseFiltersState>(DEFAULT_BROWSE_FILTERS);
  const [aiCache, setAiCache] = useState<
    Record<string, Partial<Record<StudyAidMode, StudyAidResponse>>>
  >({});
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [hydratedFromServer, setHydratedFromServer] = useState(false);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message: string, tone: ToastMessage['tone'] = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Hydrate from Supabase when configured; otherwise fall back to Express /api/state
  useEffect(() => {
    let active = true;

    if (isSupabaseConfigured) {
      void fetchWorkspaceFromSupabase(state.user.email, state.user.role).then((remote) => {
        if (!active) return;
        setState((prev) => {
          const nextNotes = remote.notes ?? prev.notes;
          const nextBookmarks = remote.bookmarks ?? prev.bookmarks;
          return {
            ...prev,
            curriculum: remote.curriculum ?? prev.curriculum,
            notes: nextNotes,
            bookmarks: nextBookmarks,
            savedNoteIds: deriveSavedIdsForUser(nextBookmarks, prev.user.id, prev.user.email),
            reports: remote.reports ?? prev.reports,
          };
        });
        setSelectedNoteId((prevId) => {
          if (remote.notes && remote.notes.length > 0 && !remote.notes.some((n) => n.id === prevId)) {
            return remote.notes[0].id;
          }
          return prevId;
        });
        setHydratedFromServer(true);
      });

      return () => {
        active = false;
      };
    }

    fetch('/api/state')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data && data.state && Array.isArray(data.state.notes) && data.state.curriculum) {
          setState(migrateWorkspaceState(data.state));
        }
        setHydratedFromServer(true);
      })
      .catch(() => {
        if (active) setHydratedFromServer(true);
      });
    return () => {
      active = false;
    };
  }, [state.user.email, state.user.role]);

  // Persist user session locally (when Supabase is live) or full state fallback (when unconfigured)
  useEffect(() => {
    if (isSupabaseConfigured) {
      const saveSession = () => {
        try {
          localStorage.setItem(
            SESSION_STORAGE_KEY,
            JSON.stringify({ user: state.user, recentViews: state.recentViews })
          );
        } catch {
          // ignore quota error
        }
      };
      saveSession();
      window.addEventListener('pagehide', saveSession);
      return () => window.removeEventListener('pagehide', saveSession);
    }

    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
      } catch {
        // ignore quota error
      }
      if (!hydratedFromServer) return;
      fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
      }).catch(() => {
        // keep localStorage fallback
      });
    }, 240);

    const flushLocal = () => {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
      } catch {
        // ignore quota error
      }
    };
    window.addEventListener('pagehide', flushLocal);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', flushLocal);
    };
  }, [state, hydratedFromServer]);

  const resetBrowseFilters = useCallback(() => {
    setBrowseFilters(DEFAULT_BROWSE_FILTERS);
  }, []);

  // Enforce strict RBAC whenever role, page, or browser URL changes
  useEffect(() => {
    const allowedPage = enforceRolePage(currentPage, state.user.role);
    if (allowedPage !== currentPage) {
      setCurrentPage(allowedPage);
    }
    if (typeof window !== 'undefined') {
      const targetPath = pageToPath(allowedPage);
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, '', targetPath);
      }
    }
  }, [currentPage, state.user.role]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const requested = pathToPage(window.location.pathname) || 'home';
      const allowed = enforceRolePage(requested, state.user.role);
      setCurrentPage(allowed);
      const targetPath = pageToPath(allowed);
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, '', targetPath);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [state.user.role]);

  const navigate = useCallback(
    (
      page: AppPage,
      opts?: {
        noteId?: string;
        uploadPrefill?: UploadPrefill | null;
        browsePrefill?: BrowsePrefill | null;
        moderatorTab?: ModeratorTab;
        roleOverride?: UserRole;
      }
    ) => {
      const effectiveRole = opts?.roleOverride ?? state.user.role;
      const safePage = enforceRolePage(page, effectiveRole);

      if (opts?.noteId) setSelectedNoteId(opts.noteId);
      if (opts?.moderatorTab) setModeratorTab(opts.moderatorTab);
      setUploadPrefill(opts?.uploadPrefill ?? null);
      if (opts?.browsePrefill) {
        setBrowsePrefill(opts.browsePrefill);
        setBrowseFilters({
          query: opts.browsePrefill.query ?? '',
          subject: opts.browsePrefill.subject ?? 'all',
          semester: opts.browsePrefill.semester ?? 'all',
          unit: opts.browsePrefill.unit ?? 'all',
          fileType: 'all',
          sortBy: 'recent',
        });
      } else {
        setBrowsePrefill(null);
      }
      setCurrentPage(safePage);
      if (typeof window !== 'undefined') {
        const targetPath = pageToPath(safePage);
        if (window.location.pathname !== targetPath) {
          window.history.pushState(null, '', targetPath);
        }
        if (window.scrollY > 0) {
          window.scrollTo(0, 0);
        }
      }
    },
    [state.user.role]
  );

  const openNoteDetails = useCallback(
    (noteId: string) => {
      if (state.user.role === 'moderator') {
        setCurrentPage('moderator');
        return;
      }
      setSelectedNoteId(noteId);
      setState((prev) => {
        const filtered = prev.recentViews.filter((rv) => rv.noteId !== noteId);
        return {
          ...prev,
          recentViews: [{ noteId, viewedAtLabel: 'Viewed just now' }, ...filtered].slice(0, 6),
        };
      });
      setCurrentPage('details');
      if (typeof window !== 'undefined') {
        if (window.location.pathname !== '/details') {
          window.history.pushState(null, '', '/details');
        }
        if (window.scrollY > 0) {
          window.scrollTo(0, 0);
        }
      }
    },
    [state.user.role]
  );

  const toggleSaveNote = useCallback(
    (noteId: string) => {
      const current = stateRef.current;
      const userId = current.user.id;
      const userEmail = current.user.email;
      const wasSaved = current.savedNoteIds.includes(noteId);
      const targetTitle = current.notes.find((n) => n.id === noteId)?.title || 'Note';

      setState((prev) => {
        const bookmarks = wasSaved
          ? prev.bookmarks.filter(
              (b) =>
                !(
                  b.note_id === noteId &&
                  (b.user_id === userId ||
                    b.user_email?.toLowerCase() === userEmail.toLowerCase())
                )
            )
          : [
              { user_id: userId, user_email: userEmail, note_id: noteId, createdAt: Date.now() },
              ...prev.bookmarks,
            ];
        const savedNoteIds = deriveSavedIdsForUser(bookmarks, userId, userEmail);
        const notes = prev.notes.map((n) =>
          n.id === noteId ? { ...n, savesCount: Math.max(0, n.savesCount + (wasSaved ? -1 : 1)) } : n
        );
        return { ...prev, bookmarks, savedNoteIds, notes };
      });

      if (isSupabaseConfigured) {
        void syncBookmarkInSupabase(userEmail, noteId, !wasSaved);
      }

      showToast(
        wasSaved ? `Removed "${targetTitle}" from My Library` : `Saved "${targetTitle}" to My Library`,
        wasSaved ? 'info' : 'success'
      );
    },
    [showToast]
  );

  const incrementDownloadCount = useCallback((noteId: string) => {
    const target = stateRef.current.notes.find((n) => n.id === noteId);
    const currentDownloads = Number(target?.downloads_count ?? target?.savesCount ?? 0);

    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              downloads_count: Number(n.downloads_count ?? n.savesCount ?? 0) + 1,
            }
          : n
      ),
    }));

    if (isSupabaseConfigured) {
      void incrementNoteDownloadsInSupabase(noteId, currentDownloads);
    }
  }, []);

  const submitNoteUpload = useCallback(
    async (payload: SubmitNotePayload): Promise<NoteItem> => {
      const user = stateRef.current.user;
      const today = new Date();
      const dateLabel = today.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const fallbackId = `note-${Date.now()}`;
      const storagePath = payload.storage_path || `indexeddb/${fallbackId}/${payload.filename}`;

      let createdNote: NoteItem | null = null;
      if (isSupabaseConfigured) {
        createdNote = await insertNoteInSupabase({
          title: payload.title,
          subject: payload.subject,
          semester: payload.semester,
          unit: payload.unit,
          description: payload.description,
          tags: payload.tags,
          format: payload.fileType,
          file_name: payload.filename,
          file_url: payload.file_url,
          storage_path: storagePath,
          file_size: payload.size,
          page_count: payload.pages,
          extracted_text: payload.rawPdfText,
          uploader_name: payload.contributor || user.name,
          uploader_email: payload.uploader_email || user.email,
        });
      }

      const finalNote: NoteItem = createdNote || {
        ...payload,
        id: fallbackId,
        uploader_id: user.id,
        uploader_email: payload.uploader_email || user.email,
        storage_path: storagePath,
        date: dateLabel,
        timestamp: Date.now(),
        savesCount: 0,
        downloads_count: 0,
        status: 'pending',
      };

      setState((prev) => ({
        ...prev,
        notes: [finalNote, ...prev.notes],
        notifications: [
          {
            id: `notif-${Date.now()}`,
            message: `Your note "${finalNote.title}" was submitted for Class Rep review.`,
            timeAgo: 'Just now',
            read: false,
          },
          ...prev.notifications,
        ],
      }));

      showToast(`Submitted "${finalNote.title}" for Class Rep review.`);
      return finalNote;
    },
    [showToast]
  );

  const updateNoteMetadata = useCallback(
    (
      noteId: string,
      updates: Partial<
        Pick<
          NoteItem,
          'title' | 'description' | 'subject' | 'semester' | 'unit' | 'tags' | 'contributor' | 'dept'
        >
      >
    ) => {
      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === noteId ? { ...n, ...updates } : n)),
      }));

      if (isSupabaseConfigured) {
        void updateNoteInSupabase(noteId, {
          ...(updates.title !== undefined ? { title: updates.title } : {}),
          ...(updates.description !== undefined ? { description: updates.description } : {}),
          ...(updates.subject !== undefined ? { subject: updates.subject } : {}),
          ...(updates.semester !== undefined ? { semester: updates.semester } : {}),
          ...(updates.unit !== undefined ? { unit: updates.unit } : {}),
          ...(updates.tags !== undefined ? { tags: updates.tags } : {}),
          ...(updates.contributor !== undefined ? { uploader_name: updates.contributor } : {}),
        });
      }

      showToast('Note details updated.');
    },
    [showToast]
  );

  const resubmitNote = useCallback(
    (noteId: string) => {
      let title = 'Submission';
      setState((prev) => {
        const target = prev.notes.find((n) => n.id === noteId);
        if (target) title = target.title;
        return {
          ...prev,
          notes: prev.notes.map((n) =>
            n.id === noteId
              ? {
                  ...n,
                  status: 'pending',
                  rejectionReason: undefined,
                  timestamp: Date.now(),
                  date: new Date().toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  }),
                }
              : n
          ),
          notifications: target
            ? [
                {
                  id: `notif-${Date.now()}`,
                  message: `Resubmitted "${target.title}" for Class Rep review.`,
                  timeAgo: 'Just now',
                  read: false,
                },
                ...prev.notifications,
              ]
            : prev.notifications,
        };
      });

      if (isSupabaseConfigured) {
        void updateNoteInSupabase(noteId, {
          status: 'pending',
          rejection_reason: null,
        });
      }

      showToast(`Resubmitted "${title}" to the Class Rep review queue.`);
    },
    [showToast]
  );

  const deleteContribution = useCallback(
    (noteId: string) => {
      const target = stateRef.current.notes.find((n) => n.id === noteId);
      const deletedTitle = target?.title || 'Contribution';
      const storagePath = target?.storage_path || '';

      setState((prev) => {
        const bookmarks = prev.bookmarks.filter((b) => b.note_id !== noteId);
        return {
          ...prev,
          notes: prev.notes.filter((n) => n.id !== noteId),
          bookmarks,
          savedNoteIds: deriveSavedIdsForUser(bookmarks, prev.user.id, prev.user.email),
          recentViews: prev.recentViews.filter((rv) => rv.noteId !== noteId),
          reports: prev.reports.filter((r) => r.noteId !== noteId && r.note_id !== noteId),
        };
      });

      if (storagePath && storagePath.startsWith('indexeddb/')) {
        void deletePdfBlob(storagePath);
      }
      if (isSupabaseConfigured) {
        void deleteNoteInSupabase(noteId, storagePath);
      }

      showToast(`Removed "${deletedTitle}".`, 'info');
    },
    [showToast]
  );

  const reportNote = useCallback(
    (noteId: string, reason: string) => {
      const current = stateRef.current;
      const target = current.notes.find((n) => n.id === noteId);
      if (!target) return;

      const tempId = `rep-${Date.now()}`;
      const newReport: ReportItem = {
        id: tempId,
        user_id: current.user.id,
        reporter_email: current.user.email,
        note_id: noteId,
        noteId,
        noteTitle: target.title,
        subject: target.subject,
        unit: target.unit,
        reason,
        status: 'open',
        reportedAt: new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      };

      setState((prev) => ({
        ...prev,
        reports: [newReport, ...prev.reports],
      }));

      if (isSupabaseConfigured) {
        void insertReportInSupabase({
          noteId,
          noteTitle: target.title,
          reason,
          reporterEmail: current.user.email,
        }).then((savedId) => {
          if (!savedId) return;
          setState((prev) => ({
            ...prev,
            reports: prev.reports.map((r) => (r.id === tempId ? { ...r, id: savedId } : r)),
          }));
        });
      }

      showToast('Report submitted to Moderator Review queue.', 'warning');
    },
    [showToast]
  );

  const approveNote = useCallback(
    (noteId: string) => {
      const target = stateRef.current.notes.find((n) => n.id === noteId);
      const title = target?.title || 'Submission';

      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === noteId ? { ...n, status: 'approved', rejectionReason: undefined } : n
        ),
        notifications: target
          ? [
              {
                id: `notif-${Date.now()}`,
                message: `Your note "${target.title}" was approved by Class Rep.`,
                timeAgo: 'Just now',
                read: false,
              },
              ...prev.notifications,
            ]
          : prev.notifications,
      }));

      if (isSupabaseConfigured) {
        void updateNoteInSupabase(noteId, {
          status: 'approved',
          rejection_reason: null,
        });
      }

      showToast(`Approved "${title}". Unit Coverage updated.`);
    },
    [showToast]
  );

  const rejectNote = useCallback(
    (noteId: string, reason: string) => {
      const target = stateRef.current.notes.find((n) => n.id === noteId);
      const title = target?.title || 'Submission';

      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === noteId ? { ...n, status: 'rejected', rejectionReason: reason } : n
        ),
        notifications: target
          ? [
              {
                id: `notif-${Date.now()}`,
                message: `Feedback on "${target.title}": ${reason}`,
                timeAgo: 'Just now',
                read: false,
              },
              ...prev.notifications,
            ]
          : prev.notifications,
      }));

      if (isSupabaseConfigured) {
        void updateNoteInSupabase(noteId, {
          status: 'rejected',
          rejection_reason: reason,
        });
      }

      showToast(`Rejected "${title}" and notified contributor.`, 'warning');
    },
    [showToast]
  );

  const dismissReport = useCallback(
    (reportId: string) => {
      setState((prev) => ({
        ...prev,
        reports: prev.reports.filter((r) => r.id !== reportId),
      }));

      if (isSupabaseConfigured) {
        void updateReportStatusInSupabase(reportId, 'dismissed');
      }

      showToast('Report resolved and dismissed.', 'info');
    },
    [showToast]
  );

  const fixReportUnitTag = useCallback(
    (reportId: string, newUnit: string, newSubject?: string) => {
      const report = stateRef.current.reports.find((r) => r.id === reportId);
      if (!report) return;

      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === report.noteId
            ? { ...n, unit: newUnit, subject: newSubject || n.subject }
            : n
        ),
        reports: prev.reports.filter((r) => r.id !== reportId),
      }));

      if (isSupabaseConfigured) {
        void updateNoteInSupabase(report.noteId, {
          unit: newUnit,
          ...(newSubject ? { subject: newSubject } : {}),
        });
        void updateReportStatusInSupabase(reportId, 'resolved');
      }

      showToast(`Updated tag to "${newUnit}" and resolved report.`);
    },
    [showToast]
  );

  const unpublishReportedNote = useCallback(
    (reportId: string) => {
      const report = stateRef.current.reports.find((r) => r.id === reportId);
      if (!report) return;

      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === report.noteId ? { ...n, status: 'unpublished' } : n
        ),
        reports: prev.reports.filter((r) => r.id !== reportId),
      }));

      if (isSupabaseConfigured) {
        void updateNoteInSupabase(report.noteId, { status: 'unpublished' }).then((ok) => {
          if (!ok) {
            void updateNoteInSupabase(report.noteId, {
              status: 'rejected',
              rejection_reason: 'Unpublished by Class Representative after student report.',
            });
          }
        });
        void updateReportStatusInSupabase(reportId, 'resolved');
      }

      showToast('Note unpublished and report resolved.', 'warning');
    },
    [showToast]
  );

  const updateCurriculumDirect = useCallback(
    (updater: (prev: CurriculumState) => CurriculumState) => {
      setState((prev) => ({
        ...prev,
        curriculum: updater(prev.curriculum),
      }));
    },
    []
  );

  const addSemester = useCallback(
    (name: string): void => {
      const trimmed = name.trim();
      if (!trimmed) return;
      setState((prev) => {
        if (prev.curriculum.semesters.includes(trimmed)) return prev;
        return {
          ...prev,
          curriculum: {
            ...prev.curriculum,
            semesters: [...prev.curriculum.semesters, trimmed],
          },
        };
      });
      showToast(`Added semester "${trimmed}".`);
    },
    [showToast]
  );

  const renameSemester = useCallback(
    (oldName: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed || oldName === trimmed) return;
      setState((prev) => ({
        ...prev,
        curriculum: {
          semesters: prev.curriculum.semesters.map((s) => (s === oldName ? trimmed : s)),
          subjects: prev.curriculum.subjects.map((subj) => {
            const nextUnits = { ...subj.units };
            if (nextUnits[oldName]) {
              nextUnits[trimmed] = nextUnits[oldName];
              delete nextUnits[oldName];
            }
            return {
              ...subj,
              semesters: subj.semesters.map((s) => (s === oldName ? trimmed : s)),
              units: nextUnits,
            };
          }),
        },
        notes: prev.notes.map((n) => (n.semester === oldName ? { ...n, semester: trimmed } : n)),
      }));

      if (isSupabaseConfigured) {
        void renameSemesterInSupabase(oldName, trimmed);
      }

      showToast(`Renamed "${oldName}" to "${trimmed}".`);
    },
    [showToast]
  );

  const deleteSemester = useCallback(
    (name: string) => {
      setState((prev) => {
        if (prev.curriculum.semesters.length <= 1) return prev;
        return {
          ...prev,
          curriculum: {
            semesters: prev.curriculum.semesters.filter((s) => s !== name),
            subjects: prev.curriculum.subjects.map((subj) => {
              const nextUnits = { ...subj.units };
              delete nextUnits[name];
              return {
                ...subj,
                semesters: subj.semesters.filter((s) => s !== name),
                units: nextUnits,
              };
            }),
          },
        };
      });

      if (isSupabaseConfigured) {
        void deleteSemesterInSupabase(name);
      }

      showToast(`Removed semester "${name}".`, 'info');
    },
    [showToast]
  );

  const addSubject = useCallback(
    (name: string, code: string, semesters: string[], category = 'Engineering'): SubjectItem => {
      const sems =
        semesters.length > 0
          ? semesters
          : [stateRef.current.curriculum.semesters[0] || 'Semester 1'];
      const units: Record<string, UnitItem[]> = {};
      sems.forEach((s) => {
        units[s] = [];
      });
      const created: SubjectItem = {
        id: `subj_${Date.now()}`,
        name: name.trim(),
        code: code.trim() || 'GEN101',
        category,
        semesters: sems,
        units,
      };
      setState((prev) => ({
        ...prev,
        curriculum: {
          ...prev.curriculum,
          subjects: [...prev.curriculum.subjects, created],
        },
      }));

      if (isSupabaseConfigured) {
        sems.forEach((sem) => {
          void upsertSubjectUnitRowInSupabase(sem, created.code, created.name, []);
        });
      }

      showToast(`Added subject "${created.name}".`);
      return created;
    },
    [showToast]
  );

  const updateSubject = useCallback(
    (id: string, name: string, code: string, semesters?: string[]) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const oldSubj = stateRef.current.curriculum.subjects.find((s) => s.id === id);
      const nextCode = code.trim() || oldSubj?.code || 'GEN101';
      const nextSemesters = semesters ?? oldSubj?.semesters ?? [];
      const nextUnits: Record<string, UnitItem[]> = { ...(oldSubj?.units || {}) };
      nextSemesters.forEach((sem) => {
        if (!nextUnits[sem]) nextUnits[sem] = [];
      });

      setState((prev) => ({
        ...prev,
        curriculum: {
          ...prev.curriculum,
          subjects: prev.curriculum.subjects.map((s) => {
            if (s.id !== id) return s;
            return {
              ...s,
              name: trimmed,
              code: nextCode,
              semesters: nextSemesters,
              units: nextUnits,
            };
          }),
        },
        notes: oldSubj
          ? prev.notes.map((n) => (n.subject === oldSubj.name ? { ...n, subject: trimmed } : n))
          : prev.notes,
      }));

      if (isSupabaseConfigured && oldSubj) {
        void updateSubjectInSupabase(
          oldSubj.code,
          oldSubj.name,
          nextCode,
          trimmed,
          nextSemesters,
          nextUnits
        );
      }

      showToast(`Updated subject "${trimmed}".`);
    },
    [showToast]
  );

  const associateSubjectSemester = useCallback((subjectId: string, semester: string) => {
    const trimmed = semester.trim();
    if (!trimmed) return;
    const subj = stateRef.current.curriculum.subjects.find((s) => s.id === subjectId);

    setState((prev) => ({
      ...prev,
      curriculum: {
        ...prev.curriculum,
        subjects: prev.curriculum.subjects.map((s) => {
          if (s.id !== subjectId) return s;
          if (s.semesters.includes(trimmed)) return s;
          return {
            ...s,
            semesters: [...s.semesters, trimmed],
            units: {
              ...s.units,
              [trimmed]: s.units[trimmed] || [],
            },
          };
        }),
      },
    }));

    if (isSupabaseConfigured && subj && !subj.semesters.includes(trimmed)) {
      void upsertSubjectUnitRowInSupabase(trimmed, subj.code, subj.name, subj.units[trimmed] || []);
    }
  }, []);

  const deleteSubject = useCallback(
    (id: string) => {
      const target = stateRef.current.curriculum.subjects.find((s) => s.id === id);
      const deletedName = target?.name || 'Subject';

      setState((prev) => ({
        ...prev,
        curriculum: {
          ...prev.curriculum,
          subjects: prev.curriculum.subjects.filter((s) => s.id !== id),
        },
      }));

      if (isSupabaseConfigured && target) {
        void deleteSubjectInSupabase(target.code);
      }

      showToast(`Deleted subject "${deletedName}".`, 'info');
    },
    [showToast]
  );

  const addUnit = useCallback(
    (subjectId: string, semester: string, unit: UnitItem) => {
      const subj = stateRef.current.curriculum.subjects.find((s) => s.id === subjectId);
      const nextUnits = [...(subj?.units[semester] || []), unit];

      setState((prev) => ({
        ...prev,
        curriculum: {
          ...prev.curriculum,
          subjects: prev.curriculum.subjects.map((s) => {
            if (s.id !== subjectId) return s;
            const existing = s.units[semester] || [];
            return {
              ...s,
              semesters: s.semesters.includes(semester) ? s.semesters : [...s.semesters, semester],
              units: {
                ...s.units,
                [semester]: [...existing, unit],
              },
            };
          }),
        },
      }));

      if (isSupabaseConfigured && subj) {
        void upsertSubjectUnitRowInSupabase(semester, subj.code, subj.name, nextUnits);
      }

      showToast(`Added ${unit.num} (${unit.name}).`);
    },
    [showToast]
  );

  const updateUnit = useCallback(
    (subjectId: string, semester: string, index: number, unit: UnitItem) => {
      const subj = stateRef.current.curriculum.subjects.find((s) => s.id === subjectId);
      const nextUnits = [...(subj?.units[semester] || [])];
      nextUnits[index] = unit;

      setState((prev) => ({
        ...prev,
        curriculum: {
          ...prev.curriculum,
          subjects: prev.curriculum.subjects.map((s) => {
            if (s.id !== subjectId) return s;
            const existing = [...(s.units[semester] || [])];
            existing[index] = unit;
            return {
              ...s,
              units: {
                ...s.units,
                [semester]: existing,
              },
            };
          }),
        },
      }));

      if (isSupabaseConfigured && subj) {
        void upsertSubjectUnitRowInSupabase(semester, subj.code, subj.name, nextUnits);
      }

      showToast(`Updated ${unit.num}.`);
    },
    [showToast]
  );

  const deleteUnit = useCallback(
    (subjectId: string, semester: string, index: number) => {
      const subj = stateRef.current.curriculum.subjects.find((s) => s.id === subjectId);
      const nextUnits = [...(subj?.units[semester] || [])];
      nextUnits.splice(index, 1);

      setState((prev) => ({
        ...prev,
        curriculum: {
          ...prev.curriculum,
          subjects: prev.curriculum.subjects.map((s) => {
            if (s.id !== subjectId) return s;
            const existing = [...(s.units[semester] || [])];
            existing.splice(index, 1);
            return {
              ...s,
              units: {
                ...s.units,
                [semester]: existing,
              },
            };
          }),
        },
      }));

      if (isSupabaseConfigured && subj) {
        void upsertSubjectUnitRowInSupabase(semester, subj.code, subj.name, nextUnits);
      }

      showToast('Removed unit.', 'info');
    },
    [showToast]
  );

  const markNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const setRole = useCallback((role: UserRole) => {
    setState((prev) => {
      const nextUser: UserProfile =
        role === 'moderator'
          ? {
              id: 'rep-kavya',
              name: 'Kavya Iyer',
              initials: 'KI',
              department: 'CSE Class Rep',
              email: 'kavya.iyer_cr@gla.ac.in',
              role: 'moderator',
            }
          : {
              id: 'student-bhumi',
              name: 'Bhumi Agrawal',
              initials: 'BA',
              department: 'B.Tech CSE · GLA University',
              email: 'bhumi.agrawal_cs26@gla.ac.in',
              role: 'student',
            };
      return {
        ...prev,
        user: nextUser,
        savedNoteIds: deriveSavedIdsForUser(prev.bookmarks, nextUser.id, nextUser.email),
      };
    });
  }, []);

  const signInUser = useCallback((profile: Partial<UserProfile>) => {
    setState((prev) => {
      const role: UserRole = profile.role || prev.user.role;
      const email = profile.email || prev.user.email;
      const nextId = profile.id || makeUserIdFromEmail(email, role);
      const nextUser: UserProfile = {
        ...prev.user,
        ...profile,
        id: nextId,
        role,
      };
      return {
        ...prev,
        user: nextUser,
        savedNoteIds: deriveSavedIdsForUser(prev.bookmarks, nextId, email),
      };
    });
  }, []);

  const logout = useCallback(() => {
    setCurrentPage('login');
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/login');
      if (window.scrollY > 0) {
        window.scrollTo(0, 0);
      }
    }
  }, []);

  const cacheStudyAid = useCallback(
    (noteId: string, mode: StudyAidMode, response: StudyAidResponse) => {
      setAiCache((prev) => ({
        ...prev,
        [noteId]: {
          ...(prev[noteId] || {}),
          [mode]: response,
        },
      }));
    },
    []
  );

  const contextValue = useMemo<NoteNestContextValue>(
    () => ({
      state,
      currentPage,
      moderatorTab,
      setModeratorTab,
      selectedNoteId,
      uploadPrefill,
      browsePrefill,
      browseFilters,
      setBrowseFilters,
      resetBrowseFilters,
      aiCache,
      toasts,
      showToast,
      dismissToast,
      navigate,
      openNoteDetails,
      toggleSaveNote,
      incrementDownloadCount,
      submitNoteUpload,
      updateNoteMetadata,
      resubmitNote,
      deleteContribution,
      reportNote,
      approveNote,
      rejectNote,
      dismissReport,
      fixReportUnitTag,
      unpublishReportedNote,
      addSemester,
      renameSemester,
      deleteSemester,
      addSubject,
      updateSubject,
      associateSubjectSemester,
      deleteSubject,
      addUnit,
      updateUnit,
      deleteUnit,
      updateCurriculumDirect,
      markNotificationsRead,
      setRole,
      signInUser,
      logout,
      cacheStudyAid,
    }),
    [
      state,
      currentPage,
      moderatorTab,
      selectedNoteId,
      uploadPrefill,
      browsePrefill,
      browseFilters,
      resetBrowseFilters,
      aiCache,
      toasts,
      showToast,
      dismissToast,
      navigate,
      openNoteDetails,
      toggleSaveNote,
      incrementDownloadCount,
      submitNoteUpload,
      updateNoteMetadata,
      resubmitNote,
      deleteContribution,
      reportNote,
      approveNote,
      rejectNote,
      dismissReport,
      fixReportUnitTag,
      unpublishReportedNote,
      addSemester,
      renameSemester,
      deleteSemester,
      addSubject,
      updateSubject,
      associateSubjectSemester,
      deleteSubject,
      addUnit,
      updateUnit,
      deleteUnit,
      updateCurriculumDirect,
      markNotificationsRead,
      setRole,
      signInUser,
      logout,
      cacheStudyAid,
    ]
  );

  return <NoteNestContext.Provider value={contextValue}>{children}</NoteNestContext.Provider>;
}

export function useNoteNest() {
  const ctx = useContext(NoteNestContext);
  if (!ctx) throw new Error('useNoteNest must be used within NoteNestProvider');
  return ctx;
}
