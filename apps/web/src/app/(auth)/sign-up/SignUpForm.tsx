'use client';

import { useActionState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Input, Label } from '@timelab/ui';
import { signUpAction, type SignUpActionState } from '@/modules/accounts/actions';

const initialState: SignUpActionState = {};

export function SignUpForm() {
  const t = useTranslations('accounts.signUp');
  const [state, action, pending] = useActionState(signUpAction, initialState);

  const bannerError =
    state.error === 'RATE_LIMITED'
      ? t('errors.rateLimited')
      : state.error === 'VALIDATION_ERROR'
        ? t('errors.validation')
        : null;

  return (
    <form action={action} className="space-y-4" noValidate>
      {bannerError && (
        <div
          role="alert"
          className="rounded-ctl border border-bad/40 bg-bad/10 px-3 py-2 text-small text-bad"
        >
          {bannerError}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="sign-up-name">{t('nameLabel')}</Label>
        <Input
          id="sign-up-name"
          name="name"
          type="text"
          autoComplete="name"
          placeholder={t('namePlaceholder')}
          required
        />
        {state.fieldErrors?.name && (
          <p className="text-small text-bad">{t('errors.nameInvalid')}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="sign-up-email">{t('emailLabel')}</Label>
        <Input
          id="sign-up-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder={t('emailPlaceholder')}
          required
        />
        {state.fieldErrors?.email && (
          <p className="text-small text-bad">{t('errors.emailInvalid')}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="sign-up-password">{t('passwordLabel')}</Label>
        <Input
          id="sign-up-password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder={t('passwordPlaceholder')}
          minLength={12}
          required
        />
        <p className="text-small text-sub">{t('passwordHint')}</p>
        {state.fieldErrors?.password && (
          <p className="text-small text-bad">
            {t(
              state.fieldErrors.password === 'COMMON'
                ? 'errors.passwordCommon'
                : state.fieldErrors.password === 'PERSONAL'
                  ? 'errors.passwordPersonal'
                  : 'errors.passwordInvalid',
            )}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="sign-up-password-confirm">{t('passwordConfirmLabel')}</Label>
        <Input
          id="sign-up-password-confirm"
          name="passwordConfirm"
          type="password"
          autoComplete="new-password"
          placeholder={t('passwordConfirmPlaceholder')}
          minLength={12}
          required
        />
        {state.fieldErrors?.passwordConfirm && (
          <p className="text-small text-bad">{t('errors.passwordMismatch')}</p>
        )}
      </div>

      <Button type="submit" variant="pri" className="w-full" disabled={pending}>
        {pending ? t('submitting') : t('submit')}
      </Button>
    </form>
  );
}
