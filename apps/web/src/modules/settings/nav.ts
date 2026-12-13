import type { NavItem } from '../types';

export const nav: NavItem[] = [
  {
    href: '/settings',
    label: 'settings.nav.settings',
    roles: ['DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER'],
    enabled: true,
    order: 80,
  },
];
