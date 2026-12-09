import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React from 'react';
import { useNoteNest } from '../context/NoteNestContext';

export function ToastViewport() {
  const { toasts, dismissToast } = useNoteNest();
  const prefersReduced = useReducedMotion();

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-gutter-xs max-w-sm w-[calc(100vw-2rem)] sm:w-auto pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const toneStyles =
            t.tone === 'error'
              ? 'bg-light-error-container text-light-on-error-container border-light-error/30'
              : t.tone === 'warning'
              ? 'bg-warning-container text-on-warning-container border-warning/30'
              : t.tone === 'info'
              ? 'bg-[#FCF9F2] text-[#252322] border-[#D98B78]/60'
              : 'bg-success-container text-on-success-container border-success/30';
          const iconName =
            t.tone === 'error'
              ? 'error'
              : t.tone === 'warning'
              ? 'info'
              : t.tone === 'info'
              ? 'bookmark'
              : 'check_circle';

          return (
            <motion.div
              key={t.id}
              layout
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              role="status"
              className={`pointer-events-auto border rounded-md px-gutter-md py-gutter-sm shadow-lg flex items-center justify-between gap-gutter-sm ${toneStyles}`}
            >
              <div className="flex items-center gap-gutter-xs min-w-0">
                <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                  {iconName}
                </span>
                <span className="font-label text-label-md">{t.message}</span>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="btn-interactive opacity-70 hover:opacity-100 inline-flex items-center justify-center shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  close
                </span>
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
