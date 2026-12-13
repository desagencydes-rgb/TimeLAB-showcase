// Audit log. Owner: M2 (D3-M2-04 makes it append-only at the database level and adds the page).
// Call it from every state change of accounts, structure, requests and settings.
import 'server-only';
import { prisma, type Prisma } from '@timelab/db';
import type { AuditFn } from '@timelab/contracts';

export const audit: AuditFn = async ({ actorId, action, entity, entityId, before, after }) => {
  await prisma.auditLog.create({
    data: {
      actorId,
      action,
      entity,
      entityId,
      before: before === undefined ? undefined : (before as Prisma.InputJsonValue),
      after: after === undefined ? undefined : (after as Prisma.InputJsonValue),
    },
  });
};
