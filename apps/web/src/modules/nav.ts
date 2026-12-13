// Menu registry: one import per module. Owners edit only their own nav.ts.
import type { CurrentUser } from '@timelab/contracts';
import { nav as accounts } from './accounts/nav';
import { nav as attendance } from './attendance/nav';
import { nav as audit } from './audit/nav';
import { nav as builder } from './builder/nav';
import { nav as importNav } from './import/nav';
import { nav as notify } from './notify/nav';
import { nav as requests } from './requests/nav';
import { nav as settings } from './settings/nav';
import { nav as structure } from './structure/nav';
import { nav as views } from './views/nav';
import type { NavItem } from './types';

const ALL: NavItem[] = [
  ...views,
  ...builder,
  ...structure,
  ...importNav,
  ...requests,
  ...accounts,
  ...attendance,
  ...notify,
  ...settings,
  ...audit,
];

export function navFor(user: CurrentUser): NavItem[] {
  const mine = new Set(user.roles.map((r) => r.role));
  return ALL.filter(
    (i) => i.enabled && (i.roles.length === 0 || i.roles.some((r) => mine.has(r))),
  ).sort((a, b) => a.order - b.order);
}
