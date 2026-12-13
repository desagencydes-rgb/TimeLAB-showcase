'use client';
import { useActionState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Input, Label } from '@timelab/ui';
import { forgotPasswordAction, type ForgotPasswordActionState } from '@/modules/accounts/actions';

const initialState: ForgotPasswordActionState = {};

export function ForgotPasswordForm() {
  const t = useTranslations('accounts.forgot');
  const [state, action, pending] = useActionState(forgotPasswordAction, initialState);

  if (state.sent)
    return (
      <div
        role="status"
        data-testid="reset-sent"
        className="rounded-ctl border border-ok bg-ok-50 px-3 py-2 text-small text-ok"
      >
        {t('sent')}
      </div>
    );

  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error && (
        <div
          role="alert"
          className="rounded-ctl border border-bad/40 bg-bad/10 px-3 py-2 text-small text-bad"
        >
          {state.error === 'RATE_LIMITED' ? t('errors.rateLimited') : t('errors.invalid')}
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="forgot-email">{t('emailLabel')}</Label>
        <Input
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
        />
      </div>
      <Button type="submit" variant="pri" className="w-full" disabled={pending}>
        {pending ? t('submitting') : t('submit')}
      </Button>
    </form>
  );
}
