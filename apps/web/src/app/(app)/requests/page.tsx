// Approvals inbox (D3-M4-03, S-11, u03). Owner: M4.
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { Card, Chip, EmptyState, Tabs, cn, focusRing } from '@timelab/ui';
import { requireRole } from '@/modules/accounts';
import { listRequests, type InboxTab } from '@/modules/requests/inbox';
import { statusTone } from '@/modules/requests/ui/status';

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await requireRole(['DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER', 'COORDINATOR']);
  const t = await getTranslations('requests');
  const format = await getFormatter();
  const sp = (await searchParams).tab;
  const tab: InboxTab = sp === 'open' || sp === 'decided' ? sp : 'mine';
  const [rows, mine] = await Promise.all([
    listRequests(user, tab),
    tab === 'mine' ? Promise.resolve(null) : listRequests(user, 'mine'),
  ]);
  const mineCount = tab === 'mine' ? rows.length : mine!.length;

  return (
    <div className="space-y-4">
      <h1 className="font-display text-display">{t('title')}</h1>
      <Tabs
        label={t('tabs.label')}
        items={[
          { href: '/requests', label: t('tabs.mine'), active: tab === 'mine', count: mineCount },
          { href: '/requests?tab=open', label: t('tabs.open'), active: tab === 'open' },
          { href: '/requests?tab=decided', label: t('tabs.decided'), active: tab === 'decided' },
        ]}
      />
      {rows.length === 0 ? (
        <Card>
          <EmptyState title={t(`empty.${tab}`)} />
        </Card>
      ) : (
        <ul className="space-y-2" data-testid="request-list">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/requests/${r.id}`}
                className={cn(
                  'block rounded-card border border-line bg-panel p-4 shadow-card hover:border-pri',
                  focusRing,
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-heading">
                    {r.classCode} · {r.semester}
                  </span>
                  <Chip tone={statusTone[r.status] ?? 'neutral'}>{t(`status.${r.status}`)}</Chip>
                  {r.waitingForMe && <Chip tone="pri">{t('row.waiting')}</Chip>}
                  <span className="ms-auto text-small text-mute">
                    {r.submittedAt &&
                      format.dateTime(new Date(r.submittedAt), {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                  </span>
                </div>
                <p className="mt-1 text-body text-sub">
                  {t('row.by', { name: r.author })} · {t('row.changes', { n: r.changes })} ·{' '}
                  {t('row.approvals', { a: r.approvals, n: r.voters })}
                  {r.rule && ` · ${t(`row.rule.${r.rule}`, { n: r.voters })}`}
                </p>
                {r.comment && <p className="mt-1 truncate text-body">{r.comment}</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
