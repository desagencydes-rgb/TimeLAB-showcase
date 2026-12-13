// /set-password?token=… (D1-M2-01): the first password of an invited account (the Direction
// invitation) and, from D3-M2-02, a password reset. The link is checked before the form shows;
// the action checks it again and uses it up.
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Card, Logo } from '@timelab/ui';
import { isUsableSetPasswordToken } from '@/modules/accounts/set-password';
import { SetPasswordForm } from './SetPasswordForm';

export default async function SetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const [usable, t] = await Promise.all([
    isUsableSetPasswordToken(token),
    getTranslations('accounts.setPassword'),
  ]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 px-4 py-8">
      <div className="flex items-center gap-2 font-display text-title">
        <Logo /> TimeLAB
      </div>
      <Card className="space-y-4">
        <div className="space-y-1">
          <h1 className="font-display text-heading">{t('title')}</h1>
          {usable && <p className="text-small text-sub">{t('subtitle')}</p>}
        </div>
        {usable && token ? (
          <SetPasswordForm token={token} />
        ) : (
          <p role="alert" className="text-small text-bad">
            {t('invalidLink')}
          </p>
        )}
        <Link href="/sign-in" className="block text-small font-semibold text-pri hover:underline">
          {t('backToSignIn')}
        </Link>
      </Card>
    </main>
  );
}
