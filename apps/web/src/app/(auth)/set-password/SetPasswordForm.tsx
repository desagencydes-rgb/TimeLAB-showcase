'use client';
import { useActionState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Input, Label } from '@timelab/ui';
import { setPasswordAction, type SetPasswordActionState } from '@/modules/accounts/actions';

const initialState: SetPasswordActionState = {};

export function SetPasswordForm({ token }: { token: string }) {
  const t = useTranslations('accounts');
  const [state, action, pending] = useActionState(setPasswordAction, initialState);
  const error =
    state.error === 'INVALID_TOKEN'
      ? t('setPassword.invalidLink')
      : state.error === 'MISMATCH'
        ? t('setPassword.errors.mismatch')
        : state.error === 'COMMON'
          ? t('signUp.errors.passwordCommon')
          : state.error === 'PERSONAL'
            ? t('signUp.errors.passwordPersonal')
            : state.error
              ? t('signUp.errors.passwordInvalid')
              : null;

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="token" value={token} />
      {error && (
        <div
          role="alert"
          className="rounded-ctl border border-bad/40 bg-bad/10 px-3 py-2 text-small text-bad"
        >
          {error}
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="new-password">{t('setPassword.passwordLabel')}</Label>
        <Input
          id="new-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
        />
        <p className="text-small text-sub">{t('signUp.passwordHint')}</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-password-confirm">{t('setPassword.passwordConfirmLabel')}</Label>
        <Input
          id="new-password-confirm"
          name="passwordConfirm"
          type="password"
          autoComplete="new-password"
          required
        />
      </div>
      <Button type="submit" variant="pri" className="w-full" disabled={pending}>
        {pending ? t('setPassword.submitting') : t('setPassword.submit')}
      </Button>
    </form>
  );
}
