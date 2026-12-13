// Violation messages for people (D2-M4-01). Owner: M4.
// check() returns raw params (minutes, day codes); this turns them into what the FR/EN messages
// in packages/i18n/messages/<locale>/rules.json print: "5 h 15", "mardi", "Tuesday".
import type { Day, Violation } from '@timelab/contracts';

const DAY_NAMES: Record<'fr' | 'en', Record<Day, string>> = {
  fr: {
    MON: 'lundi',
    TUE: 'mardi',
    WED: 'mercredi',
    THU: 'jeudi',
    FRI: 'vendredi',
    SAT: 'samedi',
    SUN: 'dimanche',
  },
  en: {
    MON: 'Monday',
    TUE: 'Tuesday',
    WED: 'Wednesday',
    THU: 'Thursday',
    FRI: 'Friday',
    SAT: 'Saturday',
    SUN: 'Sunday',
  },
};

export const dayName = (day: Day, locale: 'fr' | 'en') => DAY_NAMES[locale][day] ?? day;

/** 315 → "5 h 15", 240 → "4 h", 45 → "45 min". */
export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

/** Decimal hours, with a comma in French: 24.5 → "24,5". */
const num = (n: number, locale: 'fr' | 'en') =>
  locale === 'fr' ? String(n).replace('.', ',') : String(n);

/** The params of a violation, ready for its message in this locale. */
export function messageParams(v: Violation, locale: 'fr' | 'en'): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, value] of Object.entries(v.params)) {
    if (k === 'day' && typeof value === 'string') out[k] = dayName(value as Day, locale);
    else if ((k === 'minutes' || k === 'limit') && typeof value === 'number')
      out[k] = duration(value);
    else if (typeof value === 'number') out[k] = num(value, locale);
    else out[k] = value;
  }
  return out;
}
