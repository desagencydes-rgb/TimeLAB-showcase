import { cookies } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import { DEFAULT_LOCALE, getMessages, isLocale } from '@timelab/i18n';

// Locale order (FR-…): user setting → cookie → default. M2 adds the user setting with real auth.
export default getRequestConfig(async () => {
  const fromCookie = (await cookies()).get('locale')?.value;
  const locale = isLocale(fromCookie) ? fromCookie : DEFAULT_LOCALE;
  return { locale, messages: getMessages(locale) };
});
