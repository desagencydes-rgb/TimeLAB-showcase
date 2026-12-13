// Audit log (D3-M2-04, S-14, FR-44): who changed what and when, with filters and readable
// before → after changes. Read-only; the app's database user cannot change or delete entries
// (infra/db/grants.sql). Owner: M2.
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { Button, Card, EmptyState, Input, Label, Select, cn, focusRing } from '@timelab/ui';
import { requireRole } from '@/modules/accounts';
import { AUDIT_PAGE_SIZE, changes, listAudit, parseFilters } from '@/modules/audit/query';

export const dynamic = 'force-dynamic';

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(['DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER']);
  const filters = parseFilters(await searchParams);
  const [{ rows, total, entities }, t, format] = await Promise.all([
    listAudit(filters),
    getTranslations('audit'),
    getFormatter(),
  ]);
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const pageHref = (page: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v && k !== 'page') q.set(k, String(v));
    q.set('page', String(page));
    return `/audit?${q.toString()}`;
  };

  return (
    <div className="space-y-4">
      <h1 className="font-display text-display">{t('title')}</h1>

      <Card>
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          <div className="lg:col-span-2">
            <Label htmlFor="audit-who">{t('filters.who')}</Label>
            <Input
              id="audit-who"
              name="who"
              defaultValue={filters.who}
              placeholder={t('filters.whoHint')}
            />
          </div>
          <div className="lg:col-span-2">
            <Label htmlFor="audit-entity">{t('filters.entity')}</Label>
            <Select id="audit-entity" name="entity" defaultValue={filters.entity ?? ''}>
              <option value="">{t('filters.all')}</option>
              {entities.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="audit-action">{t('filters.action')}</Label>
            <Input
              id="audit-action"
              name="action"
              defaultValue={filters.action}
              placeholder="account."
            />
          </div>
          <div>
            <Label htmlFor="audit-from">{t('filters.from')}</Label>
            <Input id="audit-from" name="from" type="date" defaultValue={filters.from} />
          </div>
          <div>
            <Label htmlFor="audit-to">{t('filters.to')}</Label>
            <Input id="audit-to" name="to" type="date" defaultValue={filters.to} />
          </div>
          <div className="flex items-end gap-2 lg:col-span-7">
            <Button type="submit" variant="pri">
              {t('filters.apply')}
            </Button>
            <Link href="/audit" className="text-small font-semibold text-pri hover:underline">
              {t('filters.clear')}
            </Link>
            <span className="ms-auto text-small text-sub">{t('count', { count: total })}</span>
          </div>
        </form>
      </Card>

      {rows.length === 0 ? (
        <Card>
          <EmptyState title={t('empty')} />
        </Card>
      ) : (
        <ul className="space-y-2" data-testid="audit-list">
          {rows.map((r) => {
            const diff = changes(r.before, r.after);
            return (
              <li key={r.id} className="rounded-card border border-line bg-panel p-3 shadow-card">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <code className="font-mono text-small font-semibold text-ink">{r.action}</code>
                  <span className="text-small text-sub">
                    {r.entity} · <span className="font-mono">{r.entityId.slice(0, 10)}</span>
                  </span>
                  <span className="text-small text-sub">
                    {r.actor ? `${r.actor.name} (${r.actor.email})` : t('system')}
                  </span>
                  <time
                    className="ms-auto text-small text-mute"
                    dateTime={r.at.toISOString()}
                    title={r.at.toISOString()}
                  >
                    {format.dateTime(r.at, { dateStyle: 'medium', timeStyle: 'medium' })}
                  </time>
                </div>
                {diff.length > 0 && (
                  <dl className="mt-2 grid gap-x-3 gap-y-0.5 text-small sm:grid-cols-[minmax(8rem,auto)_1fr]">
                    {diff.map((c) => (
                      <div key={c.key || '_'} className="contents">
                        <dt className="font-semibold text-sub">{c.key || t('value')}</dt>
                        <dd className="min-w-0 break-words font-mono">
                          {c.before !== undefined && (
                            <span className="text-bad line-through decoration-1">{c.before}</span>
                          )}
                          {c.before !== undefined && c.after !== undefined && ' → '}
                          {c.after !== undefined && <span className="text-ok">{c.after}</span>}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-small" aria-label={t('pages')}>
          {filters.page > 1 && (
            <Link
              className={cn('font-semibold text-pri', focusRing)}
              href={pageHref(filters.page - 1)}
            >
              ← {t('previous')}
            </Link>
          )}
          <span className="text-sub">
            {filters.page} / {pages}
          </span>
          {filters.page < pages && (
            <Link
              className={cn('font-semibold text-pri', focusRing)}
              href={pageHref(filters.page + 1)}
            >
              {t('next')} →
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
