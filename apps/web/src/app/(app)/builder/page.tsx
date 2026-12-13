// Weekly builder (D2-M3-02…03, D3-M3-01…03, S-07…S-10, u01). Owner: M3.
import Link from 'next/link';
import { forbidden } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Card, EmptyState, buttonClass } from '@timelab/ui';
import { requireRole } from '@/modules/accounts';
import { currentSemester, loadBuilder, writableClasses } from '@/modules/builder/load';
import { BuilderView } from '@/modules/builder/ui/BuilderView';
import { ClassPicker } from '@/modules/builder/ui/ClassPicker';

export default async function BuilderPage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string }>;
}) {
  const user = await requireRole(['COORDINATOR', 'DIRECTION', 'ADMIN_ACTING']);
  const t = await getTranslations('builder');
  const [classes, semester] = await Promise.all([writableClasses(user), currentSemester()]);

  const empty = (key: 'noSemester' | 'noClass', href: string) => (
    <div className="space-y-4">
      <h1 className="font-display text-display">{t('title')}</h1>
      <Card>
        <EmptyState
          title={t(`${key}.title`)}
          action={
            <Link href={href} className={buttonClass('pri')}>
              {t(`${key}.action`)}
            </Link>
          }
        >
          {t(`${key}.body`)}
        </EmptyState>
      </Card>
    </div>
  );
  if (!semester) return empty('noSemester', '/structure/semesters');
  if (classes.length === 0) return empty('noClass', '/structure');

  const wanted = (await searchParams).class;
  const classId = classes.some((c) => c.id === wanted) ? wanted! : classes[0]!.id;
  const data = await loadBuilder(user, classId, semester.id);
  if (!data) forbidden();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-display">
          {data.classCode} · {semester.code}
        </h1>
        <div className="ms-auto">
          <ClassPicker classes={classes} value={classId} basePath="/builder" />
        </div>
      </div>
      <BuilderView key={`${data.timetableId}-${data.open.length}`} data={data} />
    </div>
  );
}
