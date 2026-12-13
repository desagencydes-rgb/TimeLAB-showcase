import type { NavItem } from '../types';

export const nav: NavItem[] = [
  {
    href: '/audit',
    label: 'audit.nav.audit',
    roles: ['DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER'],
    enabled: true,
    order: 90,
  },
];
