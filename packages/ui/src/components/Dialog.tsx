'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '../cn';
import { focusRing } from './Button';

/**
 * Modal dialog on the native <dialog> element: focus is trapped, Escape closes it, and the
 * page behind is inert, without a dependency. Controlled: `open` and `onClose`.
 * Mark the field to start on with `data-autofocus`.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  closeLabel,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** Accessible name of the × button, in the page's language. */
  closeLabel: string;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // Start on the field marked data-autofocus (React's autoFocus runs before showModal).
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // click on the backdrop
      }}
      aria-labelledby={titleId}
      className={cn(
        'm-auto w-[calc(100%-2rem)] max-w-lg rounded-card border border-line bg-panel p-0 text-ink shadow-card backdrop:bg-black/40',
        className,
      )}
    >
      {open && (
        <div className="p-5">
          <div className="mb-4 flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-title font-display">
                {title}
              </h2>
              {description && <p className="mt-1 text-body text-sub">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-ctl text-sub hover:bg-panel2',
                focusRing,
              )}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {children}
          {footer && <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
