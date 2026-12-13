// One message file per module and language: messages/<locale>/<module>.json.
// Each module's owner edits only their own files. A new module adds its two imports here.
import fr_common from '../messages/fr/common.json';
import en_common from '../messages/en/common.json';
import fr_accounts from '../messages/fr/accounts.json';
import en_accounts from '../messages/en/accounts.json';
import fr_import from '../messages/fr/import.json';
import en_import from '../messages/en/import.json';
import fr_notify from '../messages/fr/notify.json';
import en_notify from '../messages/en/notify.json';
import fr_audit from '../messages/fr/audit.json';
import en_audit from '../messages/en/audit.json';
import fr_attendance from '../messages/fr/attendance.json';
import en_attendance from '../messages/en/attendance.json';
import fr_structure from '../messages/fr/structure.json';
import en_structure from '../messages/en/structure.json';
import fr_builder from '../messages/fr/builder.json';
import en_builder from '../messages/en/builder.json';
import fr_views from '../messages/fr/views.json';
import en_views from '../messages/en/views.json';
import fr_requests from '../messages/fr/requests.json';
import en_requests from '../messages/en/requests.json';
import fr_settings from '../messages/fr/settings.json';
import en_settings from '../messages/en/settings.json';
import fr_rules from '../messages/fr/rules.json';
import en_rules from '../messages/en/rules.json';
import fr_dev from '../messages/fr/dev.json';
import en_dev from '../messages/en/dev.json';
import fr_demo from '../messages/fr/demo.json';
import fr_setup from '../messages/fr/setup.json';
import en_demo from '../messages/en/demo.json';
import en_setup from '../messages/en/setup.json';
import fr_mfa from '../messages/fr/mfa.json';
import en_mfa from '../messages/en/mfa.json';
import fr_mail from '../messages/fr/mail.json';
import en_mail from '../messages/en/mail.json';
import fr_ui from '../messages/fr/ui.json';
import en_ui from '../messages/en/ui.json';

export const LOCALES = ['fr', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'fr';

const messages = {
  fr: {
    common: fr_common,
    accounts: fr_accounts,
    import: fr_import,
    notify: fr_notify,
    audit: fr_audit,
    attendance: fr_attendance,
    structure: fr_structure,
    builder: fr_builder,
    views: fr_views,
    requests: fr_requests,
    settings: fr_settings,
    rules: fr_rules,
    dev: fr_dev,
    demo: fr_demo,
    setup: fr_setup,
    mfa: fr_mfa,
    mail: fr_mail,
    ui: fr_ui,
  },
  en: {
    common: en_common,
    accounts: en_accounts,
    import: en_import,
    notify: en_notify,
    audit: en_audit,
    attendance: en_attendance,
    structure: en_structure,
    builder: en_builder,
    views: en_views,
    requests: en_requests,
    settings: en_settings,
    rules: en_rules,
    dev: en_dev,
    demo: en_demo,
    setup: en_setup,
    mfa: en_mfa,
    mail: en_mail,
    ui: en_ui,
  },
};

export function getMessages(locale: Locale) {
  return messages[locale];
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}
