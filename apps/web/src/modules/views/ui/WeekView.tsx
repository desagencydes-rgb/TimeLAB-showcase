// A published week, read-only (D3-M3-04, u04, u07). Owner: M3.
// A grid from 768 px; below, one card per day so it reads on a phone without sideways scrolling.
import { getTranslations } from 'next-intl/server';
import type { Day } from '@timelab/contracts';
import { Card, EmptyState, Tag, cn, type TagType } from '@timelab/ui';
import type { WeekItem, WeekSlot } from '../load';

const DAYS: Day[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const tagOf = (type: string): TagType => (type === 'TD' ? 'td' : type === 'TP' ? 'tp' : 'cm');
const tile: Record<string, string> = {
  CM: 'border-s-cm bg-cm-50',
  TD: 'border-s-td bg-td-50',
  TP: 'border-s-tp bg-tp-50',
};
const hatch = {
  backgroundImage: 'repeating-linear-gradient(135deg, var(--hatch) 0 6px, transparent 6px 12px)',
};

export async function WeekView({
  slots,
  items,
  showClass = false,
  emptyText,
}: {
  slots: WeekSlot[];
  items: WeekItem[];
  /** For a professor's week, which spans several classes. */
  showClass?: boolean;
  emptyText: string;
}) {
  const t = await getTranslations('views');
  const days = DAYS.filter((d) => slots.some((s) => s.day === d));
  const rows = Math.max(0, ...days.map((d) => slots.filter((s) => s.day === d).length));
  const slotAt = (d: Day, i: number) => slots.filter((s) => s.day === d)[i];
  const where = (s: WeekItem) => (s.remote ? t('remote') : (s.room ?? t('noRoom')));
  const label = (s: WeekItem) =>
    `${s.element}${showClass ? ` · ${s.classCode}` : ''}${s.groupKind !== 'CLASS' ? ` · ${s.group}` : ''}`;

  if (items.length === 0)
    return (
      <Card>
        <EmptyState title={emptyText} />
      </Card>
    );

  const Tile = ({ s }: { s: WeekItem }) => (
    <div
      className={cn('rounded-tile border-s-4 px-2 py-1.5', tile[s.type])}
      style={s.remote ? hatch : undefined}
      data-testid="week-item"
    >
      <span className="flex items-center gap-1">
        <Tag type={tagOf(s.type)}>{s.type}</Tag>
        {s.remote && <Tag type="remote">{t('remote')}</Tag>}
      </span>
      <span className="mt-0.5 block text-body font-semibold leading-tight">{label(s)}</span>
      <span className="block text-small text-sub">
        {s.professor} · {where(s)}
      </span>
    </div>
  );

  return (
    <>
      <Card className="hidden overflow-x-auto p-3 md:block">
        <table className="w-full min-w-[720px] table-fixed border-separate border-spacing-1">
          <thead>
            <tr>
              <th className="w-20" />
              {days.map((d) => (
                <th key={d} scope="col" className="pb-1 text-small font-semibold text-sub">
                  {t(`days.${d}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, i) => {
              const first = days.map((d) => slotAt(d, i)).find(Boolean);
              return (
                <tr key={i}>
                  <th
                    scope="row"
                    className="pt-2 align-top text-end text-small font-normal tabular-nums text-mute"
                  >
                    <div>{first?.start}</div>
                    <div>{first?.end}</div>
                  </th>
                  {days.map((d) => {
                    const slot = slotAt(d, i);
                    if (!slot) return <td key={d} className="rounded-tile" style={hatch} />;
                    const here = items.filter((s) => s.slotId === slot.id);
                    return (
                      <td key={d} className="h-24 rounded-tile bg-panel2 p-1 align-top">
                        <div className="flex flex-col gap-1">
                          {here.map((s) => (
                            <Tile key={s.id} s={s} />
                          ))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <div className="space-y-3 md:hidden">
        {days.map((d) => {
          const today = items
            .filter((s) => s.day === d)
            .sort((a, b) => a.start.localeCompare(b.start));
          return (
            <Card key={d} className="p-3">
              <h2 className="mb-2 text-heading">{t(`days.${d}`)}</h2>
              {today.length === 0 ? (
                <p className="text-small text-mute">{t('free')}</p>
              ) : (
                <ul className="space-y-2">
                  {today.map((s) => (
                    <li key={s.id} className="flex gap-3">
                      <span className="w-12 shrink-0 pt-1.5 text-small tabular-nums text-sub">
                        {s.start}
                        <br />
                        {s.end}
                      </span>
                      <div className="min-w-0 flex-1">
                        <Tile s={s} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
