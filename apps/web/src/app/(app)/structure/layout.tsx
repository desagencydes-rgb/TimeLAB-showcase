import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { StructureTabs } from '@/modules/structure/ui/StructureTabs';

export default async function StructureLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('structure');
  return (
    <div className="space-y-5">
      <h1 className="font-display text-display">{t('title')}</h1>
      <StructureTabs />
      {children}
    </div>
  );
}
