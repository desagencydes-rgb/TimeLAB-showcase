import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Button, Card, Chip, Logo } from '@timelab/ui';
import { getCurrentUser, signOutAction } from '@/modules/accounts';
import { isEmailConfirmed } from '@/modules/accounts/confirm';
import { getUserPendingRequest } from '@/modules/accounts/role-request';
import { ResendConfirmation } from './ResendConfirmation';

export default async function PendingPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in');
  if (user.status === 'ACTIVE') redirect('/');

  const [pendingData, confirmed, t] = await Promise.all([
    getUserPendingRequest(user.id),
    isEmailConfirmed(user.id),
    getTranslations('accounts.pending'),
  ]);

  const req = pendingData?.latestAssignment ?? null;
  const canEdit = confirmed && (!req || req.status === 'REQUESTED');

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-4 px-4 py-8">
      <div className="flex items-center gap-2 font-display text-title">
        <Logo /> TimeLAB
      </div>

      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-heading">{t('title')}</h1>
          <Chip>{t('badgePending')}</Chip>
        </div>

        <p className="text-small text-sub">{t('description', { name: user.name })}</p>

        <div className="space-y-2 rounded-ctl border border-line bg-panel2 p-3 text-small">
          <div>
            <div className="font-semibold text-ink">{user.name}</div>
            <div className="text-sub">{user.email}</div>
          </div>

          {req ? (
            <div className="space-y-1 border-t border-line pt-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sub">{t('requestedRole')}</span>
                <span className="font-semibold text-ink">{req.role}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sub">{t('requestedScope')}</span>
                <span className="font-semibold text-ink">{req.scopeLabel}</span>
              </div>
              {pendingData?.idNumber && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sub">{pendingData.idType}</span>
                  <span className="font-mono text-ink">{pendingData.idNumber}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-sub">{t('requestStatus')}</span>
                <Chip>{req.status}</Chip>
              </div>
            </div>
          ) : (
            <div className="border-t border-line pt-2 text-sub">{t('noRequestYet')}</div>
          )}
        </div>

        {!confirmed && (
          <div
            data-testid="confirm-first"
            className="space-y-2 rounded-ctl border border-warn/40 bg-warn/10 p-3 text-small text-ink"
          >
            <div className="font-semibold">{t('confirmFirstTitle')}</div>
            <p className="text-sub">{t('confirmFirst', { email: user.email })}</p>
            <ResendConfirmation />
          </div>
        )}

        {req?.latestDecision?.decision === 'MORE_INFO' && req.latestDecision.note && (
          <div className="rounded-ctl border border-warn/40 bg-warn/10 p-3 text-small text-ink">
            <div className="font-semibold">{t('moreInfoTitle')}</div>
            <p className="mt-1 text-sub">{req.latestDecision.note}</p>
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-line pt-4">
          {canEdit && (
            <Link
              href="/sign-up/role"
              className="inline-flex w-full items-center justify-center rounded-ctl bg-pri px-4 py-2 text-small font-semibold text-white hover:opacity-90"
            >
              {req ? t('editRequest') : t('submitRequest')}
            </Link>
          )}
          <form action={signOutAction}>
            <Button type="submit" variant="default" className="w-full">
              {t('signOut')}
            </Button>
          </form>
        </div>
      </Card>
    </main>
  );
}
