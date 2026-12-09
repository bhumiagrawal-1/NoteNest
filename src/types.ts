export type AppPage =
  | 'home'
  | 'browse'
  | 'upload'
  | 'details'
  | 'library'
  | 'coverage'
  | 'contributions'
  | 'ai-assistant'
  | 'login'
  | 'moderator'
  | 'manage';

export type ModeratorTab = 'pending' | 'reports';

export type UserRole = 'student' | 'moderator';

export interface UserProfile {
  id: string;
  name: string;
  initials: string;
  department: string;
  email: string;
  role: UserRole;
}

export interface UnitItem {
  num: string;
  name: string;
}

export interface SubjectItem {
  id: string;
  name: string;
  code: string;
  category: string;
  semesters: string[];
  units: Record<string, UnitItem[]>;
}

export interface CurriculumState {
  semesters: string[];
  subjects: SubjectItem[];
}

export interface NotePageContent {
  sectionTag: string;
  heading: string;
  body: string;
  codeOrFormula?: string;
  subheading?: string;
  subBody?: string;
}

export type StudyAidMode = 'summary' | 'explain' | 'definitions' | 'questions';

export interface StudyAidSummaryResult {
  heading: string;
  bullets: Array<{ term: string; detail: string }>;
}

export interface StudyAidExplainResult {
  heading: string;
  analogy: string;
  paragraphs: string[];
}

export interface StudyAidDefinitionsResult {
  heading: string;
  items: Array<{ term: string; definition: string }>;
}

export interface StudyAidQuestionsResult {
  heading: string;
  questions: Array<{ marks: string; prompt: string; hint: string }>;
}

export type StudyAidResponse =
  | { mode: 'summary'; result: StudyAidSummaryResult }
  | { mode: 'explain'; result: StudyAidExplainResult }
  | { mode: 'definitions'; result: StudyAidDefinitionsResult }
  | { mode: 'questions'; result: StudyAidQuestionsResult };

export interface NoteItem {
  id: string;
  uploader_id: string;
  uploader_email?: string;
  title: string;
  description: string;
  subject: string;
  semester: string;
  unit: string;
  fileType: 'PDF' | 'Slides';
  filename: string;
  file_url?: string;
  storage_path: string;
  pages: number;
  size: string;
  date: string;
  timestamp: number;
  contributor: string;
  dept: string;
  savesCount: number;
  downloads_count?: number;
  status: 'approved' | 'pending' | 'rejected' | 'unpublished';
  rejectionReason?: string;
  tags: string[];
  snippet: string;
  pagesContent: NotePageContent[];
  rawPdfText?: string;
  hasReadableText?: boolean;
}

export interface BookmarkRecord {
  user_id: string;
  user_email?: string;
  note_id: string;
  createdAt?: number;
}

export interface ReportItem {
  id: string;
  user_id: string;
  reporter_email?: string;
  note_id: string;
  noteId: string;
  noteTitle: string;
  subject: string;
  unit: string;
  reason: string;
  status?: 'open' | 'resolved' | 'dismissed';
  reportedAt: string;
}

export interface NotificationItem {
  id: string;
  message: string;
  timeAgo: string;
  read: boolean;
}

export interface RecentViewItem {
  noteId: string;
  viewedAtLabel: string;
}

export interface UploadPrefill {
  subject?: string;
  semester?: string;
  unit?: string;
}

export interface BrowsePrefill {
  query?: string;
  subject?: string;
  semester?: string;
  unit?: string;
}

export interface BrowseFiltersState {
  query: string;
  subject: string;
  semester: string;
  unit: string;
  fileType: 'all' | 'PDF' | 'Slides';
  sortBy: 'recent' | 'saved' | 'relevance';
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

export interface NoteNestWorkspaceState {
  curriculum: CurriculumState;
  notes: NoteItem[];
  bookmarks: BookmarkRecord[];
  savedNoteIds: string[];
  recentViews: RecentViewItem[];
  reports: ReportItem[];
  notifications: NotificationItem[];
  user: UserProfile;
}
