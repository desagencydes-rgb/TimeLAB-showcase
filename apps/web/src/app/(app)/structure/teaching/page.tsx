// Modules, elements, hour budgets and teaching assignments of one class (D2-M3-01). Owner: M3.
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { prisma } from '@timelab/db';
import { Card, EmptyState, buttonClass } from '@timelab/ui';
import { requireRole } from '@/modules/accounts';
import { ClassPicker } from '@/modules/builder/ui/ClassPicker';
import { structureClasses } from '@/modules/structure/access';
import { EntityTable } from '@/modules/structure/ui/EntityTable';

const TYPES = ['CM', 'TD', 'TP'] as const;

export default async function TeachingPage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string }>;
}) {
  const user = await requireRole(['COORDINATOR', 'DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER']);
  const t = await getTranslations('structure');
  const classes = await structureClasses(user);
  const sp = (await searchParams).class;
  const cls = classes.find((c) => c.id === sp) ?? classes[0];
  if (!cls)
    return (
      <Card>
        <EmptyState
          title={t('empty.noClass')}
          action={
            <Link href="/structure" className={buttonClass('pri')}>
              {t('tabs.tree')}
            </Link>
          }
        />
      </Card>
    );

  const [modules, groups, professors] = await Promise.all([
    prisma.module.findMany({
      where: { classId: cls.id },
      orderBy: { code: 'asc' },
      include: {
        elements: {
          orderBy: { code: 'asc' },
          include: {
            budgets: true,
            assignments: { include: { group: true, professor: true } },
          },
        },
      },
    }),
    prisma.group.findMany({ where: { classId: cls.id }, orderBy: { code: 'asc' } }),
    prisma.professor.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
  ]);
  const elements = modules.flatMap((m) => m.elements.map((e) => ({ ...e, module: m })));
  const typeOptions = TYPES.map((x) => ({ value: x, label: t(`sessionType.${x}`) }));
  const elementOptions = elements.map((e) => ({
    value: e.id,
    label: `${e.module.code} · ${e.name}`,
  }));
  const edit = cls.writable;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-sub">{t('teaching.intro')}</p>
        <ClassPicker classes={classes} value={cls.id} basePath="/structure/teaching" />
      </div>

      <EntityTable
        entity="module"
        testId="modules"
        title={t('teaching.modules')}
        columns={[t('fields.code'), t('fields.name'), t('fields.semesterIndex')]}
        rows={modules.map((m) => ({
          id: m.id,
          cells: [m.code, m.name, String(m.semesterIndex)],
          values: { code: m.code, name: m.name, semesterIndex: String(m.semesterIndex) },
        }))}
        fields={[
          {
            key: 'code',
            label: t('fields.code'),
            kind: 'text',
            required: true,
            hint: t('fields.moduleCodeHint'),
          },
          { key: 'name', label: t('fields.name'), kind: 'text', required: true },
          {
            key: 'semesterIndex',
            label: t('fields.semesterIndex'),
            kind: 'number',
            required: true,
          },
        ]}
        fixed={{ classId: cls.id }}
        defaults={{ semesterIndex: '1' }}
        canCreate={edit}
        canEdit={edit}
        emptyText={t('empty.modules')}
      />

      <EntityTable
        entity="element"
        testId="elements"
        title={t('teaching.elements')}
        description={t('teaching.elementsHint')}
        columns={[t('fields.name'), t('fields.code'), t('fields.module')]}
        rows={elements.map((e) => ({
          id: e.id,
          cells: [e.name, e.code, `${e.module.code} · ${e.module.name}`],
          values: { moduleId: e.moduleId, code: e.code, name: e.name },
        }))}
        fields={[
          {
            key: 'moduleId',
            label: t('fields.module'),
            kind: 'select',
            required: true,
            options: modules.map((m) => ({ value: m.id, label: `${m.code} · ${m.name}` })),
          },
          { key: 'code', label: t('fields.code'), kind: 'text', required: true },
          { key: 'name', label: t('fields.name'), kind: 'text', required: true },
        ]}
        defaults={{ moduleId: modules[0]?.id ?? '' }}
        canCreate={edit && modules.length > 0}
        canEdit={edit}
        emptyText={modules.length ? t('empty.elements') : t('empty.elementsNeedModule')}
      />

      <EntityTable
        entity="elementBudget"
        testId="budgets"
        title={t('teaching.budgets')}
        description={t('teaching.budgetsHint')}
        columns={[t('fields.element'), t('fields.type'), t('fields.hours')]}
        rows={elements.flatMap((e) =>
          e.budgets
            .sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type))
            .map((b) => ({
              id: b.id,
              cells: [e.name, b.type, `${b.hours} h`],
              values: { elementId: e.id, type: b.type, hours: String(b.hours) },
            })),
        )}
        fields={[
          {
            key: 'elementId',
            label: t('fields.element'),
            kind: 'select',
            required: true,
            options: elementOptions,
          },
          {
            key: 'type',
            label: t('fields.type'),
            kind: 'select',
            required: true,
            options: typeOptions,
          },
          { key: 'hours', label: t('fields.hours'), kind: 'number', required: true, step: 0.5 },
        ]}
        defaults={{ elementId: elements[0]?.id ?? '', type: 'CM' }}
        canCreate={edit && elements.length > 0}
        canEdit={edit}
        emptyText={t('empty.budgets')}
      />

      <EntityTable
        entity="teachingAssignment"
        testId="assignments"
        title={t('teaching.assignments')}
        description={t('teaching.assignmentsHint')}
        columns={[t('fields.element'), t('fields.type'), t('fields.group'), t('fields.professor')]}
        rows={elements.flatMap((e) =>
          e.assignments.map((a) => ({
            id: a.id,
            cells: [e.name, a.type, a.group.code, a.professor.name],
            values: {
              elementId: e.id,
              type: a.type,
              groupId: a.groupId,
              professorId: a.professorId,
            },
          })),
        )}
        fields={[
          {
            key: 'elementId',
            label: t('fields.element'),
            kind: 'select',
            required: true,
            options: elementOptions,
          },
          {
            key: 'type',
            label: t('fields.type'),
            kind: 'select',
            required: true,
            options: typeOptions,
          },
          {
            key: 'groupId',
            label: t('fields.group'),
            kind: 'select',
            required: true,
            options: groups.map((g) => ({
              value: g.id,
              label: `${g.code} · ${t(`kind.${g.kind}`)}`,
            })),
          },
          {
            key: 'professorId',
            label: t('fields.professor'),
            kind: 'select',
            required: true,
            options: professors.map((p) => ({ value: p.id, label: p.name })),
          },
        ]}
        defaults={{
          elementId: elements[0]?.id ?? '',
          type: 'CM',
          groupId: groups.find((g) => g.kind === 'CLASS')?.id ?? '',
        }}
        canCreate={edit && elements.length > 0 && groups.length > 0 && professors.length > 0}
        canEdit={edit}
        emptyText={
          professors.length === 0
            ? t('empty.assignmentsNeedProfessor')
            : groups.length === 0
              ? t('empty.assignmentsNeedGroup')
              : t('empty.assignments')
        }
      />
    </div>
  );
}
