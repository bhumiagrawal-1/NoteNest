import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';

export interface SearchableOption {
  value: string;
  label: string;
  meta?: string;
}

interface SearchableSelectProps {
  id?: string;
  value: string;
  options: SearchableOption[];
  placeholder?: string;
  emptyText?: string;
  includeAllOption?: { value: string; label: string };
  onChange: (value: string) => void;
  onAddNew?: (query: string) => void;
  addNewLabel?: string;
  ariaLabel?: string;
  className?: string;
}

export function SearchableSelect({
  id,
  value,
  options,
  placeholder = 'Search or select…',
  emptyText = 'No matching options found.',
  includeAllOption,
  onChange,
  onAddNew,
  addNewLabel = 'Add new',
  ariaLabel,
  className = '',
}: SearchableSelectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const prefersReduced = useReducedMotion();

  const selectedLabel =
    includeAllOption && value === includeAllOption.value
      ? includeAllOption.label
      : options.find((o) => o.value === value)?.label || value;

  const [query, setQuery] = useState(selectedLabel);

  useEffect(() => {
    setQuery(selectedLabel);
  }, [selectedLabel]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(selectedLabel);
      }
    };
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [selectedLabel]);

  const normalized = open && query !== selectedLabel ? query.trim().toLowerCase() : '';
  const filtered = options.filter(
    (o) =>
      !normalized ||
      o.label.toLowerCase().includes(normalized) ||
      (o.meta && o.meta.toLowerCase().includes(normalized))
  );

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <input
        id={id}
        type="text"
        autoComplete="off"
        aria-label={ariaLabel}
        aria-expanded={open}
        value={query}
        placeholder={placeholder}
        onFocus={() => {
          setOpen(true);
          if (includeAllOption && value === includeAllOption.value) {
            setQuery('');
          }
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        className="w-full px-gutter-md py-gutter-sm pr-9 rounded luminous-input text-body-md text-[#252322]"
      />
      <span
        className={`material-symbols-outlined text-[18px] text-[#57524C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none transition-transform duration-150 ${
          open ? 'rotate-180' : ''
        }`}
        aria-hidden="true"
      >
        expand_more
      </span>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -3 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            role="listbox"
            className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-[#FCF9F2] border border-[#D98B78]/45 rounded-md shadow-[0_14px_34px_-14px_rgba(81,29,43,0.28)] z-30 py-1 origin-top"
          >
          {includeAllOption && (
            <button
              type="button"
              onClick={() => {
                onChange(includeAllOption.value);
                setQuery(includeAllOption.label);
                setOpen(false);
              }}
              className={`w-full text-left px-gutter-md py-gutter-xs hover:bg-light-surface-container-low font-body text-body-sm ${
                value === includeAllOption.value
                  ? 'text-light-primary font-medium bg-light-surface-container-low'
                  : 'text-light-on-surface'
              }`}
            >
              {includeAllOption.label}
            </button>
          )}
          {filtered.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setQuery(opt.label);
                setOpen(false);
              }}
              className={`w-full text-left px-gutter-md py-gutter-xs hover:bg-light-surface-container-low flex items-center justify-between gap-gutter-sm font-body text-body-sm ${
                value === opt.value
                  ? 'text-light-primary font-medium bg-light-surface-container-low'
                  : 'text-light-on-surface'
              }`}
            >
              <span className="truncate">{opt.label}</span>
              {opt.meta && (
                <span className="font-mono text-mono-sm text-light-on-surface-variant shrink-0">
                  {opt.meta}
                </span>
              )}
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="px-gutter-md py-gutter-xs font-body text-body-sm text-light-on-surface-variant">
              {emptyText}
            </div>
          )}
          {onAddNew && (
            <button
              type="button"
              onClick={() => {
                const draft = query === selectedLabel ? '' : query.trim();
                setOpen(false);
                onAddNew(draft);
              }}
              className="w-full text-left px-gutter-md py-gutter-xs border-t border-light-outline-variant text-light-primary hover:bg-light-surface-container-low font-label text-label-md flex items-center gap-gutter-xs"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                add
              </span>
              <span>
                {addNewLabel}
                {query.trim() && query !== selectedLabel ? `: "${query.trim()}"` : ''}
              </span>
            </button>
          )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
