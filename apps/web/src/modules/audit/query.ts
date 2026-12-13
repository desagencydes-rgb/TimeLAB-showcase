// Reading the audit log for the audit page (D3-M2-04, S-14). Owner: M2.
// Filters come from the URL; each is validated, none is passed to SQL as text.
import 'server-only';
import { prisma, type Prisma } from '@timelab/db';

export const AUDIT_PAGE_SIZE = 50;

export type AuditFilters = {
  who?: string;
  entity?: string;
  action?: string;
  from?: string;
  to?: string;
  page: number;
};

const day = (s: string | undefined) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
const short = (s: string | undefined, max = 80) =>
  s ? s.trim().slice(0, max) || undefined : undefined;

export function parseFilters(sp: Record<string, string | string[] | undefined>): AuditFilters {
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : undefined);
  const page = Math.max(1, Math.min(10_000, Number.parseInt(one('page') ?? '1', 10) || 1));
  return {
    who: short(one('who')),
    entity: short(one('entity'), 40),
    action: short(one('action'), 60),
    from: day(one('from')),
    to: day(one('to')),
    page,
  };
}

function where(f: AuditFilters): Prisma.AuditLogWhereInput {
  const w: Prisma.AuditLogWhereInput = {};
  if (f.entity) w.entity = f.entity;
  if (f.action) w.action = { startsWith: f.action };
  if (f.who) {
    w.actor = {
      OR: [
        { email: { contains: f.who, mode: 'insensitive' } },
        { name: { contains: f.who, mode: 'insensitive' } },
      ],
    };
  }
  if (f.from || f.to) {
    w.at = {
      ...(f.from ? { gte: new Date(`${f.from}T00:00:00.000Z`) } : {}),
      ...(f.to ? { lt: new Date(new Date(`${f.to}T00:00:00.000Z`).getTime() + 86_400_000) } : {}),
    };
  }
  return w;
}

export async function listAudit(f: AuditFilters) {
  const w = where(f);
  const [rows, total, entities] = await Promise.all([
    prisma.auditLog.findMany({
      where: w,
      orderBy: { at: 'desc' },
      skip: (f.page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
      include: { actor: { select: { name: true, email: true } } },
    }),
    prisma.auditLog.count({ where: w }),
    prisma.auditLog.findMany({
      distinct: ['entity'],
      select: { entity: true },
      orderBy: { entity: 'asc' },
    }),
  ]);
  return { rows, total, entities: entities.map((e) => e.entity) };
}

/** Field by field: what an entry changed, for a readable before → after view. */
export function changes(
  before: unknown,
  after: unknown,
): { key: string; before?: string; after?: string }[] {
  const obj = (v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  const show = (v: unknown) =>
    v === undefined ? undefined : typeof v === 'string' ? v : JSON.stringify(v);
  const b = obj(before);
  const a = obj(after);
  if (!b && !a) {
    if (before == null && after == null) return [];
    return [{ key: '', before: show(before ?? undefined), after: show(after ?? undefined) }];
  }
  const keys = [...new Set([...Object.keys(b ?? {}), ...Object.keys(a ?? {})])];
  return keys
    .map((key) => ({ key, before: show(b?.[key]), after: show(a?.[key]) }))
    .filter((c) => c.before !== c.after);
}
