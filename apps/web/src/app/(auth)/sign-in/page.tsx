import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Card, Logo } from '@timelab/ui';
import { isDevLoginEnabled } from '@/lib/dev-login';
import { getCurrentUser } from '@/modules/accounts';
import { SignInForm } from './SignInForm';

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; password?: string; step?: string }>;
}) {
  const params = await searchParams;
  const passwordSet = params.password === 'set';
  const emailConfirmed = params.email === 'confirmed';
  const stepExpired = params.step === 'expired';
  const user = await getCurrentUser();
  if (user) {
    redirect(user.status === 'PENDING' ? '/pending' : '/');
  }

  const t = await getTranslations('accounts.signIn');
  const devLogin = isDevLoginEnabled();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 px-4 py-8">
      <div className="flex items-center gap-2 font-display text-title">
        <Logo /> TimeLAB
      </div>

      <Card className="space-y-4">
        <div className="space-y-1">
          <h1 className="font-display text-heading">{t('title')}</h1>
          <p className="text-small text-sub">{t('subtitle')}</p>
        </div>

        {emailConfirmed && (
          <div
            role="status"
            className="rounded-ctl border border-ok bg-ok-50 px-3 py-2 text-small text-ok"
          >
            {t('emailConfirmed')}
          </div>
        )}

        {passwordSet && (
          <div
            role="status"
            className="rounded-ctl border border-ok bg-ok-50 px-3 py-2 text-small text-ok"
          >
            {t('passwordSet')}
          </div>
        )}

        {stepExpired && (
          <div
            role="status"
            className="rounded-ctl border border-warn/40 bg-warn/10 px-3 py-2 text-small text-ink"
          >
            {t('stepExpired')}
          </div>
        )}

        <SignInForm />
        <Link
          href="/forgot-password"
          className="block text-small font-semibold text-pri hover:underline"
        >
          {t('forgotPassword')}
        </Link>

        <div className="border-t border-line pt-3 text-small text-sub">
          {t('noAccount')}{' '}
          <Link href="/sign-up" className="font-semibold text-pri hover:underline">
            {t('createAccount')}
          </Link>
        </div>

        {devLogin && (
          <div className="border-t border-line pt-3 text-small">
            <Link className="font-semibold text-pri hover:underline" href="/dev/login">
              {t('devLogin')}
            </Link>
          </div>
        )}
      </Card>
    </main>
  );
}
