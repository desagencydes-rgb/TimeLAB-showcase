import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Button, Card, Chip } from '@timelab/ui';
import { requireUser, signOutAction } from '@/modules/accounts';

export default async function AccountPage() {
  const user = await requireUser({ allowPending: true });
  const t = await getTranslations('accounts.account');
  const t2 = await getTranslations('mfa.account');

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="font-display text-display">{t('title')}</h1>

      <Card className="space-y-4">
        <div className="space-y-1">
          <div className="text-small text-sub">{t('nameLabel')}</div>
          <div className="font-semibold">{user.name}</div>
        </div>

        <div className="space-y-1">
          <div className="text-small text-sub">{t('emailLabel')}</div>
          <div>{user.email}</div>
        </div>

        <div className="space-y-1">
          <div className="text-small text-sub">{t('statusLabel')}</div>
          <div>
            <Chip>{user.status}</Chip>
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-small text-sub">{t('rolesLabel')}</div>
          <div className="flex flex-wrap gap-2">
            {user.roles.length > 0 ? (
              user.roles.map((r, i) => (
                <Chip key={`${r.role}-${r.scopeType}-${r.scopeId ?? i}`}>
                  {r.role} · {r.scopeType}
                </Chip>
              ))
            ) : (
              <span className="text-small text-sub">{t('noRoles')}</span>
            )}
          </div>
        </div>

        <div className="border-t border-line pt-4">
          <Link href="/account/two-factor" className="font-semibold text-pri hover:underline">
            {t2('link')} →
          </Link>
        </div>

        <div className="border-t border-line pt-4">
          <form action={signOutAction}>
            <Button type="submit" variant="bad">
              {t('signOut')}
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
