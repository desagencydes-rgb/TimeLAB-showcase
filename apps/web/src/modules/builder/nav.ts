import type { NavItem } from '../types';

export const nav: NavItem[] = [
  {
    href: '/builder',
    label: 'builder.nav.builder',
    roles: ['COORDINATOR', 'DIRECTION', 'ADMIN_ACTING'],
    enabled: true,
    order: 20,
  },
];
