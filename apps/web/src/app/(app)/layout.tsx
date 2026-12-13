// App shell (D1-M3-01, boards u01 and u03). Owner: M3.
// Sidebar on md and up, bottom tab bar below 768 px. Menu entries come from every module's
// nav.ts through navFor(); language and theme go through the preference actions.
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { cookies } from 'next/headers';
import { prisma } from '@timelab/db';
import type { CurrentUser } from '@timelab/contracts';
import { Avatar, Logo, ToastProvider, cn, focusRing } from '@timelab/ui';
import { requireUser } from '@/modules/accounts';
import { navFor } from '@/modules/nav';
import { unreadCount } from '@/modules/notify/list';
import { loadSetup } from '@/modules/setup/load';
import { SetupPill } from '@/modules/setup/ui/SetupPill';
import { demoLoaderEnabled } from '@/modules/demo/load';
import { DemoDataControls } from '@/modules/demo/ui/DemoDataControls';
import { setLocale, setTheme } from '@/app/actions/preferences';
import { SideNav, TabBar, type ShellLink } from '@/components/shell/NavLinks';
import { BellIcon, MoonIcon, SunIcon } from '@/components/shell/icons';

/** The workspace line under the logo: the school, or the filière the user works in. */
async function workspaceOf(user: CurrentUser): Promise<{ code: string; sub: string | null }> {
  const filiereIds = user.roles
    .filter((r) => r.scopeType === 'FILIERE' && r.scopeId)
    .map((r) => r.scopeId!);
  if (user.roles.some((r) => r.scopeType === 'SCHOOL') || filiereIds.length === 0) {
    return { code: 'ENSIASD', sub: null };
  }
  const filieres = await prisma.filiere.findMany({
    where: { id: { in: filiereIds } },
    select: { code: true },
    orderBy: { code: 'asc' },
  });
  return { code: filieres.map((f) => f.code).join(' · ') || 'ENSIASD', sub: 'ENSIASD' };
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const t = await getTranslations();
  const locale = await getLocale();
  const dark = (await cookies()).get('theme')?.value === 'dark';
  const links: ShellLink[] = navFor(user).map((i) => ({ href: i.href, label: t(i.label) }));
  // Administrators keep the setup guide at hand on every page until the school is set up.
  const admin = user.roles.some((r) => r.role === 'DIRECTION' || r.role === 'ADMIN_ACTING');
  const [workspace, unread, setup] = await Promise.all([
    workspaceOf(user),
    unreadCount(user.id),
    admin ? loadSetup() : Promise.resolve(null),
  ]);
  const setupOpen = !!setup?.some((s) => !s.done);
  // Demo data buttons: the Direction only, and only where the loader is switched on.
  const demoButtons = demoLoaderEnabled() && user.roles.some((r) => r.role === 'DIRECTION');
  const roleLine = [...new Set(user.roles.map((r) => t(`ui.roles.${r.role}`)))].join(' · ');
  const iconButton = cn(
    'inline-flex h-10 w-10 items-center justify-center rounded-ctl border border-line bg-panel text-sub hover:text-ink md:h-9 md:w-9',
    focusRing,
  );

  return (
    <ToastProvider>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-50 focus:rounded-ctl focus:bg-panel focus:px-3 focus:py-2"
      >
        {t('ui.shell.skipToContent')}
      </a>
      <div className="flex min-h-screen md:gap-4 md:p-3">
        <aside className="sticky top-3 hidden h-[calc(100vh-1.5rem)] w-64 shrink-0 flex-col rounded-card border border-[color:var(--side-line)] bg-[color:var(--side-bg)] p-4 shadow-card md:flex">
          <Link
            href="/"
            className={cn(
              'mb-4 flex items-center gap-2.5 rounded-ctl px-1 text-title font-display',
              focusRing,
            )}
          >
            <Logo /> TimeLAB
          </Link>
          <div className="mb-5 flex items-center gap-3 rounded-ctl border border-line px-3 py-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-panel2 text-small font-bold text-sub">
              {workspace.code.slice(0, 2)}
            </span>
            <div className="min-w-0">
              <div className="truncate text-heading">{workspace.code}</div>
              <div className="truncate text-small text-mute">
                {workspace.sub ?? t('ui.shell.allFilieres')}
              </div>
            </div>
          </div>
          <SideNav links={links} label={t('ui.shell.mainNav')} />
          {demoButtons && (
            <div className="mt-auto">
              <DemoDataControls />
            </div>
          )}
          <Link
            href="/account"
            className={cn(
              (demoButtons ? '' : 'mt-auto ') +
                'flex items-center gap-3 rounded-ctl border-t border-line px-1 pt-3 hover:text-pri',
              focusRing,
            )}
          >
            <Avatar name={user.name} />
            <span className="min-w-0">
              <span className="block truncate text-heading">{user.name}</span>
              <span className="block truncate text-small text-sub">{roleLine}</span>
            </span>
          </Link>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center gap-2 border-b border-line bg-panel px-4 py-2 md:mb-1 md:border-0 md:bg-transparent md:px-1 md:py-0">
            <Link
              href="/"
              className={cn(
                'flex items-center gap-2 font-display text-heading md:hidden',
                focusRing,
              )}
            >
              <Logo size={24} /> TimeLAB
            </Link>
            <div className="ms-auto flex items-center gap-2">
              <form
                action={setLocale}
                className="flex rounded-ctl border border-line bg-panel p-0.5"
              >
                {(['fr', 'en'] as const).map((l) => (
                  <button
                    key={l}
                    name="locale"
                    value={l}
                    aria-pressed={locale === l}
                    aria-label={`${t('common.language')}: ${l.toUpperCase()}`}
                    className={cn(
                      'h-9 rounded-lg px-2.5 text-small font-semibold md:h-8',
                      locale === l ? 'bg-ink text-panel' : 'text-sub hover:text-ink',
                      focusRing,
                    )}
                  >
                    {l.toUpperCase()}
                  </button>
                ))}
              </form>
              <form action={setTheme}>
                <input type="hidden" name="theme" value={dark ? 'light' : 'dark'} />
                <button
                  className={iconButton}
                  aria-label={dark ? t('ui.shell.toLight') : t('ui.shell.toDark')}
                  title={dark ? t('ui.shell.toLight') : t('ui.shell.toDark')}
                >
                  {dark ? <SunIcon /> : <MoonIcon />}
                </button>
              </form>
              <Link
                href="/notifications"
                className={cn(iconButton, 'relative')}
                aria-label={
                  unread > 0
                    ? `${t('ui.shell.notifications')} · ${t('notify.unreadCount', { count: unread })}`
                    : t('ui.shell.notifications')
                }
              >
                <BellIcon />
                {unread > 0 && (
                  <span
                    data-testid="unread-badge"
                    className="absolute -end-1 -top-1 min-w-5 rounded-full bg-pri px-1 text-center text-[11px] font-bold leading-5 text-white"
                  >
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </Link>
            </div>
          </header>
          <main
            id="content"
            // Room under the last rows for the floating setup guide while it is shown.
            className={cn('flex-1 p-4 md:p-3', setupOpen ? 'pb-40 md:pb-24' : 'pb-24 md:pb-6')}
          >
            {children}
          </main>
        </div>
      </div>
      {setupOpen && setup && (
        <SetupPill steps={setup.map(({ key, done, note }) => ({ key, done, note }))} />
      )}
      <TabBar links={links} label={t('ui.shell.tabBar')} moreLabel={t('ui.shell.more')} />
    </ToastProvider>
  );
}
