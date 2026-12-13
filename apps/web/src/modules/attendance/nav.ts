import type { NavItem } from '../types';

export const nav: NavItem[] = [
  {
    href: '/attendance',
    label: 'attendance.nav.attendance',
    roles: ['PROFESSOR', 'STUDENT', 'SCOLARITE'],
    enabled: true,
    order: 60,
  },
];
