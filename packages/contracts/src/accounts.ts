// Input schemas for accounts. Owned by M2.
import { z } from 'zod';
import { Role, ScopeType } from './enums';

export const SignUpInput = z
  .object({
    name: z.string().trim().min(2).max(120),
    email: z.email(),
    // Same limits as @timelab/security (PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH).
    password: z.string().min(12).max(128),
    passwordConfirm: z.string(),
  })
  .refine((v) => v.password === v.passwordConfirm, { path: ['passwordConfirm'] });

export const RoleRequestInput = z.object({
  role: Role,
  scopeType: ScopeType,
  scopeId: z.string().nullish(),
  idType: z.enum(['CNE', 'STAFF']),
  idNumber: z.string().trim().min(3).max(32),
});

export const AccountDecisionInput = z.object({
  assignmentId: z.string(),
  decision: z.enum(['APPROVE', 'REJECT', 'MORE_INFO']),
  note: z.string().trim().max(2000).optional(),
  identityChecked: z.boolean().default(false),
  narrowedScope: z.object({ scopeType: ScopeType, scopeId: z.string().nullish() }).optional(),
});

export type SignUpInput = z.infer<typeof SignUpInput>;
export type RoleRequestInput = z.infer<typeof RoleRequestInput>;
export type AccountDecisionInput = z.infer<typeof AccountDecisionInput>;

/** The signed-in user as every module sees it. */
export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  locale: 'fr' | 'en';
  status: 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';
  roles: { role: Role; scopeType: ScopeType; scopeId: string | null }[];
};
