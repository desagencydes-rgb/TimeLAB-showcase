'use server';
// CSV import actions (D2-M2-03). Owner: M2. The check and the import both read the uploaded
// file again on the server: the import never trusts a report the browser kept.
import { revalidatePath } from 'next/cache';
import { CSV_TEMPLATE_NAMES, type CsvTemplateName } from '@timelab/contracts';
import { requireRole } from '@/modules/accounts';
import { audit } from '@/modules/audit';
import { MAX_BYTES } from './csv';
import { runImport, type ImportReport } from './run';

const IMPORTERS = ['COORDINATOR', 'DIRECTION', 'ADMIN_ACTING'] as const;

async function handle(formData: FormData, commit: boolean): Promise<ImportReport> {
  const user = await requireRole([...IMPORTERS]);
  const template = formData.get('template');
  const file = formData.get('file');
  if (typeof template !== 'string' || !(CSV_TEMPLATE_NAMES as readonly string[]).includes(template))
    return { ok: false, errors: [{ row: 0, code: 'MISSING_COLUMN' }] };
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, errors: [{ row: 0, code: 'EMPTY' }] };
  if (file.size > MAX_BYTES) return { ok: false, errors: [{ row: 0, code: 'TOO_LONG' }] };

  const report = await runImport(
    user,
    template as CsvTemplateName,
    await file.text(),
    file.size,
    commit,
  );
  if (commit && !report.ok)
    await audit({
      actorId: user.id,
      action: 'import.refused',
      entity: 'Import',
      entityId: template,
      after: { errors: report.errors.length },
    });
  if (commit && report.ok) revalidatePath('/', 'layout');
  return report;
}

export async function checkImportAction(formData: FormData): Promise<ImportReport> {
  return handle(formData, false);
}

export async function commitImportAction(formData: FormData): Promise<ImportReport> {
  return handle(formData, true);
}
