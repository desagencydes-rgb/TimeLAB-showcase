// One request: changes, approvers, discussion, decision (D3-M4-03, u03). Owner: M4.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { messageParams } from '@timelab/rules';
import { Card, Chip, Tag, buttonClass, cn, type TagType } from '@timelab/ui';
import { requireRole } from '@/modules/accounts';
import { getRequestDetail, type SessionLabel } from '@/modules/requests/inbox';
import { RequestActions } from '@/modules/requests/ui/RequestActions';
import { statusTone } from '@/modules/requests/ui/status';

const tagOf = (type: string): TagType => (type === 'TD' ? 'td' : type === 'TP' ? 'tp' : 'cm');

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(['DIRECTION', 'ADMIN_ACTING', 'ADMIN_VIEWER', 'COORDINATOR']);
  const r = await getRequestDetail(user, (await params).id);
  if (!r) notFound();
  const t = await getTranslations('requests');
  const tDays = await getTranslations('views.days');
  const tr = await getTranslations('rules');
  const format = await getFormatter();
  const locale = (await getLocale()) as 'fr' | 'en';
  const date = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  const where = (s: SessionLabel) =>
    `${tDays(s.day)} ${s.time} · ${s.professor} · ${s.remote ? t('line.remote') : (s.room ?? t('line.noRoom'))}`;
  const what = (s: SessionLabel) => (
    <>
      <Tag type={tagOf(s.type)}>{s.type}</Tag> <span className="font-semibold">{s.element}</span>{' '}
      <span className="text-sub">· {s.group}</span>
    </>
  );
  const onlySelf = r.voters.length === 1 && r.isAuthor && r.canVote;

  return (
    <div className="space-y-4">
      <Link href="/requests" className="text-small text-pri">
        ← {t('detail.back')}
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-display text-display">
          {r.classCode} · {r.semester}
        </h1>
        <Chip tone={statusTone[r.status] ?? 'neutral'} data-testid="request-status">
          {t(`status.${r.status}`)}
        </Chip>
        {r.publishedVersion && (
          <Chip tone="ok">{t('detail.published', { n: r.publishedVersion })}</Chip>
        )}
      </div>
      <p className="text-body text-sub">
        {t('row.by', { name: r.author.name })}
        {r.submittedAt && ` · ${t('detail.submitted', { date: date(r.submittedAt) })}`}
        {r.expiresAt && !r.decidedAt && ` · ${t('detail.expires', { date: date(r.expiresAt) })}`}
        {r.decidedAt && ` · ${t('detail.decided', { date: date(r.decidedAt) })}`}
      </p>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          {r.comment && (
            <Card>
              <h2 className="text-heading">{t('detail.comment')}</h2>
              <p className="mt-1 whitespace-pre-wrap text-body">{r.comment}</p>
            </Card>
          )}
          {r.outcome && (
            <Card className="space-y-2 border-bad bg-bad-50">
              <h2 className="text-heading text-bad">{t('detail.outcome.title')}</h2>
              <p className="text-body">
                {t(`detail.outcome.${r.outcome.reason === 'STALE' ? 'STALE' : 'RULES'}`)}
              </p>
              <ul className="list-disc space-y-1 ps-5 text-body">
                {(r.outcome.violations ?? []).map((v, i) => (
                  <li key={i}>
                    <strong>{v.rule}</strong> {tr(v.messageKey, messageParams(v, locale))}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <h2 className="mb-2 text-heading">{t('detail.changes')}</h2>
            <ul className="divide-y divide-line" data-testid="change-lines">
              {r.lines.map((l, i) => (
                <li key={i} className="py-2 text-body">
                  <span
                    className={cn(
                      'me-2 inline-block min-w-20 rounded px-1.5 text-small font-semibold',
                      l.kind === 'add' && 'bg-ok-50 text-ok',
                      l.kind === 'remove' && 'bg-bad-50 text-bad',
                      (l.kind === 'move' || l.kind === 'change') && 'bg-pri-50 text-pri',
                    )}
                  >
                    {t(`line.${l.kind}`)}
                  </span>
                  {l.kind === 'add' && (
                    <>
                      {what(l.after)} <span className="block ps-24 text-sub">{where(l.after)}</span>
                    </>
                  )}
                  {l.kind === 'remove' && (
                    <>
                      {what(l.before)}{' '}
                      <span className="block ps-24 text-sub line-through">{where(l.before)}</span>
                    </>
                  )}
                  {(l.kind === 'move' || l.kind === 'change') && (
                    <>
                      {what(l.before)}
                      <span className="block ps-24 text-sub">
                        <span className="line-through">{where(l.before)}</span> → {where(l.after)}
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="space-y-2">
            <h2 className="text-heading">{t('detail.approvers')}</h2>
            {r.rule && (
              <p className="text-small text-sub">
                {t('detail.policy', { rule: t(`row.rule.${r.rule}`, { n: r.voters.length }) })}
              </p>
            )}
            {r.voters.length === 0 && (
              <p className="text-body text-warn">{t('detail.noApprover')}</p>
            )}
            <ul className="space-y-1">
              {r.voters.map((v) => (
                <li key={v.id} className="flex items-center justify-between text-body">
                  <span>{v.name}</span>
                  {v.vote ? (
                    <Chip tone={v.vote === 'APPROVE' ? 'ok' : 'bad'}>{t(`vote.${v.vote}`)}</Chip>
                  ) : (
                    <span className="text-small text-mute">{t('detail.noVote')}</span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
          <RequestActions
            id={r.id}
            canVote={r.canVote}
            canWithdraw={
              r.isAuthor && ['PENDING', 'SUBMITTED', 'CHANGES_REQUESTED'].includes(r.status)
            }
            canReopen={r.isAuthor && r.status === 'CHANGES_REQUESTED'}
            onlySelf={onlySelf}
          />
          {r.isAuthor && r.status === 'CHANGES_REQUESTED' && r.classId && (
            <Link href={`/builder?class=${r.classId}`} className={buttonClass('default')}>
              {t('detail.openBuilder')}
            </Link>
          )}
          {r.votes.length > 0 && (
            <Card className="space-y-2">
              <h2 className="text-heading">{t('detail.votes')}</h2>
              <ul className="space-y-3">
                {r.votes.map((v, i) => (
                  <li key={i} className="text-body">
                    <p>
                      <strong>{v.name}</strong> · {t(`vote.${v.decision}`)}{' '}
                      <span className="text-small text-mute">{date(v.at)}</span>
                    </p>
                    {v.comment && <p className="whitespace-pre-wrap text-sub">{v.comment}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
