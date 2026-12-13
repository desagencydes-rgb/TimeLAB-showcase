import type { NavItem } from '../types';

export const nav: NavItem[] = [
  {
    href: '/admin/accounts',
    label: 'accounts.nav.accounts',
    roles: ['DIRECTION', 'ADMIN_ACTING', 'SCOLARITE'],
    enabled: true,
    order: 50,
  },
  {
    href: '/account',
    label: 'accounts.nav.myAccount',
    roles: [
      'DIRECTION',
      'ADMIN_ACTING',
      'ADMIN_VIEWER',
      'SCOLARITE',
      'COORDINATOR',
      'PROFESSOR',
      'STUDENT',
    ],
    enabled: true,
    order: 95,
  },
];
