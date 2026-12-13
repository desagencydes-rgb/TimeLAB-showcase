'use server';
// Server actions of the structure API (D1-M3-02). Each one re-checks the user and the
// permission on the server; nothing the browser sends about the user is trusted. Owner: M3.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCurrentUser } from '@/modules/accounts';
import {
  createStructure,
  deleteStructure,
  updateStructure,
  type StructureEntity,
  type StructureResult,
} from './structure-core';
import { structureDeps } from './structure';

const Entity = z.enum([
  'filiere',
  'year',
  'class',
  'group',
  'module',
  'element',
  'elementBudget',
  'room',
  'professorType',
  'professor',
  'teachingAssignment',
  'semester',
]) satisfies z.ZodType<StructureEntity>;
const Id = z.string().min(1).max(64);

async function signedIn() {
  const user = await getCurrentUser();
  return user && user.status === 'ACTIVE' ? user : null;
}

function done(result: StructureResult): StructureResult {
  if (result.ok) {
    revalidatePath('/structure', 'layout');
    revalidatePath('/', 'layout');
  }
  return result;
}

export async function createStructureAction(
  entity: StructureEntity,
  input: unknown,
): Promise<StructureResult> {
  const user = await signedIn();
  const e = Entity.safeParse(entity);
  if (!user || !e.success) return { ok: false, error: 'FORBIDDEN' };
  return done(await createStructure(user, e.data, input, structureDeps));
}

export async function updateStructureAction(
  entity: StructureEntity,
  id: string,
  input: unknown,
): Promise<StructureResult> {
  const user = await signedIn();
  const e = Entity.safeParse(entity);
  const i = Id.safeParse(id);
  if (!user || !e.success || !i.success) return { ok: false, error: 'FORBIDDEN' };
  return done(await updateStructure(user, e.data, i.data, input, structureDeps));
}

export async function deleteStructureAction(
  entity: StructureEntity,
  id: string,
): Promise<StructureResult> {
  const user = await signedIn();
  const e = Entity.safeParse(entity);
  const i = Id.safeParse(id);
  if (!user || !e.success || !i.success) return { ok: false, error: 'FORBIDDEN' };
  return done(await deleteStructure(user, e.data, i.data, structureDeps));
}
