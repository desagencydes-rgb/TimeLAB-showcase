import type {
  InputHTMLAttributes,
  LabelHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { cn } from '../cn';
import { focusRing } from './Button';

const control =
  'w-full rounded-ctl border border-line bg-panel px-3 text-body text-ink placeholder:text-mute focus:border-pri disabled:opacity-60 aria-[invalid=true]:border-bad';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, 'h-10 md:h-9', focusRing, className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(control, 'min-h-20 py-2', focusRing, className)} {...props} />;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(control, 'h-10 pe-8 md:h-9', focusRing, className)} {...props} />;
}

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label className={cn('mb-1 block text-small font-semibold text-sub', className)} {...props} />
  );
}

/**
 * Label + control + hint or error. Give the control `id={id}` and, when there is an error,
 * `aria-invalid` and `aria-describedby={`${id}-msg`}`.
 */
export function Field({
  id,
  label,
  hint,
  error,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {(error || hint) && (
        <p id={`${id}-msg`} className={cn('mt-1 text-small', error ? 'text-bad' : 'text-mute')}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
