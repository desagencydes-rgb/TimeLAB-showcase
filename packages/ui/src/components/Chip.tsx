import type { HTMLAttributes } from 'react';
import { cn } from '../cn';

// Chips carry a status; tags carry a session type (u00). Colour is never the only signal:
// the text says it too.
const chip = {
  neutral: 'border border-line bg-panel text-sub',
  ok: 'bg-ok-50 text-ok',
  warn: 'bg-warn-50 text-warn',
  bad: 'bg-bad-50 text-bad',
  pri: 'bg-pri-50 text-pri',
} as const;
const tag = {
  cm: 'bg-cm-50 text-cm',
  td: 'bg-td-50 text-td',
  tp: 'bg-tp-50 text-tp',
  rat: 'bg-rat-50 text-rat',
  remote: 'border border-dashed border-mute text-sub',
} as const;

export type ChipTone = keyof typeof chip;
export type TagType = keyof typeof tag;

export function Chip({
  tone = 'pri',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: ChipTone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-small font-semibold',
        chip[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Tag({
  type,
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { type: TagType }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-1.5 py-0.5 text-[10.5px] font-bold uppercase leading-4 tracking-wide',
        tag[type],
        className,
      )}
      {...props}
    />
  );
}
