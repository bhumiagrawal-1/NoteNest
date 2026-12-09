/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MotionConfig } from 'motion/react';
import { AppShell } from './components/AppShell';
import { ToastViewport } from './components/ToastViewport';
import { NoteNestProvider, useNoteNest } from './context/NoteNestContext';
import { AIAssistantPage } from './pages/AIAssistantPage';
import { BrowseNotesPage } from './pages/BrowseNotesPage';
import { HomeDashboardPage } from './pages/HomeDashboardPage';
import { LoginSignUpPage } from './pages/LoginSignUpPage';
import { ManageSubjectsUnitsPage } from './pages/ManageSubjectsUnitsPage';
import { ModeratorReviewPage } from './pages/ModeratorReviewPage';
import { MyContributionsPage } from './pages/MyContributionsPage';
import { MyLibraryPage } from './pages/MyLibraryPage';
import { NoteDetailsPage } from './pages/NoteDetailsPage';
import { UnitCoveragePage } from './pages/UnitCoveragePage';
import { UploadNotesPage } from './pages/UploadNotesPage';

function NoteNestRouter() {
  const { currentPage, state } = useNoteNest();
  const isModerator = state.user.role === 'moderator';

  const renderWorkspacePage = () => {
    if (isModerator) {
      switch (currentPage) {
        case 'manage':
          return <ManageSubjectsUnitsPage />;
        case 'moderator':
        default:
          return <ModeratorReviewPage />;
      }
    }

    switch (currentPage) {
      case 'home':
        return <HomeDashboardPage />;
      case 'browse':
        return <BrowseNotesPage />;
      case 'upload':
        return <UploadNotesPage />;
      case 'details':
        return <NoteDetailsPage />;
      case 'library':
        return <MyLibraryPage />;
      case 'coverage':
        return <UnitCoveragePage />;
      case 'contributions':
        return <MyContributionsPage />;
      case 'ai-assistant':
        return <AIAssistantPage />;
      case 'moderator':
      case 'manage':
      default:
        return <HomeDashboardPage />;
    }
  };

  if (currentPage === 'login') {
    return (
      <div key="login" className="page-enter-transition min-h-screen">
        <LoginSignUpPage />
      </div>
    );
  }

  return (
    <AppShell>
      <div key={currentPage} className="page-enter-transition flex-1 min-w-0 flex flex-col">
        {renderWorkspacePage()}
      </div>
    </AppShell>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <NoteNestProvider>
        <NoteNestRouter />
        <ToastViewport />
      </NoteNestProvider>
    </MotionConfig>
  );
}
