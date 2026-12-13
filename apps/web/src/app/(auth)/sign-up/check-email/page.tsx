// After sign-up (D3-M2-01): the same page whether the account is new or the email was already
// taken. The email itself tells the owner what to do next.
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Card, Logo } from '@timelab/ui';

export default async function CheckEmailPage() {
  const t = await getTranslations('accounts.checkEmail');
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 px-4 py-8">
      <div className="flex items-center gap-2 font-display text-title">
        <Logo /> TimeLAB
      </div>
      <Card className="space-y-3" data-testid="check-email">
        <h1 className="font-display text-heading">{t('title')}</h1>
        <p className="text-small text-sub">{t('body')}</p>
        <p className="text-small text-sub">{t('already')}</p>
        <div className="flex flex-col gap-1 pt-1 text-small">
          <Link href="/sign-in" className="font-semibold text-pri hover:underline">
            {t('signIn')}
          </Link>
          <Link href="/forgot-password" className="font-semibold text-pri hover:underline">
            {t('forgot')}
          </Link>
        </div>
      </Card>
    </main>
  );
}
