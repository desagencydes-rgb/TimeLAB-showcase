// Direction account administration (decision D9). Run by M1 on the server only.
//
//   pnpm direction status
//   pnpm direction invite                          new single-use link for the current holder
//   pnpm direction transfer --to <email> --confirm hand the role to someone else (audited)
//   pnpm direction reset-2fa --email <email> --confirm
//                                                  someone lost their phone and recovery codes:
//                                                  remove their second factor (audited); they
//                                                  enrol again at their next sign-in
//
// After a transfer, set SEED_DIRECTOR_EMAIL to the new email in the server .env so the seed agrees.
import { resolve } from 'node:path';
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { currentDirection, issueDirectionInvite } from '../src/direction';

config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });
const prisma = new PrismaClient();
const [command, ...rest] = process.argv.slice(2);
const arg = (name: string) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
};

async function main() {
  const current = await currentDirection(prisma);

  if (command === 'status' || !command) {
    if (!current)
      return console.log('No Direction account yet. Run the seed with SEED_DIRECTOR_EMAIL set.');
    const invite = await prisma.emailToken.findFirst({
      where: { userId: current.id, purpose: 'INVITE', usedAt: null, expiresAt: { gt: new Date() } },
    });
    console.log(`Direction: ${current.email}`);
    console.log(`Password set: ${current.passwordHash ? 'yes' : 'no'}`);
    console.log(`Open invitation: ${invite ? `until ${invite.expiresAt.toISOString()}` : 'none'}`);
    if (
      process.env.SEED_DIRECTOR_EMAIL &&
      process.env.SEED_DIRECTOR_EMAIL.toLowerCase() !== current.email
    )
      console.warn(
        `WARNING: SEED_DIRECTOR_EMAIL (${process.env.SEED_DIRECTOR_EMAIL}) differs from the Direction account.`,
      );
    return;
  }

  if (command === 'invite') {
    if (!current) throw new Error('No Direction account yet.');
    if (current.passwordHash && !rest.includes('--force'))
      throw new Error(
        `${current.email} already has a password. Add --force to send a new link anyway.`,
      );
    return issueDirectionInvite(prisma, current.id);
  }

  if (command === 'transfer') {
    const to = arg('to')?.trim().toLowerCase();
    if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to))
      throw new Error('Usage: transfer --to <email> --confirm');
    if (!rest.includes('--confirm')) {
      console.log(
        `This will revoke the Direction role from ${current?.email ?? '(nobody)'} and give it to ${to}.`,
      );
      console.log('Their sessions are closed at once. Re-run with --confirm to proceed.');
      return;
    }
    if (current?.email === to) throw new Error(`${to} already holds the Direction role.`);
    const next = await prisma.$transaction(async (tx) => {
      if (current) {
        await tx.roleAssignment.updateMany({
          where: { userId: current.id, role: 'DIRECTION', status: 'GRANTED' },
          data: { status: 'REVOKED', decidedAt: new Date() },
        });
        await tx.session.deleteMany({ where: { userId: current.id } });
        // The previous holder's unused invitation must not stay usable.
        await tx.emailToken.updateMany({
          where: { userId: current.id, purpose: 'INVITE', usedAt: null },
          data: { usedAt: new Date() },
        });
      }
      const user = await tx.user.upsert({
        where: { email: to },
        update: { status: 'ACTIVE' },
        create: { email: to, name: 'Direction', status: 'ACTIVE' },
      });
      const role = await tx.roleAssignment.create({
        data: {
          userId: user.id,
          role: 'DIRECTION',
          scopeType: 'SCHOOL',
          status: 'GRANTED',
          decidedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: null,
          action: 'direction.transfer',
          entity: 'RoleAssignment',
          entityId: role.id,
          before: { email: current?.email ?? null },
          after: { email: to },
        },
      });
      return user;
    });
    console.log(`Direction role transferred to ${to}.`);
    if (!next.passwordHash) await issueDirectionInvite(prisma, next.id);
    console.log('Now set SEED_DIRECTOR_EMAIL to this email in the server .env.');
    return;
  }

  if (command === 'reset-2fa') {
    const email = arg('email')?.trim().toLowerCase();
    if (!email) throw new Error('Usage: reset-2fa --email <email> --confirm');
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, twoFactor: { select: { enabledAt: true } } },
    });
    if (!user) throw new Error(`No account with the email ${email}.`);
    if (!user.twoFactor) return console.log(`${email} has no second factor; nothing to reset.`);
    if (!rest.includes('--confirm')) {
      console.log(`This removes the second factor of ${email} and closes their sessions.`);
      console.log('Check their identity first (in person or by phone). Re-run with --confirm.');
      return;
    }
    await prisma.$transaction([
      prisma.twoFactor.delete({ where: { userId: user.id } }),
      prisma.secondFactorChallenge.deleteMany({ where: { userId: user.id } }),
      prisma.session.deleteMany({ where: { userId: user.id } }),
      prisma.auditLog.create({
        data: {
          actorId: null,
          action: 'mfa.reset',
          entity: 'User',
          entityId: user.id,
          after: { by: 'server command' },
        },
      }),
    ]);
    console.log(`Second factor of ${email} removed. They set it up again at their next sign-in.`);
    return;
  }

  throw new Error(`Unknown command "${command}". Use status, invite, transfer or reset-2fa.`);
}

main()
  .catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
