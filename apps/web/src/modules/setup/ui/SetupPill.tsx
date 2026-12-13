'use client';
// The setup guide outside its page. Small in a corner while the administrator works; on hover or
// keyboard focus it opens into the guide's list; a click goes back to the guide (/). Shown only
// while setup is not complete (the layout decides), never on the guide page itself.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn, focusRing } from '@timelab/ui';
import type { SetupStep } from '../checklist';

export function SetupPill({ steps }: { steps: Pick<SetupStep, 'key' | 'done' | 'note'>[] }) {
  const t = useTranslations('setup');
  const pathname = usePathname();
  if (pathname === '/') return null;
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  if (!next) return null;

  return (
    <Link
      href="/"
      data-testid="setup-pill"
      aria-label={t('pill.label', {
        done,
        total: steps.length,
        next: t(`steps.${next.key}.title`),
      })}
      className={cn(
        'group fixed bottom-20 end-4 z-30 block w-max max-w-[calc(100vw-2rem)] rounded-card border border-line bg-panel shadow-card hover:border-pri md:bottom-6 md:end-6',
        focusRing,
      )}
    >
      <span aria-hidden className="flex items-center gap-2.5 px-3 py-2">
        <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-pri px-1.5 text-small font-semibold tabular-nums text-white">
          {done}/{steps.length}
        </span>
        <span className="min-w-0">
          <span className="block text-small font-semibold">{t('pill.title')}</span>
          <span className="block max-w-[14rem] truncate text-small text-sub group-hover:hidden group-focus-visible:hidden">
            {next.note === 'noneActive' ? t('notes.noneActiveShort') : t(`steps.${next.key}.title`)}
          </span>
        </span>
      </span>
      {/* The list: closed by default, opened on hover or keyboard focus. */}
      <span
        aria-hidden
        className="grid grid-rows-[0fr] group-hover:grid-rows-[1fr] group-focus-visible:grid-rows-[1fr] motion-safe:transition-[grid-template-rows] motion-safe:duration-200"
      >
        <span className="overflow-hidden">
          <ol className="w-80 max-w-full space-y-1 border-t border-line px-3 py-2">
            {steps.map((s, i) => {
              const current = s.key === next.key;
              return (
                <li
                  key={s.key}
                  className={cn(
                    'flex items-center gap-2 rounded-ctl px-1.5 py-1 text-small',
                    current && 'bg-pri-50 font-semibold',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                      s.done
                        ? 'bg-ok text-white'
                        : current
                          ? 'bg-pri text-white'
                          : 'bg-panel2 text-sub',
                    )}
                  >
                    {s.done ? '✓' : i + 1}
                  </span>
                  <span className={cn('min-w-0 flex-1', s.done && 'text-sub')}>
                    {t(`steps.${s.key}.title`)}
                  </span>
                </li>
              );
            })}
          </ol>
          <span className="block border-t border-line px-3 py-2 text-small font-semibold text-pri">
            {t('pill.open')} →
          </span>
        </span>
      </span>
    </Link>
  );
}
