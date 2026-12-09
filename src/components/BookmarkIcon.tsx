import { motion, useReducedMotion } from 'motion/react';

export function BookmarkIcon({
  saved,
  size = 18,
}: {
  saved: boolean;
  size?: number;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.span
      key={saved ? 'saved' : 'unsaved'}
      initial={prefersReduced ? false : { scale: 0.78 }}
      animate={prefersReduced ? { opacity: 1 } : { scale: [0.78, 1.2, 1] }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={`material-symbols-outlined ${saved ? 'filled' : ''}`}
      style={{ fontSize: `${size}px` }}
      aria-hidden="true"
    >
      {saved ? 'bookmark' : 'bookmark_border'}
    </motion.span>
  );
}
