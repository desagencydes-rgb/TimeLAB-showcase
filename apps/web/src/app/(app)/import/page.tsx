// CSV import (D2-M2-03, S-06, FR-12): coordinators for their filière, Direction and acting
// administrators for the whole school. Owner: M2.
import { getTranslations } from 'next-intl/server';
import { requireRole } from '@/modules/accounts';
import { ImportWizard } from '@/modules/import/ui/ImportWizard';

export default async function ImportPage() {
  await requireRole(['COORDINATOR', 'DIRECTION', 'ADMIN_ACTING']);
  const t = await getTranslations('import');
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="font-display text-display">{t('title')}</h1>
        <p className="text-sub">{t('intro')}</p>
      </div>
      <ImportWizard />
    </div>
  );
}
