// Professors and professor types (D2-M3-01). Owner: M3.
// The staff number links a professor to the account they sign up with (account review).
import { getTranslations } from 'next-intl/server';
import { prisma } from '@timelab/db';
import { requireRole } from '@/modules/accounts';
import { writesSchool, writesShared } from '@/modules/structure/access';
import { EntityTable } from '@/modules/structure/ui/EntityTable';

export default async function ProfessorsPage() {
  const user = await requireRole(['COORDINATOR', 'DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER']);
  const t = await getTranslations('structure');
  const [types, professors] = await Promise.all([
    prisma.professorType.findMany({ orderBy: { code: 'asc' } }),
    prisma.professor.findMany({
      orderBy: { name: 'asc' },
      include: { type: true, user: { select: { status: true } } },
    }),
  ]);
  const hours = (min: number) => `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60}` : ''}`;
  return (
    <div className="space-y-5">
      <EntityTable
        entity="professor"
        testId="professors"
        title={t('professors.title')}
        description={t('professors.hint')}
        columns={[
          t('fields.name'),
          t('fields.professorType'),
          t('fields.staffNumber'),
          t('fields.email'),
          t('fields.account'),
        ]}
        rows={professors.map((p) => ({
          id: p.id,
          cells: [
            p.name,
            p.type.name,
            p.staffNumber ?? '—',
            p.email ?? '—',
            p.user ? t('professors.linked') : t('professors.notLinked'),
          ],
          values: {
            name: p.name,
            typeId: p.typeId,
            staffNumber: p.staffNumber ?? '',
            email: p.email ?? '',
          },
        }))}
        fields={[
          {
            key: 'name',
            label: t('fields.name'),
            kind: 'text',
            required: true,
            hint: t('fields.professorNameHint'),
          },
          {
            key: 'typeId',
            label: t('fields.professorType'),
            kind: 'select',
            required: true,
            options: types.map((x) => ({
              value: x.id,
              label: `${x.name} (${hours(x.dailyLimitMinutes)}/j)`,
            })),
          },
          {
            key: 'staffNumber',
            label: t('fields.staffNumber'),
            kind: 'text',
            hint: t('fields.staffNumberHint'),
          },
          { key: 'email', label: t('fields.email'), kind: 'email' },
        ]}
        defaults={{ typeId: types[0]?.id ?? '' }}
        canCreate={writesShared(user) && types.length > 0}
        canEdit={writesShared(user)}
        emptyText={types.length ? t('empty.professors') : t('empty.professorsNeedType')}
      />
      <EntityTable
        entity="professorType"
        testId="professor-types"
        title={t('professorTypes.title')}
        description={t('professorTypes.hint')}
        columns={[t('fields.code'), t('fields.name'), t('fields.dailyLimit')]}
        rows={types.map((x) => ({
          id: x.id,
          cells: [x.code, x.name, hours(x.dailyLimitMinutes)],
          values: { code: x.code, name: x.name, dailyLimitMinutes: String(x.dailyLimitMinutes) },
        }))}
        fields={[
          { key: 'code', label: t('fields.code'), kind: 'text', required: true },
          { key: 'name', label: t('fields.name'), kind: 'text', required: true },
          {
            key: 'dailyLimitMinutes',
            label: t('fields.dailyLimitMinutes'),
            kind: 'number',
            required: true,
            hint: t('fields.dailyLimitHint'),
          },
        ]}
        defaults={{ dailyLimitMinutes: '240' }}
        canCreate={writesSchool(user)}
        canEdit={writesSchool(user)}
        emptyText={t('empty.professorTypes')}
      />
    </div>
  );
}
