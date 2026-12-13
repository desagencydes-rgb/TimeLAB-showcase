// Notifications (D3-M2-05, S-16): the signed-in user's own, newest first. Owner: M2.
import { getFormatter, getTranslations } from 'next-intl/server';
import { Button, Card, EmptyState, cn, focusRing } from '@timelab/ui';
import { requireUser } from '@/modules/accounts';
import { listNotifications } from '@/modules/notify/list';
import { markAllReadAction, openNotificationAction } from '@/modules/notify/actions';

export const dynamic = 'force-dynamic';

const KNOWN = new Set([
  'request.submitted',
  'request.approved',
  'request.rejected',
  'request.changes_requested',
  'timetable.published',
  'absence.threshold',
  'absence.threshold_staff',
]);

export default async function NotificationsPage() {
  const user = await requireUser({ allowPending: true });
  const [rows, t, format] = await Promise.all([
    listNotifications(user.id),
    getTranslations('notify'),
    getFormatter(),
  ]);
  const unread = rows.filter((r) => !r.readAt).length;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-display">{t('title')}</h1>
        {unread > 0 && (
          <form action={markAllReadAction} className="ms-auto">
            <Button type="submit" size="sm">
              {t('markAllRead')}
            </Button>
          </form>
        )}
      </div>
      {rows.length === 0 ? (
        <Card>
          <EmptyState title={t('empty')} />
        </Card>
      ) : (
        <ul className="space-y-2" data-testid="notification-list">
          {rows.map((n) => {
            const params = {
              classCode: typeof n.payload.classCode === 'string' ? n.payload.classCode : '',
              version: String(n.payload.version ?? ''),
              student: typeof n.payload.student === 'string' ? n.payload.student : '',
              hours: String(n.payload.hours ?? ''),
              threshold: String(n.payload.threshold ?? ''),
            };
            return (
              <li key={n.id}>
                <form action={openNotificationAction}>
                  <input type="hidden" name="id" value={n.id} />
                  <button
                    type="submit"
                    className={cn(
                      'flex w-full items-start gap-3 rounded-card border border-line bg-panel p-4 text-start shadow-card hover:border-pri',
                      focusRing,
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                        n.readAt ? 'bg-transparent' : 'bg-pri',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className={cn('block', !n.readAt && 'font-semibold')}>
                        {KNOWN.has(n.type)
                          ? t(`types.${n.type.replace('.', '_')}`, params)
                          : n.type}
                      </span>
                      <span className="block text-small text-mute">
                        {format.relativeTime(n.createdAt)}
                        {!n.readAt && <span className="sr-only"> · {t('unread')}</span>}
                      </span>
                    </span>
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
