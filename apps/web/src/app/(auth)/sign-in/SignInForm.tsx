'use client';

import { useActionState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Input, Label } from '@timelab/ui';
import { signInAction, type SignInActionState } from '@/modules/accounts/actions';

const initialState: SignInActionState = {};

export function SignInForm() {
  const t = useTranslations('accounts.signIn');
  const [state, action, pending] = useActionState(signInAction, initialState);

  const errorKey = {
    INVALID_INPUT: 'errors.invalidInput',
    INVALID_CREDENTIALS: 'errors.invalidCredentials',
    TOO_MANY_ATTEMPTS: 'errors.tooManyAttempts',
    ACCOUNT_DISABLED: 'errors.accountDisabled',
  } as const;
  const errorMessage = state.error ? t(errorKey[state.error]) : null;

  return (
    <form action={action} className="space-y-4" noValidate>
      {errorMessage && (
        <div
          role="alert"
          className="rounded-ctl border border-bad/40 bg-bad/10 px-3 py-2 text-small text-bad"
        >
          {errorMessage}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="sign-in-email">{t('emailLabel')}</Label>
        <Input
          id="sign-in-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder={t('emailPlaceholder')}
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="sign-in-password">{t('passwordLabel')}</Label>
        <Input
          id="sign-in-password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder={t('passwordPlaceholder')}
          required
        />
      </div>

      <Button type="submit" variant="pri" className="w-full" disabled={pending}>
        {pending ? t('submitting') : t('submit')}
      </Button>
    </form>
  );
}
