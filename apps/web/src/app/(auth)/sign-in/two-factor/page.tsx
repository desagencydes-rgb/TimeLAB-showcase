// /sign-in/two-factor (D2-M1-01): the step after a correct password for an account that needs
// a second factor. It works only with this browser's sign-in challenge; it opens no session
// by itself.
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Card, Logo } from '@timelab/ui';
import { enrolmentSecret, secondFactorStatus } from '@/modules/mfa';
import { enrolAtSignInAction, finishSignInAction, verifyCodeAction } from '@/modules/mfa/actions';
import { readChallenge } from '@/modules/mfa/challenge';
import { CodeForm, ContinueButton } from '@/modules/mfa/ui/CodeForm';
import { EnrolPanel } from '@/modules/mfa/ui/EnrolPanel';

export const dynamic = 'force-dynamic';

export default async function TwoFactorStepPage() {
  const challenge = await readChallenge();
  if (!challenge) redirect('/sign-in?step=expired');
  const state = await secondFactorStatus(challenge.userId);
  if (state === 'not-required') redirect('/sign-in?step=expired');

  const t = await getTranslations('mfa');
  if (challenge.passed) {
    // The code was accepted (the page was reloaded after the recovery codes showed).
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 px-4 py-8">
        <Card className="space-y-4">
          <h1 className="font-display text-heading">{t('recovery.title')}</h1>
          <ContinueButton action={finishSignInAction} />
        </Card>
      </main>
    );
  }
  const enrolment = state === 'enroll' ? await enrolmentSecret(challenge.userId) : null;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 px-4 py-8">
      <div className="flex items-center gap-2 font-display text-title">
        <Logo /> TimeLAB
      </div>
      <Card className="space-y-4">
        <div className="space-y-1">
          <h1 className="font-display text-heading">
            {enrolment ? t('enrol.title') : t('verify.title')}
          </h1>
          <p className="text-small text-sub">
            {enrolment ? t('enrol.subtitle') : t('verify.subtitle')}
          </p>
        </div>
        {enrolment ? (
          <>
            <EnrolPanel enrolment={enrolment} />
            <CodeForm action={enrolAtSignInAction} next={finishSignInAction} />
          </>
        ) : (
          <CodeForm action={verifyCodeAction} next="/" allowRecovery />
        )}
      </Card>
    </main>
  );
}
