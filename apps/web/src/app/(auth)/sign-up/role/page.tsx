import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Card, Chip, Logo } from '@timelab/ui';
import { getCurrentUser } from '@/modules/accounts';
import { isEmailConfirmed } from '@/modules/accounts/confirm';
import { getUserPendingRequest, loadScopeOptions } from '@/modules/accounts/role-request';
import { RoleRequestForm } from './RoleRequestForm';

export default async function RoleRequestPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in');
  if (user.status === 'ACTIVE') redirect('/');
  if (!(await isEmailConfirmed(user.id))) redirect('/pending');

  const [filieres, pendingData, t] = await Promise.all([
    loadScopeOptions(),
    getUserPendingRequest(user.id),
    getTranslations('accounts.roleRequest'),
  ]);

  const existing = pendingData?.latestAssignment;
  if (existing && existing.status !== 'REQUESTED') {
    redirect('/pending');
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center gap-4 px-4 py-8">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-display text-title">
          <Logo /> TimeLAB
        </div>
        <Chip>{t('stepBadge')}</Chip>
      </div>

      <Card className="space-y-4">
        <div className="space-y-1">
          <h1 className="font-display text-heading">{t('title')}</h1>
          <p className="text-small text-sub">{t('subtitle')}</p>
        </div>

        <RoleRequestForm
          filieres={filieres}
          initial={
            existing
              ? {
                  role: existing.role,
                  scopeType: existing.scopeType,
                  scopeId: existing.scopeId,
                  idType: pendingData?.idType ?? null,
                  idNumber: pendingData?.idNumber ?? null,
                }
              : undefined
          }
        />
      </Card>
    </main>
  );
}
