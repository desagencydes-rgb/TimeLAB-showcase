'use client';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Tabs } from '@timelab/ui';

const TABS = [
  { href: '/structure', key: 'tree' },
  { href: '/structure/teaching', key: 'teaching' },
  { href: '/structure/professors', key: 'professors' },
  { href: '/structure/rooms', key: 'rooms' },
  { href: '/structure/semesters', key: 'semesters' },
] as const;

export function StructureTabs() {
  const t = useTranslations('structure.tabs');
  const path = usePathname();
  return (
    <Tabs
      label={t('label')}
      items={TABS.map((x) => ({
        href: x.href,
        label: t(x.key),
        active: x.href === '/structure' ? path === '/structure' : path.startsWith(x.href),
      }))}
    />
  );
}
