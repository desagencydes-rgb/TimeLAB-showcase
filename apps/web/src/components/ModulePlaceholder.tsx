import { getTranslations } from 'next-intl/server';
import { Card, Chip } from '@timelab/ui';

/** Shown until the owner replaces the page. Delete it from your page when you start. */
export async function ModulePlaceholder({
  ns,
  owner,
  tasks,
}: {
  ns: string;
  owner: string;
  tasks: string;
}) {
  const t = await getTranslations();
  return (
    <div className="space-y-4">
      <h1 className="font-display text-display">{t(`${ns}.title`)}</h1>
      <Card className="space-y-2">
        <p className="text-sub">{t('common.comingSoon')}</p>
        <p className="flex items-center gap-2">
          <span className="text-small text-mute">{t('common.owner')}</span>
          <Chip tone="pri">{owner}</Chip>
          <span className="text-small text-mute">{tasks}</span>
        </p>
      </Card>
    </div>
  );
}
