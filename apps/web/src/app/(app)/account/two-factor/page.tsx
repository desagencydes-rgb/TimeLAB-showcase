// /account/two-factor (D2-M1-01): the signed-in user's second factor. Shows whether it is on,
// sets it up (optional roles may too), and renews the recovery codes with a current code.
import { getFormatter, getTranslations } from 'next-intl/server';
import { Card, Chip } from '@timelab/ui';
import { requireUser } from '@/modules/accounts';
import { enrolmentSecret, twoFactorSummary } from '@/modules/mfa';
import { enrolSignedInAction, renewRecoveryCodesAction } from '@/modules/mfa/actions';
import { CodeForm } from '@/modules/mfa/ui/CodeForm';
import { EnrolPanel } from '@/modules/mfa/ui/EnrolPanel';

export const dynamic = 'force-dynamic';

export default async function AccountTwoFactorPage() {
  const user = await requireUser({ allowPending: true });
  const [summary, t, tEnrol, format] = await Promise.all([
    twoFactorSummary(user.id),
    getTranslations('mfa.account'),
    getTranslations('mfa.enrol'),
    getFormatter(),
  ]);
  const enrolment = summary.enabledAt ? null : await enrolmentSecret(user.id);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="font-display text-display">{t('title')}</h1>

      <Card className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={summary.enabledAt ? 'ok' : 'warn'} data-testid="mfa-state">
            {summary.enabledAt
              ? t('on', { date: format.dateTime(summary.enabledAt, { dateStyle: 'medium' }) })
              : t('off')}
          </Chip>
          {summary.enabledAt && (
            <span className="text-small text-sub">
              {t('recoveryLeft', { count: summary.recoveryLeft })}
            </span>
          )}
        </div>
        <p className="text-small text-sub">{summary.required ? t('required') : t('optional')}</p>
      </Card>

      {enrolment ? (
        <Card className="space-y-4">
          <h2 className="font-display text-title">{tEnrol('title')}</h2>
          <EnrolPanel enrolment={enrolment} />
          <CodeForm action={enrolSignedInAction} next="/account/two-factor" />
        </Card>
      ) : (
        <Card className="space-y-3">
          <h2 className="font-display text-title">{t('renewTitle')}</h2>
          <p className="text-small text-sub">{t('renewBody')}</p>
          <CodeForm
            action={renewRecoveryCodesAction}
            next="/account/two-factor"
            submitLabel={t('renew')}
          />
          <p className="border-t border-line pt-3 text-small text-sub">{t('lost')}</p>
        </Card>
      )}
    </div>
  );
}
