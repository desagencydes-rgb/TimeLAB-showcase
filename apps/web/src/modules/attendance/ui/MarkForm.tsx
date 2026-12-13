'use client';
// Roster for one session (D3-M2-06, u04). Built for a phone: one row per student, three large
// choices. Unmarked students start as present; "late" asks for the minutes.
import { startTransition, useActionState, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, cn, focusRing } from '@timelab/ui';
import { saveMarksAction, type MarkState } from '../actions';
import type { Mark } from '../core';

type Student = { id: string; name: string; status: Mark | null; minutesLate: number };

const TONE: Record<Mark, string> = {
  P: 'peer-checked:border-ok peer-checked:bg-ok-50 peer-checked:text-ok',
  A: 'peer-checked:border-bad peer-checked:bg-bad-50 peer-checked:text-bad',
  L: 'peer-checked:border-warn peer-checked:bg-warn-50 peer-checked:text-warn',
};

export function MarkForm({
  sessionId,
  date,
  students,
  editable,
}: {
  sessionId: string;
  date: string;
  students: Student[];
  editable: boolean;
}) {
  const t = useTranslations('attendance.mark');
  const [state, action, pending] = useActionState<MarkState, FormData>(saveMarksAction, {});
  const [marks, setMarks] = useState<Record<string, Mark>>(
    Object.fromEntries(students.map((s) => [s.id, s.status ?? 'P'])),
  );
  const count = (m: Mark) => Object.values(marks).filter((v) => v === m).length;

  return (
    <form
      // Submitted by hand: a form `action` is reset by React after it runs, which would put
      // every radio back to its first value while the marks are saved.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-3"
      data-testid="mark-form"
    >
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="date" value={date} />
      <p className="text-small text-sub" aria-live="polite">
        {t('summary', { P: count('P'), A: count('A'), L: count('L') })}
      </p>
      <ul className="divide-y divide-line rounded-card border border-line bg-panel">
        {students.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
            <span className="min-w-0 flex-1 truncate font-medium" id={`name-${s.id}`}>
              {s.name}
            </span>
            <fieldset
              className="flex gap-1.5"
              aria-labelledby={`name-${s.id}`}
              disabled={!editable}
            >
              {(['P', 'A', 'L'] as const).map((m) => (
                <label key={m} className="relative">
                  <input
                    type="radio"
                    name={`mark:${s.id}`}
                    value={m}
                    checked={marks[s.id] === m}
                    onChange={() => setMarks((x) => ({ ...x, [s.id]: m }))}
                    className="peer sr-only"
                  />
                  <span
                    className={cn(
                      'flex h-10 min-w-10 cursor-pointer items-center justify-center rounded-ctl border border-line px-2 text-small font-semibold text-sub peer-focus-visible:ring-2 peer-focus-visible:ring-pri',
                      TONE[m],
                    )}
                    title={t(`status.${m}`)}
                  >
                    {t(`short.${m}`)}
                    <span className="sr-only"> · {t(`status.${m}`)}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {marks[s.id] === 'L' && (
              <label className="flex w-full items-center justify-end gap-2 text-small text-sub">
                {t('minutesLate')}
                <input
                  type="number"
                  name={`late:${s.id}`}
                  min={1}
                  max={240}
                  defaultValue={s.minutesLate || 10}
                  disabled={!editable}
                  className={cn('h-9 w-20 rounded-ctl border border-line bg-panel px-2', focusRing)}
                />
              </label>
            )}
          </li>
        ))}
      </ul>
      {state.result && (
        <p role="status" className={state.result.ok ? 'text-small text-ok' : 'text-small text-bad'}>
          {state.result.ok
            ? t('saved', { count: state.result.saved })
            : t(`errors.${state.result.error}`)}
        </p>
      )}
      {editable ? (
        <Button type="submit" variant="pri" className="w-full md:w-auto" disabled={pending}>
          {t('save')}
        </Button>
      ) : (
        <p className="text-small text-mute">{t('closed')}</p>
      )}
    </form>
  );
}
