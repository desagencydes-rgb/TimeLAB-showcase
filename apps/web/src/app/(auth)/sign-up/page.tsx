import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Card, Logo } from '@timelab/ui';
import { getCurrentUser } from '@/modules/accounts';
import { SignUpForm } from './SignUpForm';

export default async function SignUpPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(user.status === 'PENDING' ? '/pending' : '/');
  }

  const t = await getTranslations('accounts.signUp');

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

        <SignUpForm />

        <div className="border-t border-line pt-3 text-small text-sub">
          {t('hasAccount')}{' '}
          <Link href="/sign-in" className="font-semibold text-pri hover:underline">
            {t('signInLink')}
          </Link>
        </div>
      </Card>
    </main>
  );
}
