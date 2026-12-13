'use client';
import { useActionState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@timelab/ui';
import { resendConfirmationAction, type ResendState } from '@/modules/accounts/actions';

export function ResendConfirmation() {
  const t = useTranslations('accounts.pending');
  const [state, action, pending] = useActionState<ResendState>(resendConfirmationAction, {});
  return (
    <form action={action} className="space-y-2">
      {state.result && (
        <p role="status" className={state.result === 'RATE_LIMITED' ? 'text-bad' : 'text-ok'}>
          {t(`resend.${state.result}`)}
        </p>
      )}
      <Button type="submit" size="sm" disabled={pending}>
        {t('resend.button')}
      </Button>
    </form>
  );
}
