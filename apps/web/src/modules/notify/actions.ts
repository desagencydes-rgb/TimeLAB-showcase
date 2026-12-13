'use server';
// Marking notifications read (D3-M2-05). Owner: M2. Scoped to the signed-in user's own rows.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@timelab/db';
import { requireUser } from '@/modules/accounts';
import { hrefOf } from './list';

export async function markAllReadAction(): Promise<void> {
  const user = await requireUser({ allowPending: true });
  await prisma.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath('/', 'layout');
}

/** Opens one notification: marks it read, then goes to its page (or back to the list). */
export async function openNotificationAction(formData: FormData): Promise<void> {
  const user = await requireUser({ allowPending: true });
  const id = formData.get('id');
  if (typeof id !== 'string') redirect('/notifications');
  const n = await prisma.notification.findFirst({ where: { id, userId: user.id } });
  if (!n) redirect('/notifications');
  if (!n.readAt)
    await prisma.notification.update({ where: { id: n.id }, data: { readAt: new Date() } });
  revalidatePath('/', 'layout');
  redirect(
    hrefOf({ type: n.type, payload: (n.payload ?? {}) as Record<string, unknown> }) ??
      '/notifications',
  );
}
