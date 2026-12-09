import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import React, { useState } from 'react';
import { useNoteNest } from '../context/NoteNestContext';
import type { AppPage, ModeratorTab } from '../types';
import { LuminousAtmosphere } from './LuminousAtmosphere';

function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect
        x="2"
        y="3"
        width="24"
        height="22"
        rx="5"
        fill="#180A10"
        fillOpacity="0.65"
        stroke="#D98B78"
        strokeWidth="1.2"
      />
      <path
        d="M8 9.5C8 8.95 8.45 8.5 9 8.5H13.5V19.5H9C8.45 19.5 8 19.05 8 18.5V9.5Z"
        fill="#F5F0E7"
      />
      <path
        d="M14.5 8.5H19C19.55 8.5 20 8.95 20 9.5V18.5C20 19.05 19.55 19.5 19 19.5H14.5V8.5Z"
        fill="#FFB49A"
      />
    </svg>
  );
}

interface NavItemConfig {
  key: string;
  page: AppPage;
  label: string;
  icon: string;
  count?: number;
  modTab?: ModeratorTab;
}

interface NavGroupConfig {
  title: string;
  items: NavItemConfig[];
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    state,
    currentPage,
    moderatorTab,
    navigate,
    logout,
  } = useNoteNest();
  const [mobileOpen, setMobileOpen] = useState(false);
  const prefersReduced = useReducedMotion();

  const isClassRep = state.user.role === 'moderator';
  const pendingCount = state.notes.filter((n) => n.status === 'pending').length;
  const reportsCount = state.reports.length;
  const myPendingCount = state.notes.filter(
    (n) =>
      ((n.uploader_email &&
        n.uploader_email.toLowerCase() === state.user.email.toLowerCase()) ||
        n.uploader_id === state.user.id ||
        n.contributor === state.user.name) &&
      (n.status === 'pending' || n.status === 'rejected')
  ).length;

  const navGroups: NavGroupConfig[] = isClassRep
    ? [
        {
          title: 'CLASS REPRESENTATIVE',
          items: [
            {
              key: 'moderator-pending',
              page: 'moderator',
              modTab: 'pending',
              label: 'Review Queue',
              icon: 'admin_panel_settings',
              count: pendingCount,
            },
            {
              key: 'moderator-reports',
              page: 'moderator',
              modTab: 'reports',
              label: 'Reported Notes',
              icon: 'flag',
              count: reportsCount,
            },
            {
              key: 'manage',
              page: 'manage',
              label: 'Manage Subjects & Units',
              icon: 'tune',
            },
          ],
        },
      ]
    : [
        {
          title: 'STUDY',
          items: [
            { key: 'home', page: 'home', label: 'Home', icon: 'home' },
            { key: 'browse', page: 'browse', label: 'Browse Notes', icon: 'library_books' },
            {
              key: 'library',
              page: 'library',
              label: 'My Library',
              icon: 'bookmarks',
              count: state.savedNoteIds.length,
            },
            { key: 'coverage', page: 'coverage', label: 'Unit Coverage', icon: 'fact_check' },
          ],
        },
        {
          title: 'CONTRIBUTE',
          items: [
            { key: 'upload', page: 'upload', label: 'Upload Notes', icon: 'upload_file' },
            {
              key: 'contributions',
              page: 'contributions',
              label: 'My Contributions',
              icon: 'assignment_ind',
              count: myPendingCount,
            },
          ],
        },
        {
          title: 'AI TOOLS',
          items: [
            {
              key: 'ai-assistant',
              page: 'ai-assistant',
              label: 'AI Study Assistant',
              icon: 'auto_stories',
            },
          ],
        },
      ];

  const isItemActive = (item: NavItemConfig) => {
    if (item.page === 'moderator') {
      return currentPage === 'moderator' && moderatorTab === (item.modTab || 'pending');
    }
    if (item.page === 'browse' && currentPage === 'details') {
      return true;
    }
    return currentPage === item.page;
  };

  const handleNav = (item: NavItemConfig) => {
    setMobileOpen(false);
    navigate(item.page, item.modTab ? { moderatorTab: item.modTab } : undefined);
  };

  return (
    <div className="min-h-dvh overflow-x-clip flex flex-col md:flex-row md:pl-[268px] text-light-on-surface">
      {/* Persistent Deep Noir-to-Oxblood Sidebar (Desktop — Full 100dvh Viewport Height) */}
      <aside
        className="hidden md:flex md:fixed md:inset-y-0 md:left-0 md:w-[268px] md:h-dvh text-[#F5F0E7] flex-col justify-between overflow-hidden border-r border-[#D98B78]/22 shadow-[8px_0_32px_-16px_rgba(12,4,8,0.85)] z-30"
        style={{
          background:
            'linear-gradient(180deg, #130509 0%, #210911 56%, #34101B 100%)',
        }}
      >
        {/* Subtle bottom-left luminous peach wave trail */}
        <svg
          aria-hidden="true"
          viewBox="0 0 264 340"
          fill="none"
          className="pointer-events-none absolute bottom-0 left-0 w-full h-[340px] opacity-80"
        >
          <defs>
            <radialGradient id="sidebarCornerGlow" cx="15%" cy="88%" r="72%">
              <stop offset="0%" stopColor="#FFB49A" stopOpacity="0.34" />
              <stop offset="45%" stopColor="#A64652" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#1A070D" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="sidebarWaveStroke" x1="0" y1="120" x2="264" y2="335" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#D98B78" stopOpacity="0.06" />
              <stop offset="55%" stopColor="#FFB49A" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#FFE2D4" stopOpacity="0.85" />
            </linearGradient>
          </defs>
          <rect width="264" height="340" fill="url(#sidebarCornerGlow)" />
          <path
            d="M-10 135 C 72 190, 154 245, 246 342"
            stroke="url(#sidebarWaveStroke)"
            strokeWidth="1.6"
          />
          <path
            d="M-12 165 C 58 216, 134 268, 212 342"
            stroke="#FFB49A"
            strokeOpacity="0.28"
            strokeWidth="1"
          />
          <path
            d="M-12 195 C 42 238, 108 286, 174 342"
            stroke="#D98B78"
            strokeOpacity="0.18"
            strokeWidth="0.9"
          />
          <circle cx="152" cy="212" r="1.5" fill="#FFB49A" fillOpacity="0.7" />
          <circle cx="48" cy="252" r="1.2" fill="#FFE2D4" fillOpacity="0.6" />
        </svg>

        {/* Top Logo Header */}
        <div className="relative z-10 shrink-0 px-gutter-lg pt-gutter-lg pb-0">
          <button
            type="button"
            onClick={() => navigate(isClassRep ? 'moderator' : 'home')}
            className="w-full text-left flex items-center gap-gutter-sm pb-gutter-md border-b border-[#F5F0E7]/10 rounded focus-visible:outline-2 focus-visible:outline-[#FFB49A]"
          >
            <BrandMark size={34} />
            <div className="flex flex-col">
              <span className="font-headline text-headline-sm text-[#F5F0E7] leading-none tracking-tight">
                NoteNest
              </span>
              <span className="font-body text-[11px] italic mt-1 text-[#FFB49A]/85">
                {isClassRep ? 'Class Rep Portal' : 'Find it. Trust it. Learn it.'}
              </span>
            </div>
          </button>
        </div>

        {/* Scrollable Grouped Navigation (stable scrollbar gutter, smooth indicator) */}
        <div
          className="relative z-10 flex-1 min-h-0 overflow-y-auto px-gutter-md py-gutter-md flex flex-col gap-gutter-md"
          style={{ scrollbarGutter: 'stable' }}
        >
          <LayoutGroup id="notenest-sidebar-nav">
            <nav aria-label="NoteNest navigation" className="flex flex-col gap-gutter-md">
              {navGroups.map((group) => (
                <div key={group.title} className="flex flex-col gap-1">
                  <span className="px-gutter-sm font-mono text-[10px] tracking-[0.14em] uppercase text-[#FFB49A]/70">
                    {group.title}
                  </span>
                  <div className="flex flex-col gap-0.5">
                    {group.items.map((item) => {
                      const active = isItemActive(item);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleNav(item)}
                          aria-current={active ? 'page' : undefined}
                          className={`relative btn-interactive w-full text-left flex items-center justify-between gap-gutter-xs px-gutter-sm py-2 rounded font-label text-label-md whitespace-nowrap ${
                            active
                              ? 'text-[#F5F0E7]'
                              : 'text-[#F5F0E7]/78 hover:text-[#F5F0E7] hover:bg-[#F5F0E7]/7'
                          }`}
                        >
                          {active && (
                            <>
                              <motion.span
                                layoutId="sidebar-active-bg"
                                transition={{
                                  duration: prefersReduced ? 0.08 : 0.2,
                                  ease: [0.22, 1, 0.36, 1],
                                }}
                                className="absolute inset-0 rounded-lg border border-[#FFB49A]/30 shadow-[inset_4px_0_18px_-4px_rgba(255,180,154,0.52),0_4px_18px_-6px_rgba(217,139,120,0.42)] pointer-events-none"
                                style={{
                                  background:
                                    'linear-gradient(90deg, rgba(255, 180, 154, 0.30) 0%, rgba(154, 58, 76, 0.26) 55%, rgba(44, 14, 22, 0.14) 100%)',
                                }}
                                aria-hidden="true"
                              />
                              <motion.span
                                layoutId="sidebar-active-edge"
                                transition={{
                                  duration: prefersReduced ? 0.08 : 0.22,
                                  ease: [0.22, 1, 0.36, 1],
                                }}
                                className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[#FFE2D4] shadow-[0_0_10px_rgba(255,180,154,0.95)] pointer-events-none"
                                aria-hidden="true"
                              />
                            </>
                          )}
                          <span className="relative z-10 flex items-center gap-gutter-sm min-w-0">
                            <span
                              className={`material-symbols-outlined text-[18px] shrink-0 transition-colors duration-150 ${
                                active ? 'text-[#FFB49A]' : 'text-[#F5F0E7]/72'
                              }`}
                              aria-hidden="true"
                            >
                              {item.icon}
                            </span>
                            <span className="truncate">
                              {item.label}
                              {item.page === 'browse' && currentPage === 'details' ? ' · Details' : ''}
                            </span>
                          </span>
                          {typeof item.count === 'number' && item.count > 0 && (
                            <span
                              className={`relative z-10 font-mono text-[11px] px-1.5 py-0.5 rounded tabular-nums shrink-0 font-semibold ${
                                active
                                  ? 'bg-[#FFB49A] text-[#180A10]'
                                  : 'bg-[#F5F0E7]/14 text-[#FFE2D4]'
                              }`}
                            >
                              {item.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </LayoutGroup>
        </div>

        {/* Sidebar Footer: Active User Profile Anchored at Bottom */}
        <div className="relative z-10 shrink-0 mt-auto p-gutter-md pt-gutter-xs">
          <div className="rounded-lg border border-[#D98B78]/25 bg-[#18070D]/75 p-gutter-sm flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] tracking-wide uppercase text-[#FFB49A]/90">
                {isClassRep ? 'Class Rep' : 'Student'}
              </span>
              <span className="font-mono text-[10px] text-[#F5F0E7]/55 truncate max-w-[140px]">
                {state.user.email}
              </span>
            </div>
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <div
                  className="w-9 h-9 rounded-full bg-gradient-to-br from-[#F3D1BE] to-[#C88672] text-[#180A10] flex items-center justify-center font-label text-label-md font-semibold shrink-0"
                  aria-hidden="true"
                >
                  {state.user.initials}
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-md text-[#F5F0E7] leading-tight truncate">
                    {state.user.name}
                  </span>
                  <span className="font-label text-label-sm text-[#F5F0E7]/70 leading-tight truncate">
                    {state.user.department}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                aria-label="Log out"
                title="Log out"
                className="inline-flex items-center justify-center w-8 h-8 rounded text-[#F5F0E7]/70 hover:text-[#FFB49A] hover:bg-[#F5F0E7]/10 transition-colors duration-150 shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  logout
                </span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Burgundy Header (< 768px) */}
      <header className="md:hidden sticky top-0 z-30 bg-gradient-to-r from-[#130509] to-[#2B0D16] text-[#F5F0E7] border-b border-[#D98B78]/25">
        <div className="px-gutter-md h-14 flex items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => navigate(isClassRep ? 'moderator' : 'home')}
            className="flex items-center gap-gutter-sm rounded"
          >
            <BrandMark size={26} />
            <span className="font-headline text-title-md text-[#F5F0E7] leading-none">
              {isClassRep ? 'NoteNest · Class Rep' : 'NoteNest'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex items-center justify-center w-10 h-10 rounded border border-[#D98B78]/40 text-[#F5F0E7]"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              {mobileOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>
        <AnimatePresence>
          {mobileOpen && (
            <motion.nav
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Mobile navigation"
              className="border-t border-[#F5F0E7]/12 bg-[#180A10] px-gutter-md py-gutter-md flex flex-col gap-gutter-md max-h-[80dvh] overflow-y-auto"
            >
              {navGroups.map((group) => (
                <div key={group.title} className="flex flex-col gap-1">
                  <span className="px-gutter-sm font-mono text-[10px] tracking-widest uppercase text-[#FFB49A]/75">
                    {group.title}
                  </span>
                  {group.items.map((item) => {
                    const active = isItemActive(item);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleNav(item)}
                        aria-current={active ? 'page' : undefined}
                        className={`btn-interactive text-left px-gutter-md min-h-[42px] rounded font-label text-label-md flex items-center justify-between ${
                          active
                            ? 'bg-[#F5F0E7]/12 text-[#F5F0E7] border border-[#FFB49A]/35'
                            : 'text-[#F5F0E7]/80'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            {item.icon}
                          </span>
                          <span>{item.label}</span>
                        </span>
                        {typeof item.count === 'number' && item.count > 0 && (
                          <span className="font-mono text-mono-sm px-1.5 py-0.5 rounded bg-[#FFB49A] text-[#180A10] font-semibold">
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  logout();
                }}
                className="btn-interactive text-left px-gutter-md min-h-[44px] flex items-center gap-2 rounded text-[#F5F0E7]/85 font-label text-label-md border-t border-[#F5F0E7]/12 pt-2"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  logout
                </span>
                <span>Log out</span>
              </button>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content over Global Luminous Atmosphere */}
      <div className="flex-1 min-w-0 min-h-dvh flex flex-col relative">
        <LuminousAtmosphere variant="workspace" />
        {children}
      </div>
    </div>
  );
}
