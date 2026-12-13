// Settings. Owner: M4 (D3-M4-04 adds the 60 s cache and changes through change requests).
// STUB from the foundation: reads the Setting row or falls back to the default.
import 'server-only';
import { prisma } from '@timelab/db';
import { SETTING_DEFAULTS, type GetSettingFn } from '@timelab/contracts';

export const getSetting: GetSettingFn = async <T>(key: string) => {
  const row = await prisma.setting.findUnique({ where: { key } });
  if (row) return row.value as T;
  return (SETTING_DEFAULTS as Record<string, unknown>)[key] as T;
};
