'use client';
// One code field for every two-factor step (D2-M1-01). After an enrolment or a renewal the
// action returns the recovery codes, shown once, with a way on.
import { useActionState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button, Input, Label, buttonClass, cn } from '@timelab/ui';
import type { CodeActionState } from '../actions';

type Props = {
  action: (prev: CodeActionState, formData: FormData) => Promise<CodeActionState>;
  /** Where "continue" leads once the recovery codes are shown (a link, or an action to run). */
  next: string | (() => Promise<void>);
  /** Accept recovery codes too (sign-in verification only). */
  allowRecovery?: boolean;
  submitLabel?: string;
};

export function CodeForm({ action, next, allowRecovery = false, submitLabel }: Props) {
  const t = useTranslations('mfa');
  const [state, formAction, pending] = useActionState(action, {});

  if (state.recoveryCodes) {
    return (
      <div className="space-y-3" data-testid="recovery-codes">
        <h2 className="font-display text-title">{t('recovery.title')}</h2>
        <p className="text-small text-sub">{t('recovery.body')}</p>
        <ul className="grid grid-cols-2 gap-2 rounded-ctl border border-line bg-bg p-3 font-mono text-small">
          {state.recoveryCodes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        {typeof next === 'string' ? (
          <Link href={next} className={cn(buttonClass('pri'), 'w-full')}>
            {t('recovery.continue')}
          </Link>
        ) : (
          <ContinueButton action={next} />
        )}
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3" noValidate>
      {state.error && (
        <div
          role="alert"
          className="rounded-ctl border border-bad/40 bg-bad/10 px-3 py-2 text-small text-bad"
        >
          {t(`errors.${state.error}`)}
          {state.error === 'EXPIRED' && (
            <>
              {' '}
              <Link href="/sign-in" className="font-semibold underline">
                {t('backToSignIn')}
              </Link>
            </>
          )}
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="mfa-code">{t('codeLabel')}</Label>
        <Input
          id="mfa-code"
          name="code"
          autoComplete="one-time-code"
          inputMode={allowRecovery ? 'text' : 'numeric'}
          maxLength={allowRecovery ? 16 : 7}
          placeholder="123456"
          autoFocus
          required
          className="font-mono tracking-widest"
        />
        {allowRecovery && <p className="text-small text-sub">{t('verify.recoveryHint')}</p>}
      </div>
      <Button type="submit" variant="pri" className="w-full" disabled={pending}>
        {pending ? t('submitting') : (submitLabel ?? t('submit'))}
      </Button>
    </form>
  );
}

export function ContinueButton({ action }: { action: () => Promise<void> }) {
  const t = useTranslations('mfa');
  return (
    <form action={action}>
      <Button type="submit" variant="pri" className="w-full">
        {t('recovery.continue')}
      </Button>
    </form>
  );
}
