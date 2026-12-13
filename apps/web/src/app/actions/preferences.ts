'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { isLocale } from '@timelab/i18n';
import { secureCookie } from '@/lib/cookies';

const YEAR = 60 * 60 * 24 * 365;

export async function setTheme(formData: FormData) {
  const theme = formData.get('theme') === 'dark' ? 'dark' : 'light';
  (await cookies()).set('theme', theme, { ...secureCookie, maxAge: YEAR });
  revalidatePath('/', 'layout');
}

export async function setLocale(formData: FormData) {
  const locale = formData.get('locale');
  if (isLocale(locale)) (await cookies()).set('locale', locale, { ...secureCookie, maxAge: YEAR });
  revalidatePath('/', 'layout');
}
