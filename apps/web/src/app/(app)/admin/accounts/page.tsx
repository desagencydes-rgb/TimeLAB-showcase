import { getTranslations } from 'next-intl/server';
import { Button, Card, Chip, Input, Label } from '@timelab/ui';
import { decideAccountAction } from '@/modules/accounts';
import { listAccountRequests } from '@/modules/accounts/decisions';

const RESULTS = [
  'OK',
  'FORBIDDEN',
  'NOTE_REQUIRED',
  'IDENTITY_NOT_CHECKED',
  'ALREADY_DECIDED',
  'NOT_FOUND',
  'INVALID_SCOPE',
  'VALIDATION_ERROR',
] as const;

export default async function AdminAccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const raw = (await searchParams).result;
  const result = RESULTS.find((r) => r === raw);
  // listAccountRequests() calls requireRole: reviewers only, 403 for anyone else.
  const [{ pending, decided }, t] = await Promise.all([
    listAccountRequests(),
    getTranslations('accounts'),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-display">{t('title')}</h1>
        <p className="text-small text-sub">{t('review.subtitle')}</p>
      </div>

      {result && (
        <div
          role={result === 'OK' ? 'status' : 'alert'}
          className={`rounded-ctl border px-3 py-2 text-small ${
            result === 'OK' ? 'border-ok bg-ok-50 text-ok' : 'border-bad bg-bad-50 text-bad'
          }`}
        >
          {t(`review.results.${result}`)}
        </div>
      )}

      <section className="space-y-3">
        <h2 className="font-display text-heading">
          {t('review.pendingHeading', { count: pending.length })}
        </h2>

        {pending.length === 0 ? (
          <Card className="text-small text-sub">{t('review.emptyPending')}</Card>
        ) : (
          <div className="space-y-3">
            {pending.map((req) => (
              <Card key={req.id} className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-ink">{req.user.name}</div>
                    <div className="text-small text-sub">{req.user.email}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Chip>{req.role}</Chip>
                    <Chip>{req.scopeLabel}</Chip>
                    {req.user.idNumber && (
                      <Chip>
                        {req.user.idType}: {req.user.idNumber}
                      </Chip>
                    )}
                  </div>
                </div>

                {req.decisions.length > 0 && (
                  <div className="rounded-ctl border border-line bg-panel2 p-2.5 text-small">
                    <div className="font-semibold text-ink">{t('review.historyLabel')}</div>
                    <ul className="mt-1 space-y-1 text-sub">
                      {req.decisions.map((d) => (
                        <li key={d.id}>
                          <span className="font-medium text-ink">{d.decision}</span> —{' '}
                          {d.admin.name}
                          {d.note ? `: ${d.note}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <form action={decideAccountAction} className="space-y-3 border-t border-line pt-3">
                  <input type="hidden" name="assignmentId" value={req.id} />

                  <label className="flex items-center gap-2 text-small text-ink">
                    <input
                      type="checkbox"
                      name="identityChecked"
                      className="accent-[color:var(--pri)]"
                    />
                    {t('review.identityChecked')}
                  </label>

                  <div className="space-y-1">
                    <Label htmlFor={`note-${req.id}`}>{t('review.noteLabel')}</Label>
                    <Input
                      id={`note-${req.id}`}
                      name="note"
                      type="text"
                      placeholder={t('review.notePlaceholder')}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" name="decision" value="APPROVE" variant="ok" size="sm">
                      {t('review.approve')}
                    </Button>
                    <Button
                      type="submit"
                      name="decision"
                      value="MORE_INFO"
                      variant="default"
                      size="sm"
                    >
                      {t('review.askMoreInfo')}
                    </Button>
                    <Button type="submit" name="decision" value="REJECT" variant="bad" size="sm">
                      {t('review.reject')}
                    </Button>
                  </div>
                </form>
              </Card>
            ))}
          </div>
        )}
      </section>

      {decided.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-heading">{t('review.decidedHeading')}</h2>
          <div className="space-y-2">
            {decided.slice(0, 10).map((req) => (
              <Card
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 text-small"
              >
                <div>
                  <span className="font-semibold text-ink">{req.user.name}</span>{' '}
                  <span className="text-sub">({req.user.email})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Chip>{req.role}</Chip>
                  <Chip>{req.scopeLabel}</Chip>
                  <Chip>{req.status}</Chip>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
