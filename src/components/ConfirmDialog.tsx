import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="confirm-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="fixed inset-0 z-50 bg-[#180A10]/55 backdrop-blur-[1px] flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) onCancel();
          }}
        >
          <motion.div
            key="confirm-card"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="bg-[#FCF9F2] border border-[#D9D0C3] border-t-2 border-t-[#D98B78] rounded-lg max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <div className="flex items-start gap-gutter-sm">
              <span
                className={`material-symbols-outlined text-[22px] shrink-0 mt-0.5 ${
                  tone === 'danger' ? 'text-light-error' : 'text-[#511D2B]'
                }`}
                aria-hidden="true"
              >
                {tone === 'danger' ? 'warning' : 'help'}
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <h2 id="confirm-dialog-title" className="font-title text-title-lg text-[#252322]">
                  {title}
                </h2>
                <p className="font-body text-body-md text-[#57524C]">{message}</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
                className="btn-interactive px-gutter-md py-gutter-xs min-h-[40px] rounded border border-[#D9D0C3] bg-[#FCF9F2] text-[#252322] hover:border-[#D98B78] font-label text-label-md disabled:opacity-50"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onConfirm}
                className={`btn-interactive px-gutter-md py-gutter-xs min-h-[40px] rounded font-label text-label-md disabled:opacity-50 ${
                  tone === 'danger'
                    ? 'bg-light-error text-light-on-error hover:opacity-90'
                    : 'bg-[#511D2B] text-[#F5F0E7] hover:bg-[#6E3543]'
                }`}
              >
                {busy ? 'Processing…' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
