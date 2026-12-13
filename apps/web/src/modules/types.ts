import type { Role } from '@timelab/contracts';

/** One menu entry. Each module declares its own in its nav.ts; the shell reads them all. */
export type NavItem = {
  href: string;
  /** "<namespace>.<key>" in the module's message file, e.g. "structure.nav.structure". */
  label: string;
  /** Roles that see the entry; empty = every signed-in user. */
  roles: Role[];
  /** Hide the entry until the feature works (README: merge every day, keep unfinished screens off the menu). */
  enabled: boolean;
  order: number;
};
