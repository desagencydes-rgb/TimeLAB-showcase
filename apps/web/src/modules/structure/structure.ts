// Wiring of the structure API to the real permission resolver and audit log. Owner: M3.
import 'server-only';
import { audit } from '@/modules/audit';
import { resolveScopeAncestors } from '@/modules/accounts';
import type { StructureDeps } from './structure-core';

export const structureDeps: StructureDeps = { resolveAncestors: resolveScopeAncestors, audit };
