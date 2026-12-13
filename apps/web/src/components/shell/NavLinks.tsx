'use client';
// Active-state menu links. The labels are translated on the server and passed in.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn, focusRing } from '@timelab/ui';
import { NavIcon } from './icons';

export type ShellLink = { href: string; label: string };

const isActive = (pathname: string, href: string) =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

/** Sidebar list (md and up), as in u01/u03. */
export function SideNav({ links, label }: { links: ShellLink[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="flex flex-col gap-0.5">
      {links.map((l) => {
        const active = isActive(pathname, l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-ctl px-3 py-2 text-[14px] font-medium transition-colors',
              active
                ? 'bg-[color:var(--side-on-bg)] text-[color:var(--side-on-ink)]'
                : 'text-[color:var(--side-ink)] hover:bg-panel2',
              focusRing,
            )}
          >
            <NavIcon
              href={l.href}
              className={
                active ? 'text-[color:var(--side-on-ink)]' : 'text-[color:var(--side-mute)]'
              }
            />
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Bottom tab bar under 768 px: the first four entries, the rest under "More". */
export function TabBar({
  links,
  label,
  moreLabel,
}: {
  links: ShellLink[];
  label: string;
  moreLabel: string;
}) {
  const pathname = usePathname();
  const direct = links.length > 5 ? links.slice(0, 4) : links;
  const rest = links.length > 5 ? links.slice(4) : [];
  const restActive = rest.some((l) => isActive(pathname, l.href));
  const tab = (active: boolean) =>
    cn(
      'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10.5px] font-semibold',
      active ? 'text-pri' : 'text-sub',
      focusRing,
    );
  return (
    <nav
      aria-label={label}
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {direct.map((l) => {
        const active = isActive(pathname, l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? 'page' : undefined}
            className={tab(active)}
          >
            <NavIcon href={l.href} />
            <span className="max-w-full truncate">{l.label}</span>
          </Link>
        );
      })}
      {rest.length > 0 && (
        <details key={pathname} className="group relative flex flex-1">
          <summary
            className={cn(
              tab(restActive),
              'cursor-pointer list-none [&::-webkit-details-marker]:hidden',
            )}
          >
            <NavIcon href="more" />
            <span>{moreLabel}</span>
          </summary>
          <div className="absolute bottom-full end-2 mb-2 w-56 rounded-card border border-line bg-panel p-1.5 shadow-card">
            {rest.map((l) => {
              const active = isActive(pathname, l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-ctl px-3 py-2.5 text-body font-medium',
                    active ? 'bg-pri-50 text-pri' : 'text-ink hover:bg-panel2',
                    focusRing,
                  )}
                >
                  <NavIcon href={l.href} />
                  {l.label}
                </Link>
              );
            })}
          </div>
        </details>
      )}
    </nav>
  );
}
