// Published timetables per role (D3-M3-04, S-13, u04, u07). Owner: M3.
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { Card, Chip, EmptyState, cn, focusRing } from '@timelab/ui';
import { requireUser } from '@/modules/accounts';
import { currentSemester } from '@/modules/builder/load';
import { ClassPicker } from '@/modules/builder/ui/ClassPicker';
import {
  activeSlots,
  classWeek,
  professorWeek,
  readableClasses,
  studentWeek,
} from '@/modules/views/load';
import { WeekView } from '@/modules/views/ui/WeekView';

export default async function TimetablePage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string; v?: string }>;
}) {
  const user = await requireUser();
  const t = await getTranslations('views');
  const format = await getFormatter();
  const semester = await currentSemester();
  if (!semester)
    return (
      <div className="space-y-4">
        <h1 className="font-display text-display">{t('title')}</h1>
        <Card>
          <EmptyState title={t('empty.noSemester')} />
        </Card>
      </div>
    );

  const [slots, prof, student, classes] = await Promise.all([
    activeSlots(),
    professorWeek(user.id, semester.id),
    studentWeek(user.id, semester.id),
    readableClasses(user),
  ]);
  const sp = await searchParams;
  const classId = classes.some((c) => c.id === sp.class) ? sp.class! : classes[0]?.id;
  const week = classId ? await classWeek(classId, semester.id, Number(sp.v) || undefined) : null;
  const cls = classes.find((c) => c.id === classId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-display text-display">{t('title')}</h1>
        <Chip tone="neutral">{semester.name}</Chip>
      </div>

      {prof && (
        <section className="space-y-3">
          <h2 className="text-title">{t('professorTitle')}</h2>
          <WeekView slots={slots} items={prof.items} showClass emptyText={t('empty.professor')} />
        </section>
      )}
      {student && (
        <section className="space-y-3">
          <h2 className="text-title">{t('studentTitle', { cls: student.classCode })}</h2>
          <WeekView slots={slots} items={student.items} emptyText={t('empty.student')} />
        </section>
      )}
      {!prof && !student && classes.length === 0 && (
        <Card>
          <EmptyState title={t('empty.noProfile')} />
        </Card>
      )}

      {week && cls && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-title">
              {cls.code} · {cls.name}
            </h2>
            <div className="ms-auto">
              <ClassPicker classes={classes} value={cls.id} basePath="/timetable" />
            </div>
          </div>
          {week.versions.length > 0 && (
            <nav aria-label={t('version')} className="flex flex-wrap gap-2">
              {week.versions.map((v, i) => (
                <Link
                  key={v.number}
                  href={`/timetable?class=${cls.id}&v=${v.number}`}
                  aria-current={v.number === week.current ? 'page' : undefined}
                  className={cn('rounded-full', focusRing)}
                >
                  <Chip tone={v.number === week.current ? 'pri' : 'neutral'}>
                    {t('versionOf', {
                      n: v.number,
                      date: format.dateTime(new Date(v.publishedAt), { dateStyle: 'medium' }),
                      name: v.publisher,
                    })}
                    {i === 0 && ` · ${t('current')}`}
                  </Chip>
                </Link>
              ))}
            </nav>
          )}
          <WeekView slots={slots} items={week.items} emptyText={t('empty.class')} />
        </section>
      )}
    </div>
  );
}
