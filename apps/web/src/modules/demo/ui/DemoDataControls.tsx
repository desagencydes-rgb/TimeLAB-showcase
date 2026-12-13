'use client';
// The two demo-data buttons at the foot of the sidebar (the Direction, where the loader is on).
// Each opens a confirmation first: both replace the school's structure and timetables.
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button, Dialog, useToast } from '@timelab/ui';
import { loadDemoAction, revertDemoAction } from '../actions';

type Which = 'load' | 'revert';

export function DemoDataControls() {
  const t = useTranslations('demo');
  const router = useRouter();
  const toast = useToast();
  const [asking, setAsking] = useState<Which | null>(null);
  const [pending, start] = useTransition();

  const run = (which: Which) =>
    start(async () => {
      const result = which === 'load' ? await loadDemoAction() : await revertDemoAction();
      setAsking(null);
      if (!result.ok) return toast(t('failed'));
      toast(
        which === 'load' && result.counts
          ? t('loaded', {
              classes: result.counts.classes,
              timetables: result.counts.timetables,
              sessions: result.counts.sessions,
            })
          : t('reverted'),
      );
      router.refresh();
    });

  return (
    <section aria-label={t('title')} className="mb-3 rounded-ctl border border-line p-2.5">
      <div className="mb-0.5 text-small font-semibold">{t('title')}</div>
      <p className="mb-2 text-small text-mute">{t('hint')}</p>
      <div className="flex flex-col gap-1.5">
        <Button size="sm" onClick={() => setAsking('load')} data-testid="demo-load">
          {t('load')}
        </Button>
        <Button size="sm" onClick={() => setAsking('revert')} data-testid="demo-revert">
          {t('revert')}
        </Button>
      </div>
      <Dialog
        open={asking !== null}
        onClose={() => !pending && setAsking(null)}
        title={asking === 'revert' ? t('revertTitle') : t('loadTitle')}
        description={asking === 'revert' ? t('revertText') : t('loadText')}
        closeLabel={t('close')}
        footer={
          <>
            <Button onClick={() => setAsking(null)} disabled={pending}>
              {t('cancel')}
            </Button>
            <Button
              variant="pri"
              disabled={pending}
              data-testid="demo-confirm"
              onClick={() => asking && run(asking)}
            >
              {pending ? t('working') : t('confirm')}
            </Button>
          </>
        }
      />
    </section>
  );
}
