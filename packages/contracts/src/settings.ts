// Setting keys and defaults (document 04, section B). The seed writes these; getSetting falls back to them.
export const SETTING_DEFAULTS = {
  'rules.dailyLimitMinutes.default': 240,
  'rules.dailyLimit.countedTypes': ['CM', 'TD', 'TP', 'RATTRAPAGE', 'REMOTE'],
  'rules.weeklyLoadCheck': false,
  'rules.remoteCapPercent': 30,
  'rules.remoteWarnMarginPoints': 2,
  'rules.tpMayBeRemote': true,
  'requests.expiryDays': 7,
  'accounts.approvers.studentProfessor': 1,
  'accounts.approvers.coordinatorAdmin': 2,
  'accounts.escalationWorkingDays': 3,
  'accounts.rejectedRetentionDays': 30,
  'accounts.allowedEmailDomains': [] as string[],
  'accounts.cneRegex': '^[A-Za-z][0-9]{9}$',
  // Roles that must use two-factor sign-in on top of DIRECTION, ADMIN_ACTING, SCOLARITE and
  // COORDINATOR, which always must (D2-M1-01). This list can only add roles.
  'accounts.twoFactor.extraRoles': [] as string[],
  'absences.thresholdsHours': [8, 10, 14, 16, 20],
  'absences.countingPeriod': 'SEMESTER',
  'absences.missedSessionMinutes': 105,
  'absences.lateBecomesAbsentMinutes': 15,
  'absences.justificationWindowHours': 48,
  'attendance.editWindowHours': 48,
  'rooms.optional': true,
  'i18n.languages': ['fr', 'en'],
  'ai.enabled': false,
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;
