// Rendered with status 403 when requireRole() refuses (forbidden() from next/navigation).
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Card, Logo } from '@timelab/ui';

export default async function Forbidden() {
  const t = await getTranslations('accounts.forbidden');
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 px-4 py-8">
      <div className="flex items-center gap-2 font-display text-title">
        <Logo /> TimeLAB
      </div>
      <Card className="space-y-3">
        <h1 className="font-display text-heading">{t('title')}</h1>
        <p className="text-small text-sub">{t('body')}</p>
        <Link href="/" className="text-small font-semibold text-[color:var(--pri)]">
          {t('home')}
        </Link>
      </Card>
    </main>
  );
}
