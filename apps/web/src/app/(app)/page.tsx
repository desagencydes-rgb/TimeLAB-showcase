// Home. Administrators get the welcome prompt: the setup checklist, computed from the database,
// until the school has published its first timetable; then the work waiting for them.
// Coordinators go to the builder; everyone else to their timetable.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Card, Chip, buttonClass, cn } from '@timelab/ui';
import { requireUser } from '@/modules/accounts';
import { nextStep } from '@/modules/setup/checklist';
import { adminCounters, loadSetup } from '@/modules/setup/load';

export default async function Home() {
  const user = await requireUser();
  const roles = new Set(user.roles.map((r) => r.role));
  const admin = roles.has('DIRECTION') || roles.has('ADMIN_ACTING');
  if (!admin) redirect(roles.has('COORDINATOR') ? '/builder' : '/timetable');

  const t = await getTranslations('setup');
  const [steps, counters] = await Promise.all([loadSetup(), adminCounters()]);
  const next = nextStep(steps);
  const done = steps.filter((s) => s.done).length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-display">{t('welcome', { name: user.name })}</h1>
        <p className="mt-1 max-w-2xl text-sub">{next ? t('intro') : t('introDone')}</p>
      </div>

      {(counters.accountRequests > 0 || counters.openRequests > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {counters.accountRequests > 0 && (
            <Link href="/admin/accounts" className="block">
              <Card className="hover:border-pri">
                <p className="text-display font-display tabular-nums">{counters.accountRequests}</p>
                <p className="text-sub">{t('counters.accounts')}</p>
              </Card>
            </Link>
          )}
          {counters.openRequests > 0 && (
            <Link href="/requests" className="block">
              <Card className="hover:border-pri">
                <p className="text-display font-display tabular-nums">{counters.openRequests}</p>
                <p className="text-sub">{t('counters.requests')}</p>
              </Card>
            </Link>
          )}
        </div>
      )}

      <Card className="space-y-4" data-testid="setup-checklist">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="min-w-0 flex-1 text-title">{t('title')}</h2>
          <Chip tone={next ? 'pri' : 'ok'}>{t('progress', { done, total: steps.length })}</Chip>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-panel2"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={done}
          aria-label={t('title')}
        >
          <div className="h-full bg-pri" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
        <ol className="space-y-2">
          {steps.map((s, i) => {
            const current = next?.key === s.key;
            return (
              <li
                key={s.key}
                data-done={s.done}
                className={cn(
                  'flex flex-wrap items-start gap-3 rounded-ctl border p-3',
                  current ? 'border-pri bg-pri-50' : 'border-line',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-small font-semibold',
                    s.done
                      ? 'bg-ok text-white'
                      : current
                        ? 'bg-pri text-white'
                        : 'bg-panel2 text-sub',
                  )}
                >
                  {s.done ? '✓' : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn('text-heading', s.done && 'text-sub')}>
                    {t(`steps.${s.key}.title`)}
                    <span className="sr-only"> · {s.done ? t('done') : t('todo')}</span>
                  </p>
                  {s.note ? (
                    <p
                      className={cn('text-small', s.done ? 'text-sub' : 'font-semibold text-warn')}
                      data-testid={`setup-note-${s.note}`}
                    >
                      {t(`notes.${s.note}`)}
                    </p>
                  ) : (
                    !s.done && <p className="text-small text-sub">{t(`steps.${s.key}.hint`)}</p>
                  )}
                </div>
                <Link href={s.href} className={buttonClass(current ? 'pri' : 'default', 'sm')}>
                  {s.done ? t('open') : t(`steps.${s.key}.action`)}
                </Link>
              </li>
            );
          })}
        </ol>
        <p className="text-small text-mute">{t('importHint')}</p>
      </Card>
    </div>
  );
}
