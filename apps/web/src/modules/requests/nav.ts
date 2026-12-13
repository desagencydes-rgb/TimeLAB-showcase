import type { NavItem } from '../types';

export const nav: NavItem[] = [
  {
    href: '/requests',
    label: 'requests.nav.requests',
    roles: ['DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER', 'COORDINATOR'],
    enabled: true,
    order: 40,
  },
];
