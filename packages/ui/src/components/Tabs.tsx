import type { ReactNode } from 'react';
import { cn } from '../cn';
import { focusRing } from './Button';

export type TabItem = { href: string; label: ReactNode; active?: boolean; count?: number };

/**
 * Tabs as links (u03: Waiting for me / All open / Decided), so the selected tab lives in the URL
 * and works without JavaScript. Pass `label` for the screen-reader name of the list.
 */
export function Tabs({
  items,
  label,
  className,
}: {
  items: TabItem[];
  label: string;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn('flex gap-1 overflow-x-auto border-b border-line', className)}
    >
      {items.map((t) => (
        <a
          key={t.href}
          href={t.href}
          aria-current={t.active ? 'page' : undefined}
          className={cn(
            '-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-heading transition-colors',
            t.active ? 'border-pri text-pri' : 'border-transparent text-sub hover:text-ink',
            focusRing,
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="ms-1 tabular-nums">({t.count})</span>}
        </a>
      ))}
    </nav>
  );
}
