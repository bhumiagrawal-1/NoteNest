import React, { useState } from 'react';
import { LuminousAtmosphere } from '../components/LuminousAtmosphere';
import { useNoteNest } from '../context/NoteNestContext';

export function LoginSignUpPage() {
  const { navigate, setRole, signInUser } = useNoteNest();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [moderatorMode, setModeratorMode] = useState(false);
  const [fullName, setFullName] = useState('');
  const [deptSem, setDeptSem] = useState('B.Tech CSE · Semester 1');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [authError, setAuthError] = useState('');

  const signInAsBhumi = () => {
    setRole('student');
    signInUser({
      id: 'student-bhumi',
      name: 'Bhumi Agrawal',
      initials: 'BA',
      department: 'B.Tech CSE · GLA University',
      email: 'bhumi.agrawal_cs26@gla.ac.in',
      role: 'student',
    });
    navigate('home', { roleOverride: 'student' });
  };

  const signInAsKavya = () => {
    setRole('moderator');
    signInUser({
      id: 'rep-kavya',
      name: 'Kavya Iyer',
      initials: 'KI',
      department: 'CSE Class Rep',
      email: 'kavya.iyer_cr@gla.ac.in',
      role: 'moderator',
    });
    navigate('moderator', { roleOverride: 'moderator', moderatorTab: 'pending' });
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.toLowerCase().endsWith('@gla.ac.in')) {
      setAuthError('Please enter a valid @gla.ac.in university email address.');
      return;
    }
    if (!password.trim()) {
      setAuthError('Please enter your password.');
      return;
    }
    if (!moderatorMode && mode === 'signup' && !fullName.trim()) {
      setAuthError('Please enter your full name to create an account.');
      return;
    }
    setAuthError('');

    if (moderatorMode) {
      setRole('moderator');
      if (cleanEmail.toLowerCase() === 'kavya.iyer_cr@gla.ac.in') {
        signInAsKavya();
      } else {
        const localPart = cleanEmail.split('@')[0] || 'class rep';
        const formattedName = localPart
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())
          .trim();
        const parts = formattedName.split(/\s+/);
        const initials = ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'CR';
        signInUser({
          name: formattedName || 'Kavya Iyer',
          initials,
          department: 'CSE Class Rep',
          email: cleanEmail,
          role: 'moderator',
        });
        navigate('moderator', { roleOverride: 'moderator', moderatorTab: 'pending' });
      }
      return;
    }

    setRole('student');
    if (mode === 'signup') {
      const name = fullName.trim();
      const parts = name.split(/\s+/);
      const initials = ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'ST';
      signInUser({
        name,
        initials,
        department: `${deptSem.split('·')[0].trim()} · GLA University`,
        email: cleanEmail,
        role: 'student',
      });
    } else if (cleanEmail.toLowerCase().includes('bhumi')) {
      signInUser({
        id: 'student-bhumi',
        name: 'Bhumi Agrawal',
        initials: 'BA',
        department: 'B.Tech CSE · GLA University',
        email: cleanEmail,
        role: 'student',
      });
    } else {
      const localPart = cleanEmail.split('@')[0] || 'student';
      const formattedName = localPart
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase())
        .trim();
      const parts = formattedName.split(/\s+/);
      const initials = ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'ST';
      signInUser({
        name: formattedName || 'Bhumi Agrawal',
        initials,
        department: 'B.Tech CSE · GLA University',
        email: cleanEmail,
        role: 'student',
      });
    }
    navigate('home', { roleOverride: 'student' });
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 text-light-on-surface">
      {/* Left Editorial Archive Panel */}
      <section
        aria-label="About NoteNest"
        className="relative overflow-hidden lg:col-span-5 text-[#F5F0E7] p-gutter-lg md:p-gutter-xl lg:p-section flex flex-col justify-between gap-gutter-xl border-b lg:border-b-0 lg:border-r border-[#D98B78]/35"
        style={{
          background:
            'linear-gradient(148deg, #511D2B 0%, #31101C 54%, #180A10 100%)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(255, 180, 154, 0.25) 0%, rgba(146, 86, 136, 0.14) 45%, rgba(24, 10, 16, 0) 74%)',
          }}
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 600 180"
          fill="none"
          className="pointer-events-none absolute bottom-12 left-0 w-full h-36 opacity-35"
        >
          <path
            d="M-20 120 C 120 40, 280 160, 620 55"
            stroke="#FFB49A"
            strokeOpacity="0.4"
            strokeWidth="1.2"
          />
          <path
            d="M-20 140 C 140 70, 320 170, 620 85"
            stroke="#D98B78"
            strokeOpacity="0.25"
            strokeWidth="1"
          />
        </svg>

        <div className="relative z-10 flex flex-col gap-gutter-xl">
          <div className="flex items-center gap-gutter-sm">
            <svg width="34" height="34" viewBox="0 0 28 28" fill="none" aria-hidden="true">
              <rect
                x="2"
                y="3"
                width="24"
                height="22"
                rx="4"
                fill="#FCF9F2"
                fillOpacity="0.12"
                stroke="#FFB49A"
                strokeWidth="1.2"
              />
              <path
                d="M8 9.5C8 8.95 8.45 8.5 9 8.5H13.5V19.5H9C8.45 19.5 8 19.05 8 18.5V9.5Z"
                fill="#FCF9F2"
              />
              <path
                d="M14.5 8.5H19C19.55 8.5 20 8.95 20 9.5V18.5C20 19.05 19.55 19.5 19 19.5H14.5V8.5Z"
                fill="#FFB49A"
              />
            </svg>
            <div className="flex flex-col">
              <span className="font-headline text-headline-sm text-[#F5F0E7] leading-none">
                NoteNest
              </span>
              <span className="font-mono text-mono-sm text-[#FFB49A] mt-1">ACADEMIC ARCHIVE</span>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-md max-w-md">
            <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-[#F5F0E7] text-balance">
              Find it. Trust it. Learn it.
            </h1>
            <p className="font-body text-body-lg text-[#F5F0E7]/85 text-pretty">
              A calm, peer-verified academic archive for university students. Discover lecture notes
              organized by subject, semester, and unit—and revise faster with structured AI study
              aids.
            </p>
          </div>

          <ul className="flex flex-col gap-gutter-md pt-gutter-md border-t border-[#F5F0E7]/15 max-w-md">
            <li className="flex items-start gap-gutter-sm">
              <span
                className="material-symbols-outlined text-[#FFB49A] text-[20px] shrink-0 mt-0.5"
                aria-hidden="true"
              >
                verified
              </span>
              <div className="flex flex-col">
                <span className="font-title text-title-sm text-[#F5F0E7]">
                  Reviewed by Class Representatives
                </span>
                <span className="font-body text-body-sm text-[#F5F0E7]/75">
                  Every PDF is checked for legibility and accurate unit tagging before publishing.
                </span>
              </div>
            </li>
            <li className="flex items-start gap-gutter-sm">
              <span
                className="material-symbols-outlined text-[#FFB49A] text-[20px] shrink-0 mt-0.5"
                aria-hidden="true"
              >
                auto_stories
              </span>
              <div className="flex flex-col">
                <span className="font-title text-title-sm text-[#F5F0E7]">
                  AI Study Assistant
                </span>
                <span className="font-body text-body-sm text-[#F5F0E7]/75">
                  Generate concise summaries, plain-language explanations, definitions, and exam
                  questions.
                </span>
              </div>
            </li>
            <li className="flex items-start gap-gutter-sm">
              <span
                className="material-symbols-outlined text-[#FFB49A] text-[20px] shrink-0 mt-0.5"
                aria-hidden="true"
              >
                find_in_page
              </span>
              <div className="flex flex-col">
                <span className="font-title text-title-sm text-[#F5F0E7]">
                  Unit Coverage &amp; Gap Finder
                </span>
                <span className="font-body text-body-sm text-[#F5F0E7]/75">
                  Spot missing syllabus units early and contribute notes where your batch needs them
                  most.
                </span>
              </div>
            </li>
          </ul>
        </div>

        <p className="relative z-10 font-body text-body-sm text-[#F5F0E7]/70">
          GLA University · Department of Computer Engineering &amp; Applications
        </p>
      </section>

      {/* Right Auth Card Panel over Global Luminous Atmosphere */}
      <main className="lg:col-span-7 relative overflow-hidden flex flex-col items-center justify-center p-gutter-md sm:p-gutter-xl">
        <LuminousAtmosphere variant="auth" />
        <div className="w-full max-w-md luminous-panel border-t-2 border-t-[#D98B78] rounded-xl p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg shadow-[0_22px_50px_-24px_rgba(81,29,43,0.30)]">
          <div className="flex flex-col gap-gutter-sm">
            {!moderatorMode ? (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 p-1 rounded bg-light-surface-container border border-light-outline-variant"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  onClick={() => {
                    setMode('signin');
                    setForgotSent(false);
                    setAuthError('');
                  }}
                  className={`py-gutter-xs rounded font-label text-label-lg transition-colors duration-state-change ${
                    mode === 'signin'
                      ? 'bg-light-surface-container-lowest text-light-on-surface'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => {
                    setMode('signup');
                    setForgotSent(false);
                    setAuthError('');
                  }}
                  className={`py-gutter-xs rounded font-label text-label-lg transition-colors duration-state-change ${
                    mode === 'signup'
                      ? 'bg-light-surface-container-lowest text-light-on-surface'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  Create Account
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="inline-flex items-center gap-1.5 px-gutter-sm py-1 rounded-full bg-[#511D2B] text-[#FFB49A] border border-[#D98B78]/45 font-label text-label-sm">
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    verified_user
                  </span>
                  <span>CR / Moderator Access</span>
                </span>
              </div>
            )}
            <div className="flex flex-col gap-gutter-xs pt-gutter-xs">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {moderatorMode
                  ? 'Class Representative / Moderator Sign In'
                  : mode === 'signup'
                  ? 'Create your student account'
                  : 'Welcome back'}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {moderatorMode
                  ? 'Sign in with your Class Representative credentials to review note submissions and manage syllabus units.'
                  : mode === 'signup'
                  ? 'Join your batch on NoteNest to save notes, use AI study aids, and share PDFs.'
                  : 'Sign in with your university credentials to access your notes and library.'}
              </p>
              <span className="inline-flex items-center gap-1 self-start px-2 py-0.5 rounded bg-[#EFE9DF] border border-[#D9D0C3] font-mono text-[11px] text-[#57524C]">
                Demo Auth · Local Browser &amp; Workspace Session
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (moderatorMode) {
                signInAsKavya();
              } else {
                signInAsBhumi();
              }
            }}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface hover:border-light-primary text-light-on-surface font-label text-label-lg transition-colors duration-state-change"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.5 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.57-5.17 3.57-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.29c-.24-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-gutter-sm">
            <div className="flex-1 h-px bg-light-outline-variant" />
            <span className="font-label text-label-sm text-light-on-surface-variant">
              or with university email
            </span>
            <div className="flex-1 h-px bg-light-outline-variant" />
          </div>

          <form onSubmit={handleAuthSubmit} noValidate className="flex flex-col gap-gutter-md">
            {!moderatorMode && mode === 'signup' && (
              <div className="flex flex-col gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Full Name</span>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Bhumi Agrawal"
                    className="w-full px-gutter-md py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    Department &amp; Semester
                  </span>
                  <select
                    value={deptSem}
                    onChange={(e) => setDeptSem(e.target.value)}
                    className="w-full px-gutter-sm py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
                  >
                    <option>B.Tech CSE · Semester 1</option>
                    <option>B.Tech CSE · Semester 2</option>
                    <option>B.Tech ECE · Semester 1</option>
                    <option>B.Tech Mathematics · Semester 1</option>
                  </select>
                </label>
              </div>
            )}

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                University Email (@gla.ac.in)
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  moderatorMode ? 'kavya.iyer_cr@gla.ac.in' : 'bhumi.agrawal_cs26@gla.ac.in'
                }
                className="w-full px-gutter-md py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
              />
            </label>

            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <label
                  htmlFor="auth-password"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Password
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => setForgotSent(true)}
                    className="font-label text-label-sm text-light-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-gutter-md pr-10 py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-gutter-sm text-light-on-surface-variant hover:text-light-on-surface inline-flex items-center justify-center w-7 h-7 rounded"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {forgotSent && (
              <div className="rounded bg-brass-container text-on-brass-container border border-brass/40 p-gutter-sm text-body-sm font-body">
                Password reset link sent to your university email. Check your inbox to continue.
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="rounded bg-light-error-container text-light-on-error-container p-gutter-sm text-body-sm font-body"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              className="btn-interactive w-full py-gutter-sm px-gutter-md rounded bg-gradient-to-r from-[#511D2B] to-[#3A121D] text-[#F5F0E7] border border-[#D98B78]/65 hover:border-[#FFB49A] font-label text-label-lg"
            >
              {moderatorMode
                ? 'Sign In to Moderator Portal'
                : mode === 'signup'
                ? 'Create Account'
                : 'Sign In to NoteNest'}
            </button>
          </form>

          {/* Test Credential Sign-In Button (Strictly Scoped to Current Portal) */}
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <div className="flex-1 h-px bg-light-outline-variant" />
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Test Credentials
              </span>
              <div className="flex-1 h-px bg-light-outline-variant" />
            </div>
            {!moderatorMode ? (
              <button
                type="button"
                onClick={signInAsBhumi}
                className="btn-interactive w-full inline-flex items-center justify-center gap-1.5 px-gutter-md py-gutter-xs rounded-full border border-[#D9D0C3] bg-[#F5F0E7]/85 text-[#252322] hover:border-[#D98B78] hover:text-[#511D2B] font-label text-label-sm whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px] text-[#511D2B]" aria-hidden="true">
                  school
                </span>
                <span>Sign in as Student — Bhumi Agrawal</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={signInAsKavya}
                className="btn-interactive w-full inline-flex items-center justify-center gap-1.5 px-gutter-md py-gutter-xs rounded-full border border-[#D98B78]/50 bg-[#511D2B]/10 text-[#511D2B] hover:bg-[#511D2B] hover:text-[#F5F0E7] font-label text-label-sm whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  admin_panel_settings
                </span>
                <span>Sign in as Class Rep — Kavya Iyer</span>
              </button>
            )}
          </div>

          <div className="pt-gutter-md border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
            {moderatorMode ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setModeratorMode(false);
                    setAuthError('');
                    setForgotSent(false);
                    setEmail('');
                    setPassword('');
                  }}
                  className="inline-flex items-center gap-gutter-xs font-label text-label-md text-light-primary hover:underline"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    arrow_back
                  </span>
                  <span>Back to Student Login</span>
                </button>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Class Representative Portal
                </span>
              </>
            ) : (
              <>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Class Representative or Moderator?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setModeratorMode(true);
                    setMode('signin');
                    setAuthError('');
                    setForgotSent(false);
                    setEmail('');
                    setPassword('');
                  }}
                  className="inline-flex items-center gap-gutter-xs font-label text-label-md text-light-primary hover:underline"
                >
                  <span>Class Representative Portal</span>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
