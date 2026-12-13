import 'server-only';
import { Prisma, prisma } from '@timelab/db';
import type { ScopeType } from '@timelab/contracts';
import { audit } from '@/modules/audit';
import { getSetting } from '@/modules/settings';
import type { RequestableRole } from './policy';
import { DEFAULT_CNE_REGEX, upsertRoleRequest, type RoleRequestResult } from './role-request-core';

export type ScopeFiliereOption = {
  id: string;
  code: string;
  name: string;
  years: {
    id: string;
    code: string;
    name: string;
    classes: {
      id: string;
      code: string;
      groups: {
        id: string;
        code: string;
        kind: 'CLASS' | 'TD' | 'TP';
      }[];
    }[];
  }[];
};

export async function loadScopeOptions(): Promise<ScopeFiliereOption[]> {
  const filieres = await prisma.filiere.findMany({
    orderBy: { code: 'asc' },
    select: {
      id: true,
      code: true,
      name: true,
      years: {
        orderBy: { code: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          classes: {
            orderBy: { code: 'asc' },
            select: {
              id: true,
              code: true,
              groups: {
                orderBy: [{ kind: 'asc' }, { code: 'asc' }],
                select: {
                  id: true,
                  code: true,
                  kind: true,
                },
              },
            },
          },
        },
      },
    },
  });
  return filieres;
}

export async function resolveScopeLabel(
  scopeType: ScopeType,
  scopeId: string | null,
): Promise<string> {
  if (scopeType === 'SCHOOL' || !scopeId) return 'ENSIASD';
  if (scopeType === 'FILIERE') {
    const f = await prisma.filiere.findUnique({
      where: { id: scopeId },
      select: { code: true, name: true },
    });
    return f ? `${f.code} — ${f.name}` : scopeId;
  }
  if (scopeType === 'YEAR') {
    const y = await prisma.year.findUnique({
      where: { id: scopeId },
      select: { name: true, filiere: { select: { code: true } } },
    });
    return y ? `${y.filiere.code} · ${y.name}` : scopeId;
  }
  if (scopeType === 'CLASS') {
    const c = await prisma.class.findUnique({
      where: { id: scopeId },
      select: { code: true },
    });
    return c ? c.code : scopeId;
  }
  const g = await prisma.group.findUnique({
    where: { id: scopeId },
    select: { code: true, class: { select: { code: true } } },
  });
  return g ? `${g.class.code} · ${g.code}` : scopeId;
}

export async function getUserPendingRequest(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      idType: true,
      idNumber: true,
      roles: {
        orderBy: { requestedAt: 'desc' },
        take: 1,
        include: {
          decisions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { decision: true, note: true, createdAt: true },
          },
        },
      },
    },
  });
  if (!user) return null;
  const latest = user.roles[0] ?? null;
  const scopeLabel = latest ? await resolveScopeLabel(latest.scopeType, latest.scopeId) : null;
  return {
    ...user,
    latestAssignment: latest
      ? {
          id: latest.id,
          role: latest.role,
          scopeType: latest.scopeType,
          scopeId: latest.scopeId,
          scopeLabel,
          status: latest.status,
          requestedAt: latest.requestedAt,
          decidedAt: latest.decidedAt,
          latestDecision: latest.decisions[0] ?? null,
        }
      : null,
  };
}

export async function scopeExistsInDb(scopeType: ScopeType, scopeId: string): Promise<boolean> {
  if (scopeType === 'SCHOOL') return true;
  if (scopeType === 'FILIERE') {
    return Boolean(
      await prisma.filiere.findUnique({ where: { id: scopeId }, select: { id: true } }),
    );
  }
  if (scopeType === 'YEAR') {
    return Boolean(await prisma.year.findUnique({ where: { id: scopeId }, select: { id: true } }));
  }
  if (scopeType === 'CLASS') {
    return Boolean(await prisma.class.findUnique({ where: { id: scopeId }, select: { id: true } }));
  }
  return Boolean(await prisma.group.findUnique({ where: { id: scopeId }, select: { id: true } }));
}

export async function submitUserRoleRequest(
  userId: string,
  rawInput: unknown,
): Promise<RoleRequestResult> {
  return upsertRoleRequest(userId, rawInput, {
    getCneRegex: async () => {
      const value = await getSetting<string>('accounts.cneRegex');
      return typeof value === 'string' && value.length > 0 ? value : DEFAULT_CNE_REGEX;
    },
    scopeExists: scopeExistsInDb,
    save: (uid, data) =>
      prisma
        .$transaction(async (tx) => {
          const user = await tx.user.findUnique({
            where: { id: uid },
            select: {
              status: true,
              roles: {
                where: { status: { in: ['REQUESTED', 'GRANTED'] } },
                select: { id: true, role: true, scopeType: true, scopeId: true, status: true },
              },
            },
          });
          if (!user || user.status !== 'PENDING') return null;
          if (user.roles.some((r) => r.status === 'GRANTED')) return null;

          const { idType, idNumber, ...assignment } = data;
          await tx.user.update({ where: { id: uid }, data: { idType, idNumber } });
          const existing = user.roles.find((r) => r.status === 'REQUESTED');
          if (existing) {
            // Edit only if nobody decided it in the meantime.
            const { count } = await tx.roleAssignment.updateMany({
              where: { id: existing.id, status: 'REQUESTED' },
              data: assignment,
            });
            if (count !== 1) throw new NotEditable();
            const { role, scopeType, scopeId } = existing;
            return {
              assignmentId: existing.id,
              before: { role: role as RequestableRole, scopeType, scopeId },
            };
          }
          const created = await tx.roleAssignment.create({
            data: { ...assignment, userId: uid, status: 'REQUESTED' },
            select: { id: true },
          });
          return { assignmentId: created.id, before: null };
        })
        .catch((e: unknown) => {
          // NotEditable: decided meanwhile. P2002: a parallel submit created the request first
          // (one REQUESTED assignment per user, partial unique index).
          if (e instanceof NotEditable) return null;
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null;
          throw e;
        }),
    audit,
  });
}

class NotEditable extends Error {}
