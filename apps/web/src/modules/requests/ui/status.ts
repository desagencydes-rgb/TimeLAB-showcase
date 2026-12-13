import type { ChipTone } from '@timelab/ui';

export const statusTone: Record<string, ChipTone> = {
  PENDING: 'warn',
  SUBMITTED: 'warn',
  APPROVED: 'pri',
  APPLIED: 'ok',
  REJECTED: 'bad',
  CHANGES_REQUESTED: 'bad',
  WITHDRAWN: 'neutral',
  EXPIRED: 'neutral',
};
