// /forgot-password (D3-M2-02, S-04): asks for a reset link. The new password is set on
// /set-password, which closes every session of the account.
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Card, Logo } from '@timelab/ui';
import { ForgotPasswordForm } from './ForgotPasswordForm';

export default async function ForgotPasswordPage() {
  const t = await getTranslations('accounts.forgot');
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
        <ForgotPasswordForm />
        <Link href="/sign-in" className="block text-small font-semibold text-pri hover:underline">
          {t('backToSignIn')}
        </Link>
      </Card>
    </main>
  );
}
