// Password policy (ASVS V2.1, NIST 800-63B): length 12–128, any characters, no composition
// rules; refuse the 10 000 most common passwords and passwords built on the user's own email
// or name. Used by sign-up and by /set-password (invite and reset). Owner: M1.
import { COMMON_PASSWORDS } from './common-passwords';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password';

export type PasswordProblem = 'TOO_SHORT' | 'TOO_LONG' | 'COMMON' | 'PERSONAL';

let common: Set<string> | undefined;
const commonSet = () => (common ??= new Set(COMMON_PASSWORDS.map((p) => p.toLowerCase())));

const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** Returns the first problem with the password, or null when it is acceptable. */
export function checkPasswordPolicy(
  password: string,
  person: { email?: string | null; name?: string | null } = {},
): PasswordProblem | null {
  // Length in code points, so an emoji or an accented letter counts as one character.
  const length = [...password].length;
  if (length < PASSWORD_MIN_LENGTH) return 'TOO_SHORT';
  if (length > PASSWORD_MAX_LENGTH) return 'TOO_LONG';

  const folded = fold(password);
  if (commonSet().has(folded)) return 'COMMON';

  // The password may not contain the email, its local part, or any word of the name
  // (words of 3+ letters, ignoring case and accents).
  const personal: string[] = [];
  const email = person.email?.trim();
  if (email) {
    personal.push(fold(email));
    const local = email.split('@')[0] ?? '';
    personal.push(fold(local));
    personal.push(...fold(local).split(/[^a-z0-9]+/));
  }
  if (person.name) personal.push(...fold(person.name).split(/[^a-z0-9]+/));
  if (personal.some((part) => part.length >= 3 && folded.includes(part))) return 'PERSONAL';

  return null;
}
