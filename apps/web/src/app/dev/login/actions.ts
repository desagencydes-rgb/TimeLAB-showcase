'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@timelab/db';
import { DEV_USER_COOKIE } from '@/modules/accounts/session';
import { isDevLoginEnabled } from '@/lib/dev-login';
import { secureCookie } from '@/lib/cookies';

export async function devLogin(formData: FormData) {
  if (!isDevLoginEnabled()) throw new Error('Development login is disabled');
  const id = String(formData.get('userId') ?? '');
  // The same rule as the page: only a demo persona, whatever id the form sends.
  const user = await prisma.user.findUnique({ where: { id }, select: { email: true } });
  if (!user?.email.endsWith('@demo.test')) throw new Error('Not a demo account');
  (await cookies()).set(DEV_USER_COOKIE, id, { ...secureCookie, sameSite: 'strict' });
  redirect('/');
}

export async function devLogout() {
  (await cookies()).delete(DEV_USER_COOKIE);
  redirect('/dev/login');
}
