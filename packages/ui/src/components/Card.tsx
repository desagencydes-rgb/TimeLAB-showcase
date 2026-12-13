import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-card border border-line bg-panel p-4 shadow-card md:p-5', className)}
      {...props}
    />
  );
}

/** Heading row of a card: title, optional status chips, optional actions on the end side. */
export function CardHeader({
  title,
  meta,
  actions,
  className,
}: {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-3 flex flex-wrap items-center gap-2', className)}>
      <h2 className="text-title font-display">{title}</h2>
      {meta}
      {actions && <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** What to show when a list is empty: what this is, and the next step. */
export function EmptyState({
  title,
  children,
  action,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2 rounded-card border border-dashed border-line px-6 py-10 text-center',
        className,
      )}
    >
      <p className="text-heading text-ink">{title}</p>
      {children && <div className="max-w-md text-body text-sub">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
