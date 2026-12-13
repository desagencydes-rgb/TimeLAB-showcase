// In-app notifications: the list, the unread count and where each one leads (D3-M2-05).
// Owner: M2. Each user only ever reads and marks their own.
import 'server-only';
import { prisma } from '@timelab/db';

export type NotificationRow = {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  readAt: Date | null;
  createdAt: Date;
};

export async function listNotifications(userId: string, take = 50): Promise<NotificationRow[]> {
  const rows = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take,
  });
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    payload: (r.payload ?? {}) as Record<string, unknown>,
    readAt: r.readAt,
    createdAt: r.createdAt,
  }));
}

export const unreadCount = (userId: string) =>
  prisma.notification.count({ where: { userId, readAt: null } });

/** The page a notification opens. Only paths inside the app, built from ids, never from text. */
export function hrefOf(n: Pick<NotificationRow, 'type' | 'payload'>): string | null {
  const id = (k: string) => {
    const v = n.payload[k];
    return typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null;
  };
  if (n.type.startsWith('request.') && id('requestId')) return `/requests/${id('requestId')}`;
  if (n.type === 'timetable.published') return '/timetable';
  if (n.type.startsWith('absence.')) return '/attendance';
  return null;
}
