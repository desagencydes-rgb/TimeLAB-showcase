// Development login (foundation): act as any seeded user, so every page can be built before real auth.
// Enabled only when ALLOW_DEV_LOGIN=true in a development build (src/lib/dev-login.ts).
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { prisma } from '@timelab/db';
import { Button, Card, Chip } from '@timelab/ui';
import { devLogin } from './actions';
import { isDevLoginEnabled } from '@/lib/dev-login';

export const dynamic = 'force-dynamic';

export default async function DevLoginPage() {
  if (!isDevLoginEnabled()) notFound();
  const t = await getTranslations('dev');
  // Demo personas only: never a real account (the Direction, people who signed up), so no real
  // name or address shows even on a developer's screen. The classmates only fill rosters.
  const users = await prisma.user.findMany({
    where: {
      email: { endsWith: '@demo.test' },
      NOT: { email: { startsWith: 'classmate' } },
    },
    include: { roles: true },
    orderBy: { email: 'asc' },
  });
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6">
      <h1 className="font-display text-display">{t('title')}</h1>
      <p className="text-sub">{t('hint')}</p>
      <Card className="divide-y divide-line p-0">
        {users.map((u) => (
          <form
            key={u.id}
            action={devLogin}
            className="flex items-center justify-between gap-3 px-4 py-3"
          >
            <input type="hidden" name="userId" value={u.id} />
            <div>
              <div className="font-semibold">{u.name}</div>
              <div className="text-small text-sub">{u.email}</div>
            </div>
            <div className="flex items-center gap-2">
              {u.roles.map((r) => (
                <Chip key={r.id} tone={r.status === 'GRANTED' ? 'ok' : 'warn'}>
                  {r.role}
                </Chip>
              ))}
              <Button size="sm" variant="pri" type="submit">
                →
              </Button>
            </div>
          </form>
        ))}
      </Card>
    </main>
  );
}
