// Attendance (D3-M2-06, S-17, S-18, u04). Owner: M2.
//   Professor: their sessions on a date (today by default), then the roster to mark.
//   Student: unjustified hours this semester against the thresholds of art. 3.
//   Scolarité: every student with unjustified hours, most first.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import {
  Card,
  Chip,
  EmptyState,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
  Tag,
  cn,
  focusRing,
} from '@timelab/ui';
import { requireUser } from '@/modules/accounts';
import { isIsoDate } from '@/modules/attendance/core';
import {
  professorSessionsOn,
  roster,
  schoolOverview,
  schoolToday,
  studentSummary,
} from '@/modules/attendance/data';
import { MarkForm } from '@/modules/attendance/ui/MarkForm';

export const dynamic = 'force-dynamic';

const shift = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; session?: string }>;
}) {
  const user = await requireUser();
  const has = (r: string) => user.roles.some((x) => x.role === r);
  if (!has('PROFESSOR') && !has('STUDENT') && !has('SCOLARITE')) notFound();
  const t = await getTranslations('attendance');
  const sp = await searchParams;
  const today = schoolToday();
  const date = isIsoDate(sp.date) && sp.date <= today ? sp.date : today;

  return (
    <div className="space-y-6">
      <h1 className="font-display text-display">{t('title')}</h1>
      {has('PROFESSOR') && (
        <ProfessorSection userId={user.id} date={date} today={today} sessionId={sp.session} />
      )}
      {has('STUDENT') && <StudentSection userId={user.id} />}
      {has('SCOLARITE') && <ScolariteSection />}
    </div>
  );
}

async function ProfessorSection({
  userId,
  date,
  today,
  sessionId,
}: {
  userId: string;
  date: string;
  today: string;
  sessionId?: string;
}) {
  const t = await getTranslations('attendance');
  const format = await getFormatter();
  const user = await requireUser();
  const sessions = await professorSessionsOn(userId, date);
  const open = sessionId ? await roster(user, sessionId, date) : null;
  const day = format.dateTime(new Date(`${date}T12:00:00Z`), {
    dateStyle: 'full',
    timeZone: 'UTC',
  });
  const link = (d: string) => `/attendance?date=${d}`;

  return (
    <section className="space-y-3" aria-labelledby="prof-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="prof-heading" className="font-display text-heading">
          {t('prof.heading')}
        </h2>
        <nav className="flex items-center gap-1 text-small" aria-label={t('prof.dateNav')}>
          <Link
            href={link(shift(date, -1))}
            className={cn('rounded-ctl border border-line px-2.5 py-1.5', focusRing)}
          >
            ← {t('prof.previous')}
          </Link>
          {date !== today && (
            <>
              <Link
                href={link(shift(date, 1))}
                className={cn('rounded-ctl border border-line px-2.5 py-1.5', focusRing)}
              >
                {t('prof.next')} →
              </Link>
              <Link
                href="/attendance"
                className={cn('rounded-ctl border border-line px-2.5 py-1.5', focusRing)}
              >
                {t('prof.today')}
              </Link>
            </>
          )}
        </nav>
      </div>
      <p className="text-small text-sub" data-testid="attendance-date">
        {day}
      </p>
      {sessions.length === 0 ? (
        <Card>
          <EmptyState title={t('prof.none')} />
        </Card>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2" data-testid="prof-sessions">
          {sessions.map((s) => (
            <li key={s.id}>
              <Link
                href={`/attendance?date=${date}&session=${s.id}`}
                aria-current={s.id === sessionId ? 'true' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-card border bg-panel p-3 shadow-card hover:border-pri',
                  s.id === sessionId ? 'border-pri' : 'border-line',
                  focusRing,
                )}
              >
                <span className="w-24 shrink-0 text-small tabular-nums text-sub">
                  {s.slot.start}–{s.slot.end}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <Tag type={s.type.toLowerCase() as 'cm' | 'td' | 'tp'}>{s.type}</Tag>
                    <span className="truncate font-medium">{s.element.name}</span>
                  </span>
                  <span className="block truncate text-small text-sub">
                    {s.group.class.code} · {s.group.code}
                    {s.room ? ` · ${s.room.name}` : s.remote ? ` · ${t('prof.remote')}` : ''}
                  </span>
                </span>
                {s.marked > 0 ? (
                  <Chip tone="ok">{t('prof.marked')}</Chip>
                ) : (
                  <Chip tone="neutral">{t('prof.toMark')}</Chip>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {sessionId && !open && (
        <p role="alert" className="text-small text-bad">
          {t('prof.notYours')}
        </p>
      )}
      {open && (
        <Card className="space-y-3">
          <h3 className="font-semibold">
            {open.session.element.name} · {open.session.group.code} · {open.session.slot.start}
          </h3>
          {open.students.length === 0 ? (
            <EmptyState title={t('prof.noStudents')} />
          ) : (
            <MarkForm
              key={`${open.session.id}-${date}`}
              sessionId={open.session.id}
              date={date}
              students={open.students}
              editable={open.editable}
            />
          )}
        </Card>
      )}
    </section>
  );
}

async function StudentSection({ userId }: { userId: string }) {
  const t = await getTranslations('attendance');
  const format = await getFormatter();
  const s = await studentSummary(userId);
  const thresholds = [...s.rules.thresholdsHours].sort((a, b) => a - b);
  const max = thresholds[thresholds.length - 1] ?? 20;
  const tone = s.stage === 0 ? 'ok' : s.stage <= 2 ? 'warn' : 'bad';
  const next = thresholds.find((h) => h > s.hours);
  const pct = (h: number) => `${Math.min(100, (h / max) * 100)}%`;

  return (
    <section className="space-y-3" aria-labelledby="student-heading">
      <h2 id="student-heading" className="font-display text-heading">
        {t('student.heading')}
      </h2>
      <Card className="space-y-4" data-testid="absence-counter">
        <div className="flex items-baseline justify-between gap-2">
          <p>
            <span className="font-display text-display tabular-nums" data-testid="absence-hours">
              {format.number(s.hours, { maximumFractionDigits: 2 })}
            </span>{' '}
            <span className="text-sub">{t('student.hoursUnit', { max })}</span>
          </p>
          <Chip tone={tone}>{t(`student.stage.${Math.min(s.stage, 5)}`)}</Chip>
        </div>
        <div className="relative h-3 rounded-full bg-panel2" aria-hidden>
          <div
            className={cn(
              'h-3 rounded-full',
              tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : 'bg-bad',
            )}
            style={{ width: pct(s.hours) }}
          />
          {thresholds.map((h) => (
            <span key={h} className="absolute top-0 h-3 w-px bg-ink/40" style={{ left: pct(h) }} />
          ))}
        </div>
        <ol className="grid grid-cols-5 gap-1 text-center text-small">
          {thresholds.map((h, i) => (
            <li
              key={h}
              className={cn(
                'rounded-ctl px-1 py-1.5',
                s.hours >= h ? 'bg-bad-50 text-bad' : 'bg-panel2 text-sub',
              )}
            >
              <span className="block font-semibold tabular-nums">{h} h</span>
              <span className="block text-[11px] leading-tight">{t(`student.step.${i + 1}`)}</span>
            </li>
          ))}
        </ol>
        <p className="text-small text-sub">
          {next !== undefined
            ? t('student.next', {
                left: format.number(next - s.hours, { maximumFractionDigits: 2 }),
                next,
              })
            : t('student.over')}
        </p>
        <details className="text-small text-sub">
          <summary className="cursor-pointer font-semibold text-ink">
            {t('student.rulesTitle')}
          </summary>
          <p className="mt-2">
            {t('student.rules', {
              session: format.number(s.rules.missedSessionMinutes / 60, {
                maximumFractionDigits: 2,
              }),
              late: s.rules.lateBecomesAbsentMinutes,
            })}
          </p>
        </details>
      </Card>
      {s.rows.length > 0 && (
        <Card>
          <Table>
            <THead>
              <Tr>
                <Th>{t('student.date')}</Th>
                <Th>{t('student.session')}</Th>
                <Th>{t('student.mark')}</Th>
              </Tr>
            </THead>
            <TBody>
              {s.rows.map((r) => (
                <Tr key={r.id}>
                  <Td className="tabular-nums">
                    {format.dateTime(r.sessionDate, { dateStyle: 'medium', timeZone: 'UTC' })} ·{' '}
                    {r.sessionTemplate.slot.start}
                  </Td>
                  <Td>
                    {r.sessionTemplate.type} · {r.sessionTemplate.element.name}
                  </Td>
                  <Td>
                    {r.status === 'A'
                      ? t('mark.status.A')
                      : t('student.lateBy', { minutes: r.minutesLate })}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </section>
  );
}

async function ScolariteSection() {
  const t = await getTranslations('attendance');
  const format = await getFormatter();
  const o = await schoolOverview();
  return (
    <section className="space-y-3" aria-labelledby="scol-heading">
      <h2 id="scol-heading" className="font-display text-heading">
        {t('scolarite.heading')}
      </h2>
      <Card>
        {o.students.length === 0 ? (
          <EmptyState title={t('scolarite.none')} />
        ) : (
          <Table data-testid="absence-overview">
            <THead>
              <Tr>
                <Th>{t('scolarite.student')}</Th>
                <Th className="text-end">{t('scolarite.hours')}</Th>
                <Th>{t('scolarite.stage')}</Th>
              </Tr>
            </THead>
            <TBody>
              {o.students.map((s) => (
                <Tr key={s.id}>
                  <Td>
                    <span className="block font-medium">{s.name}</span>
                    <span className="hidden text-small text-mute md:block">{s.email}</span>
                  </Td>
                  <Td className="text-end tabular-nums">
                    {format.number(s.hours, { maximumFractionDigits: 2 })} h
                  </Td>
                  <Td>
                    <Chip tone={s.stage === 0 ? 'neutral' : s.stage <= 2 ? 'warn' : 'bad'}>
                      {t(`student.stage.${Math.min(s.stage, 5)}`)}
                    </Chip>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </section>
  );
}
