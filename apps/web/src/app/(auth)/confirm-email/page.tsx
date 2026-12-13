// /confirm-email?token=… (D3-M2-01): confirming takes a click, so a mail scanner that opens the
// link uses nothing. The link works once and expires after 24 h; it does not sign in.
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Button, Card, Logo } from '@timelab/ui';
import { confirmEmailAction } from '@/modules/accounts/actions';
import { isUsableConfirmToken } from '@/modules/accounts/confirm';

export default async function ConfirmEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const [usable, t] = await Promise.all([
    isUsableConfirmToken(token),
    getTranslations('accounts.confirm'),
  ]);
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 px-4 py-8">
      <div className="flex items-center gap-2 font-display text-title">
        <Logo /> TimeLAB
      </div>
      <Card className="space-y-4">
        <h1 className="font-display text-heading">{t('title')}</h1>
        {usable && token ? (
          <form action={confirmEmailAction} className="space-y-3">
            <p className="text-small text-sub">{t('body')}</p>
            <input type="hidden" name="token" value={token} />
            <Button type="submit" variant="pri" className="w-full">
              {t('button')}
            </Button>
          </form>
        ) : (
          <p role="alert" className="text-small text-bad">
            {t('invalid')}
          </p>
        )}
        <Link href="/sign-in" className="block text-small font-semibold text-pri hover:underline">
          {t('signIn')}
        </Link>
      </Card>
    </main>
  );
}
