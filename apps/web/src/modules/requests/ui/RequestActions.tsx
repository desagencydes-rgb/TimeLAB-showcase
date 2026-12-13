'use client';
// Decision buttons on a request (D3-M4-03). Owner: M4.
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { VoteDecision } from '@timelab/contracts';
import { Button, Card, Field, Textarea, useToast } from '@timelab/ui';
import { reopenAction, voteAction, withdrawAction } from '../actions';
import type { WorkflowResult } from '../workflow';

export function RequestActions({
  id,
  canVote,
  canWithdraw,
  canReopen,
  onlySelf,
}: {
  id: string;
  canVote: boolean;
  canWithdraw: boolean;
  canReopen: boolean;
  onlySelf: boolean;
}) {
  const t = useTranslations('requests');
  const toast = useToast();
  const router = useRouter();
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<WorkflowResult>, ok: string) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.ok) {
        toast(r.status === 'APPLIED' ? t('done.APPLIED') : ok);
        setComment('');
        router.refresh();
      } else setError(t(`errors.${r.error}`));
    });
  const vote = (d: VoteDecision) => run(() => voteAction(id, d, comment), t(`done.${d}`));

  if (!canVote && !canWithdraw && !canReopen) return null;
  return (
    <Card className="space-y-3">
      {canVote && (
        <>
          <h2 className="text-heading">{t('detail.yourVote')}</h2>
          {onlySelf && <p className="text-small text-warn">{t('detail.self')}</p>}
          <Field id="vote-comment" label={t('detail.voteComment')} error={error}>
            <Textarea
              id="vote-comment"
              value={comment}
              maxLength={2000}
              onChange={(e) => setComment(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="ok" disabled={pending} onClick={() => vote('APPROVE')}>
              {t('detail.approve')}
            </Button>
            <Button disabled={pending} onClick={() => vote('REQUEST_CHANGES')}>
              {t('detail.requestChanges')}
            </Button>
            <Button variant="bad" disabled={pending} onClick={() => vote('REJECT')}>
              {t('detail.reject')}
            </Button>
          </div>
        </>
      )}
      {!canVote && error && <p className="text-small text-bad">{error}</p>}
      {(canWithdraw || canReopen) && (
        <div className="flex flex-wrap gap-2">
          {canReopen && (
            <Button
              variant="pri"
              disabled={pending}
              onClick={() => run(() => reopenAction(id), t('done.reopen'))}
            >
              {t('detail.reopen')}
            </Button>
          )}
          {canWithdraw && (
            <Button
              variant="bad"
              disabled={pending}
              onClick={() => run(() => withdrawAction(id), t('done.withdraw'))}
            >
              {t('detail.withdraw')}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
