import type { NavItem } from '../types';

export const nav: NavItem[] = [
  {
    href: '/structure',
    label: 'structure.nav.structure',
    roles: ['COORDINATOR', 'DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER'],
    enabled: true,
    order: 30,
  },
];
