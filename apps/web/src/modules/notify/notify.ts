// In-app notifications. Owner: M2 (D3-M2-05 adds the bell, list and email for important events).
// STUB from the foundation: stores the notification.
import 'server-only';
import { prisma, type Prisma } from '@timelab/db';
import type { NotifyFn } from '@timelab/contracts';

export const notify: NotifyFn = async (userId, type, payload) => {
  await prisma.notification.create({
    data: { userId, type, payload: payload as Prisma.InputJsonValue },
  });
};
