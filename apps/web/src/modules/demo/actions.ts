'use server';
// Demo data actions (D4-M2). Owner: M2. The Direction only, and only where the loader is on.
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/modules/accounts';
import { demoLoaderEnabled, loadDemoData, revertToNew, type DemoCounts } from './load';

export type DemoResult = { ok: true; counts?: DemoCounts } | { ok: false };

export async function loadDemoAction(): Promise<DemoResult> {
  const user = await requireRole(['DIRECTION']);
  if (!demoLoaderEnabled()) return { ok: false };
  try {
    const counts = await loadDemoData(user.id);
    revalidatePath('/', 'layout');
    return { ok: true, counts };
  } catch (e) {
    console.error('demo load failed', e);
    return { ok: false };
  }
}

export async function revertDemoAction(): Promise<DemoResult> {
  const user = await requireRole(['DIRECTION']);
  if (!demoLoaderEnabled()) return { ok: false };
  try {
    await revertToNew(user.id);
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (e) {
    console.error('demo revert failed', e);
    return { ok: false };
  }
}
