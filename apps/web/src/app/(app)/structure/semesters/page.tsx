// Sessions (D2-M3-01; Semester in the code): the autumn and spring halves of the year, shared by every
// filière and year. Only one is active: the builder and the views open on it. Owner: M3.
import { getFormatter, getTranslations } from 'next-intl/server';
import { SEMESTER_HALVES } from '@timelab/contracts';
import { prisma } from '@timelab/db';
import { Chip } from '@timelab/ui';
import { requireRole } from '@/modules/accounts';
import { writesSchool } from '@/modules/structure/access';
import { EntityTable } from '@/modules/structure/ui/EntityTable';

const iso = (d: Date) => d.toISOString().slice(0, 10);

export default async function SemestersPage() {
  const user = await requireRole(['COORDINATOR', 'DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER']);
  const t = await getTranslations('structure');
  const format = await getFormatter();
  const semesters = await prisma.semester.findMany({ orderBy: { start: 'desc' } });
  const edit = writesSchool(user);
  const day = (d: Date) => format.dateTime(d, { dateStyle: 'medium', timeZone: 'UTC' });
  const noneActive = semesters.length > 0 && !semesters.some((s) => s.active);
  return (
    <div className="space-y-3">
      {noneActive && (
        <p
          role="status"
          data-testid="no-active-semester"
          className="rounded-ctl border border-warn bg-warn-50 px-3 py-2 text-small"
        >
          {t('semesters.noneActive')}
        </p>
      )}
      <EntityTable
        entity="semester"
        testId="semesters"
        title={t('semesters.title')}
        description={t('semesters.hint')}
        columns={[
          t('fields.code'),
          t('fields.name'),
          t('fields.half'),
          t('fields.dates'),
          t('fields.weeks'),
          '',
        ]}
        rows={semesters.map((s) => ({
          id: s.id,
          cells: [
            s.code,
            s.name,
            t(`semesterHalf.${s.half}`),
            `${day(s.start)} → ${day(s.end)}`,
            String(s.weeks),
            s.active ? (
              <Chip key="a" tone="ok">
                {t('semesters.active')}
              </Chip>
            ) : (
              ''
            ),
          ],
          values: {
            code: s.code,
            name: s.name,
            half: s.half,
            start: iso(s.start),
            end: iso(s.end),
            weeks: String(s.weeks),
            active: s.active,
          },
        }))}
        fields={[
          {
            key: 'code',
            label: t('fields.code'),
            kind: 'text',
            required: true,
            hint: t('fields.semesterCodeHint'),
          },
          { key: 'name', label: t('fields.name'), kind: 'text', required: true },
          {
            key: 'half',
            label: t('fields.half'),
            kind: 'select',
            required: true,
            hint: t('fields.halfHint'),
            options: SEMESTER_HALVES.map((h) => ({ value: h, label: t(`semesterHalf.${h}`) })),
          },
          { key: 'start', label: t('fields.start'), kind: 'date', required: true },
          { key: 'end', label: t('fields.end'), kind: 'date', required: true },
          {
            key: 'weeks',
            label: t('fields.weeks'),
            kind: 'number',
            required: true,
            hint: t('fields.weeksHint'),
          },
          { key: 'active', label: t('fields.activeSemester'), kind: 'checkbox' },
        ]}
        defaults={{ weeks: '14', half: 'AUTUMN', active: semesters.length === 0 }}
        canCreate={edit}
        canEdit={edit}
        emptyText={t('empty.semesters')}
      />
    </div>
  );
}
