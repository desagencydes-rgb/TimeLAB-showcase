import { cn } from '../cn';

const tones = ['bg-pri', 'bg-ok', 'bg-cm', 'bg-tp', 'bg-rat', 'bg-td'] as const;

export function initials(name: string): string {
  const parts = name
    .replace(/^(pr|dr|m|mme)\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? parts[parts.length - 1]![0] : '';
  return (first + (last ?? '')).toUpperCase();
}

/** Initials on a colour picked from the name, so a person keeps the same colour everywhere. */
export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white',
        size === 'md' ? 'h-9 w-9 text-small' : 'h-7 w-7 text-[10.5px]',
        tones[h % tones.length],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
