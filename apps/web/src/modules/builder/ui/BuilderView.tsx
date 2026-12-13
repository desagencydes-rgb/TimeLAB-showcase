'use client';
// Weekly builder (D2-M3-02, D2-M3-03, D3-M3-01, D3-M3-02, D3-M3-03, u01). Owner: M3.
// Edits a list of sessions in the browser. After each edit it:
//   - runs check() on the edited week (live rule check, same engine as the server),
//   - recomputes the hour budgets,
//   - saves the smallest list of ops as the user's draft (never as published sessions).
// The server validates the ops again and re-runs the rules on submit.
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import type { Day, Session, Violation } from '@timelab/contracts';
import { budgetReport, check, messageParams } from '@timelab/rules';
import {
  Button,
  Card,
  Chip,
  Select,
  Tag,
  buttonClass,
  cn,
  focusRing,
  useToast,
  type TagType,
} from '@timelab/ui';
import { applyOps } from '@/modules/requests/apply-ops';
import { saveDraftAction } from '../actions';
import type { BuilderData } from '../load';
import { diffOps, pathOf, subtreeOf, summarize } from '../ops';
import { SessionDialog, type DialogTarget } from './SessionDialog';
import { SubmitDialog } from './SubmitDialog';

const DAY_ORDER: Day[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const tagOf = (type: string): TagType => (type === 'TD' ? 'td' : type === 'TP' ? 'tp' : 'cm');
const border: Record<string, string> = {
  CM: 'border-s-cm bg-cm-50',
  TD: 'border-s-td bg-td-50',
  TP: 'border-s-tp bg-tp-50',
};
const hatch = {
  backgroundImage: 'repeating-linear-gradient(135deg, var(--hatch) 0 6px, transparent 6px 12px)',
};

export function BuilderView({ data }: { data: BuilderData }) {
  const t = useTranslations('builder');
  const tr = useTranslations('rules');
  const ts = useTranslations('structure');
  const tDays = useTranslations('views.days');
  const locale = useLocale() as 'fr' | 'en';
  const toast = useToast();
  const router = useRouter();
  const { base } = data;

  const [sessions, setSessions] = useState<Session[]>(() => applyOps(base.sessions, data.ops));
  const [groupFilter, setGroupFilter] = useState<string>('');
  const [dialog, setDialog] = useState<DialogTarget | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [highlight, setHighlight] = useState<Set<string>>(new Set());
  const [save, setSave] = useState<{
    state: 'idle' | 'saving' | 'saved' | 'error';
    error?: string;
  }>({ state: 'idle' });
  const [, startSave] = useTransition();

  const ops = useMemo(() => diffOps(base.sessions, sessions), [base.sessions, sessions]);
  const snapshot = useMemo(() => ({ ...base, sessions }), [base, sessions]);
  const violations = useMemo(() => check(snapshot), [snapshot]);
  const budget = useMemo(() => budgetReport(snapshot), [snapshot]);
  const errors = violations.filter((v) => v.severity === 'error');
  const warnings = violations.filter((v) => v.severity === 'warning');

  // Debounced autosave of the draft. The first render saves nothing: the ops are the stored ones.
  const lastSaved = useRef(
    JSON.stringify(diffOps(base.sessions, applyOps(base.sessions, data.ops))),
  );
  useEffect(() => {
    const json = JSON.stringify(ops);
    if (json === lastSaved.current) return;
    setSave({ state: 'saving' });
    const timer = setTimeout(() => {
      startSave(async () => {
        const r = await saveDraftAction(data.timetableId, ops);
        if (r.ok) {
          lastSaved.current = json;
          setSave({ state: 'saved' });
        } else setSave({ state: 'error', error: r.error });
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [ops, data.timetableId]);

  // Lookups
  const profName = useMemo(() => new Map(base.professors.map((p) => [p.id, p.name])), [base]);
  const roomName = useMemo(() => new Map(base.rooms.map((r) => [r.id, r.name])), [base]);
  const groupCode = useMemo(() => new Map(base.groups.map((g) => [g.id, g.code])), [base]);
  const elementName = useMemo(() => new Map(data.elements.map((e) => [e.id, e.name])), [data]);
  const severityOf = useMemo(() => {
    const m = new Map<string, 'error' | 'warning'>();
    for (const v of violations)
      for (const id of v.sessionIds) if (m.get(id) !== 'error') m.set(id, v.severity);
    return m;
  }, [violations]);

  // Grid: days that have slots, rows by slot order.
  const days = DAY_ORDER.filter((d) => base.slots.some((s) => s.day === d));
  const orders = [
    ...new Set(base.slots.map((s) => base.slots.filter((x) => x.day === s.day).indexOf(s))),
  ].sort((a, b) => a - b);
  const slotAt = (day: Day, i: number) => base.slots.filter((s) => s.day === day)[i];
  const rowTime = (i: number) => {
    const s = days.map((d) => slotAt(d, i)).find(Boolean);
    return s ? `${s.start}–${s.end}` : '';
  };

  // Group filter: a group shows the sessions its students attend and those of its sub-groups.
  const visible = useMemo(() => {
    if (!groupFilter) return sessions;
    const shown = new Set([
      ...pathOf(groupFilter, base.groups),
      ...subtreeOf(groupFilter, base.groups),
    ]);
    return sessions.filter((s) => shown.has(s.groupId));
  }, [sessions, groupFilter, base.groups]);

  const message = (v: Violation) => tr(v.messageKey, messageParams(v, locale));

  const apply = (next: Session | null, id?: string) => {
    setSessions((prev) => {
      const without = id ? prev.filter((s) => s.id !== id) : prev;
      if (!next) return without;
      const at = id ? prev.findIndex((s) => s.id === id) : -1;
      if (at < 0) return [...without, next];
      const copy = [...prev];
      copy[at] = next;
      return copy;
    });
    setDialog(null);
  };

  const fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const summary = summarize(ops);
  const changeCount = ops.length;
  const lines = budget.lines.filter((l) => l.budgetHours > 0 || l.plannedHours > 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone="neutral">
          {data.semester.name} · {ts(`semesterHalf.${data.semester.half}`)}
        </Chip>
        <Chip tone={data.versionNumber ? 'ok' : 'neutral'}>
          {data.versionNumber ? t('version', { n: data.versionNumber }) : t('notPublished')}
        </Chip>
        <Chip tone={changeCount ? 'warn' : 'neutral'} data-testid="draft-status">
          {changeCount ? t('draft.count', { n: changeCount }) : t('draft.none')}
          {save.state === 'saving' && ` · ${t('draft.saving')}`}
          {save.state === 'saved' && ` · ${t('draft.saved')}`}
        </Chip>
        {save.state === 'error' && (
          <Chip tone="bad" role="alert">
            {t('draft.error', { error: t(`errors.${save.error ?? 'VALIDATION'}`) })}
          </Chip>
        )}
        {data.open.map((r) => (
          <Link key={r.id} href={`/requests/${r.id}`} className={cn('rounded-full', focusRing)}>
            <Chip tone="pri">
              {t('openRequest', { status: r.status })} · {t('viewRequest')}
            </Chip>
          </Link>
        ))}
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-small text-sub">
            {t('groupFilter')}
            <Select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="w-auto"
            >
              <option value="">{t('allGroups')}</option>
              {base.groups
                .filter((g) => g.parentGroupId)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.code}
                  </option>
                ))}
            </Select>
          </label>
          <Button
            variant="pri"
            onClick={() => setSubmitting(true)}
            disabled={changeCount === 0 || errors.length > 0 || save.state === 'saving'}
            title={
              errors.length ? t('submit.blocked') : changeCount ? undefined : t('submit.empty')
            }
          >
            {t('submit.button')}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-x-auto p-3">
          <div className="mb-2 flex items-center gap-3 px-1">
            <h2 className="text-heading">{t('weekly')}</h2>
            <span className="text-small text-mute">{t('weeks', { n: data.semester.weeks })}</span>
            <span className="ms-auto flex gap-1">
              <Tag type="cm">CM</Tag>
              <Tag type="td">TD</Tag>
              <Tag type="tp">TP</Tag>
              <Tag type="remote">{t('remote')}</Tag>
            </span>
          </div>
          <table className="w-full min-w-[760px] table-fixed border-separate border-spacing-1">
            <thead>
              <tr>
                <th className="w-20" />
                {days.map((d) => (
                  <th key={d} scope="col" className="pb-1 text-small font-semibold text-sub">
                    {tDays(d)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.map((i) => (
                <tr key={i}>
                  <th
                    scope="row"
                    className="align-top pt-2 text-end text-small font-normal tabular-nums text-mute"
                  >
                    {rowTime(i)
                      .split('–')
                      .map((x) => (
                        <div key={x}>{x}</div>
                      ))}
                  </th>
                  {days.map((d) => {
                    const slot = slotAt(d, i);
                    if (!slot)
                      return (
                        <td key={d} className="rounded-tile" style={hatch} aria-hidden="true" />
                      );
                    const here = visible.filter((s) => s.slotId === slot.id);
                    return (
                      <td key={d} className="h-28 rounded-tile bg-panel2 p-1 align-top">
                        <div className="flex h-full flex-col gap-1">
                          {here.map((s) => {
                            const sev = severityOf.get(s.id);
                            return (
                              <button
                                key={s.id}
                                type="button"
                                data-testid="session-tile"
                                onClick={() => setDialog({ mode: 'edit', session: s })}
                                className={cn(
                                  'relative w-full rounded-tile border-s-4 px-2 py-1.5 text-start',
                                  border[s.type],
                                  sev === 'error' && 'ring-2 ring-bad',
                                  sev === 'warning' && 'ring-2 ring-warn',
                                  highlight.has(s.id) && 'outline outline-2 outline-pri',
                                  focusRing,
                                )}
                                style={s.remote ? hatch : undefined}
                              >
                                <span className="flex items-center gap-1">
                                  <Tag type={tagOf(s.type)}>{s.type}</Tag>
                                  {s.remote && <Tag type="remote">{t('remote')}</Tag>}
                                  {sev && (
                                    <span
                                      className={cn(
                                        'ms-auto inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold text-white',
                                        sev === 'error' ? 'bg-bad' : 'bg-warn',
                                      )}
                                    >
                                      <span aria-hidden="true">!</span>
                                      <span className="sr-only">{t(`rules.${sev}`)}</span>
                                    </span>
                                  )}
                                </span>
                                <span className="mt-0.5 block text-body font-semibold leading-tight text-ink">
                                  {elementName.get(s.elementId) ?? '?'}
                                  {s.groupId !== base.groups.find((g) => !g.parentGroupId)?.id &&
                                    ` · ${groupCode.get(s.groupId) ?? ''}`}
                                </span>
                                <span className="block truncate text-small text-sub">
                                  {profName.get(s.professorId) ?? '?'} ·{' '}
                                  {s.remote
                                    ? t('remote')
                                    : s.roomId
                                      ? roomName.get(s.roomId)
                                      : t('noRoom')}
                                </span>
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() =>
                              setDialog({
                                mode: 'new',
                                day: d,
                                slotId: slot.id,
                                groupId: groupFilter,
                              })
                            }
                            aria-label={t('addAt', { day: tDays(d), time: slot.start })}
                            title={t('add')}
                            className={cn(
                              'min-h-6 flex-1 rounded-tile text-mute opacity-60 hover:bg-panel hover:opacity-100 focus-visible:opacity-100',
                              focusRing,
                            )}
                          >
                            <span aria-hidden="true">+</span>
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <div className="space-y-4">
          <Card className="space-y-3" aria-live="polite">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-heading">{t('rules.title')}</h2>
              {errors.length > 0 && (
                <Chip tone="bad">{t('rules.errors', { n: errors.length })}</Chip>
              )}
              {warnings.length > 0 && (
                <Chip tone="warn">{t('rules.warnings', { n: warnings.length })}</Chip>
              )}
              {violations.length === 0 && <Chip tone="ok">{t('rules.ok')}</Chip>}
            </div>
            <ul className="space-y-2" data-testid="violations">
              {violations.map((v, i) => (
                <li
                  key={`${v.messageKey}-${v.sessionIds.join()}-${i}`}
                  className={cn(
                    'rounded-tile p-3 text-body',
                    v.severity === 'error' ? 'bg-bad-50' : 'bg-warn-50',
                  )}
                >
                  <span
                    className={cn(
                      'me-2 rounded px-1.5 py-0.5 text-small font-bold text-white',
                      v.severity === 'error' ? 'bg-bad' : 'bg-warn',
                    )}
                  >
                    {v.rule}
                  </span>
                  <span className="sr-only">{t(`rules.${v.severity}`)}: </span>
                  {message(v)}
                  <button
                    type="button"
                    onClick={() => setHighlight(new Set(v.sessionIds))}
                    className={cn(buttonClass('default', 'sm'), 'ms-2')}
                  >
                    {t('rules.show')}
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="space-y-3">
            <h2 className="text-heading">{t('budget.title')}</h2>
            {lines.length === 0 && <p className="text-small text-sub">{t('budget.none')}</p>}
            <ul className="space-y-2.5">
              {lines.map((l) => {
                const over = l.plannedHours > l.budgetHours;
                const pct = l.budgetHours
                  ? Math.min(100, (l.plannedHours / l.budgetHours) * 100)
                  : 100;
                return (
                  <li key={`${l.elementId}-${l.type}`}>
                    <div className="flex items-baseline gap-2 text-body">
                      <Tag type={tagOf(l.type)}>{l.type}</Tag>
                      <span className="min-w-0 flex-1 truncate">
                        {elementName.get(l.elementId)}
                      </span>
                      <span
                        className={cn('tabular-nums', over ? 'font-semibold text-bad' : 'text-sub')}
                      >
                        {fmt.format(l.plannedHours)} / {fmt.format(l.budgetHours)} h
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line2">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          over ? 'bg-bad' : l.remainingHours === 0 ? 'bg-ok' : 'bg-pri',
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    {over && (
                      <p className="mt-0.5 text-small text-bad">
                        {t('budget.over', {
                          h: fmt.format(l.plannedHours - l.budgetHours),
                        })}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
            {budget.remoteShare.some((r) => r.remoteHours > 0) && (
              <div className="space-y-2 border-t border-line pt-3">
                <h3 className="text-small font-semibold text-sub">{t('budget.remote')}</h3>
                {budget.remoteShare
                  .filter((r) => r.remoteHours > 0)
                  .map((r) => {
                    const cap = base.settings.remoteCapPercent;
                    const over = r.percent > cap;
                    return (
                      <div key={r.moduleId}>
                        <div className="flex justify-between text-body">
                          <span className="truncate">
                            {data.elements.find((e) => e.moduleId === r.moduleId)?.moduleName}
                          </span>
                          <span className={cn('tabular-nums', over ? 'text-bad' : 'text-sub')}>
                            {fmt.format(r.percent)} % · {t('budget.cap', { cap })}
                          </span>
                        </div>
                        <div className="relative mt-1 h-1.5 rounded-full bg-line2">
                          <div
                            className={cn('h-full rounded-full', over ? 'bg-bad' : 'bg-warn')}
                            style={{ width: `${Math.min(100, r.percent)}%` }}
                          />
                          <div
                            className="absolute -top-1 h-3.5 w-0.5 bg-ink"
                            style={{ insetInlineStart: `${cap}%` }}
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {dialog && (
        <SessionDialog
          target={dialog}
          data={data}
          days={days}
          onClose={() => setDialog(null)}
          onApply={apply}
        />
      )}
      <SubmitDialog
        open={submitting}
        timetableId={data.timetableId}
        summary={summary}
        onClose={() => setSubmitting(false)}
        onDone={(ok, v) => {
          setSubmitting(false);
          if (ok) {
            // The draft became a request: show the published week again, with nothing to save.
            lastSaved.current = JSON.stringify([]);
            setSessions(base.sessions);
            toast(t('submit.done'));
            router.refresh();
          } else if (v?.length) {
            toast(t('submit.refused'), 'bad');
          }
        }}
      />
    </div>
  );
}
