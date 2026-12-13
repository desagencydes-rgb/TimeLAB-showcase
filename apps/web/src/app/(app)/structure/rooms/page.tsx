// Rooms, shared by the whole school (D2-M3-01). Owner: M3.
import { getTranslations } from 'next-intl/server';
import { prisma } from '@timelab/db';
import { requireRole } from '@/modules/accounts';
import { writesShared } from '@/modules/structure/access';
import { EntityTable } from '@/modules/structure/ui/EntityTable';

const KINDS = ['AMPHI', 'CLASSROOM', 'LAB'] as const;

export default async function RoomsPage() {
  const user = await requireRole(['COORDINATOR', 'DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER']);
  const t = await getTranslations('structure');
  const rooms = await prisma.room.findMany({ orderBy: { name: 'asc' } });
  const edit = writesShared(user);
  return (
    <EntityTable
      entity="room"
      testId="rooms"
      title={t('rooms.title')}
      description={t('rooms.hint')}
      columns={[
        t('fields.name'),
        t('fields.roomKind'),
        t('fields.capacity'),
        t('fields.equipment'),
      ]}
      rows={rooms.map((r) => ({
        id: r.id,
        cells: [r.name, t(`roomKind.${r.kind}`), String(r.capacity), r.equipment.join(', ')],
        values: {
          name: r.name,
          kind: r.kind,
          capacity: String(r.capacity),
          equipment: r.equipment.join(', '),
        },
      }))}
      fields={[
        { key: 'name', label: t('fields.name'), kind: 'text', required: true },
        {
          key: 'kind',
          label: t('fields.roomKind'),
          kind: 'select',
          required: true,
          options: KINDS.map((k) => ({ value: k, label: t(`roomKind.${k}`) })),
        },
        { key: 'capacity', label: t('fields.capacity'), kind: 'number', required: true },
        {
          key: 'equipment',
          label: t('fields.equipment'),
          kind: 'list',
          hint: t('fields.equipmentHint'),
        },
      ]}
      defaults={{ kind: 'CLASSROOM' }}
      canCreate={edit}
      canEdit={edit}
      emptyText={t('empty.rooms')}
    />
  );
}
