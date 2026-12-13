import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../cn';

// Variants as in board u00 (D1-M3-01). Owner: M3. Props are stable: variant, size.
//   pri: main action (Submit for approval) · default: secondary (Check rules)
//   ai: assistant actions, with the ✦ glyph · ok: Approve · bad: Reject (red text, quiet)
const variants = {
  default: 'bg-panel text-ink border border-line hover:bg-panel2',
  pri: 'bg-pri text-white hover:bg-pri-600',
  ai: 'bg-ai-50 text-ai border border-[color:var(--ai-line)] hover:bg-pri-100',
  ok: 'bg-ok text-white hover:opacity-90',
  bad: 'bg-panel text-bad border border-line hover:bg-bad-50',
} as const;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  size?: 'md' | 'sm';
};

/** Focus ring shared by every control (u00: "focus rings on every control"). */
export const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pri focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]';

export function buttonClass(variant: keyof typeof variants = 'default', size: 'md' | 'sm' = 'md') {
  return cn(
    'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-ctl font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50',
    // 40 px touch targets on phones, as in u00 (Accessible).
    size === 'md' ? 'h-10 px-3.5 text-body md:h-9' : 'h-8 px-2.5 text-small md:h-7',
    variants[variant],
    focusRing,
  );
}

export function Button({
  variant = 'default',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return <button type={type} className={cn(buttonClass(variant, size), className)} {...props} />;
}
