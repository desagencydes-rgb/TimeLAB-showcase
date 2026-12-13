'use client';
// Submit the draft for approval (D3-M3-03). Owner: M3.
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import type { Violation } from '@timelab/contracts';
import { Button, Dialog, Field, Textarea } from '@timelab/ui';
import { submitDraftAction } from '../actions';
import type { OpSummary } from '../ops';

export function SubmitDialog({
  open,
  timetableId,
  summary,
  onClose,
  onDone,
}: {
  open: boolean;
  timetableId: string;
  summary: OpSummary;
  onClose: () => void;
  onDone: (ok: boolean, violations?: Violation[]) => void;
}) {
  const t = useTranslations('builder');
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setError(null);
      const r = await submitDraftAction(timetableId, comment);
      if (r.ok) {
        setComment('');
        onDone(true);
      } else {
        setError(t(`errors.${r.error}`));
        if (r.violations) onDone(false, r.violations);
      }
    });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('submit.title')}
      description={t('submit.body')}
      closeLabel={t('dialog.close')}
      footer={
        <>
          <Button onClick={onClose}>{t('dialog.cancel')}</Button>
          <Button variant="pri" onClick={submit} disabled={pending}>
            {t('submit.send')}
          </Button>
        </>
      }
    >
      <p className="mb-3 rounded-ctl bg-panel2 p-3 text-body" data-testid="submit-summary">
        {t('submit.summary', summary)}
      </p>
      <Field id="submit-comment" label={t('submit.comment')} error={error}>
        <Textarea
          id="submit-comment"
          data-autofocus
          maxLength={2000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </Field>
    </Dialog>
  );
}
