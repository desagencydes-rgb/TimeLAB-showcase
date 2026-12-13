'use client';
// The import wizard (D2-M2-03, S-06): choose a template → upload → check (dry run) → import.
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { CSV_TEMPLATE_NAMES, type CsvTemplateName } from '@timelab/contracts';
import {
  Button,
  Card,
  Chip,
  Label,
  Table,
  TBody,
  THead,
  Td,
  Th,
  Tr,
  cn,
  focusRing,
} from '@timelab/ui';
import { checkImportAction, commitImportAction } from '../actions';
import type { ImportReport } from '../run';

export function ImportWizard() {
  const t = useTranslations('import');
  const [template, setTemplate] = useState<CsvTemplateName>('classes');
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [pending, start] = useTransition();

  const send = (commit: boolean) => {
    if (!file) return;
    const fd = new FormData();
    fd.set('template', template);
    fd.set('file', file);
    start(async () => setReport(await (commit ? commitImportAction(fd) : checkImportAction(fd))));
  };
  const reset = (next?: Partial<{ template: CsvTemplateName; file: File | null }>) => {
    if (next?.template) setTemplate(next.template);
    if (next && 'file' in next) setFile(next.file ?? null);
    setReport(null);
  };

  const counts = report?.ok ? Object.entries(report.counts) : [];
  const nothing = report?.ok && counts.length === 0;

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h2 className="text-heading">{t('step1')}</h2>
        <p className="text-small text-sub">{t('orderHint')}</p>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label={t('step1')}>
          {CSV_TEMPLATE_NAMES.map((name, i) => (
            <li key={name}>
              <label
                className={cn(
                  'flex h-full cursor-pointer flex-col gap-1 rounded-ctl border p-3',
                  template === name
                    ? 'border-pri bg-pri-50'
                    : 'border-line bg-panel hover:border-pri',
                )}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="template"
                    value={name}
                    checked={template === name}
                    onChange={() => reset({ template: name })}
                    className={focusRing}
                  />
                  <span className="text-small text-mute">{i + 1}.</span>
                  <span className="font-semibold">{t(`templates.${name}.title`)}</span>
                </span>
                <span className="text-small text-sub">{t(`templates.${name}.hint`)}</span>
                <span className="mt-auto flex gap-3 pt-1 text-small">
                  {(['fr', 'en'] as const).map((lang) => (
                    <a
                      key={lang}
                      href={`/templates/${lang}/${name}.csv`}
                      download
                      aria-label={t('downloadLabel', { lang: lang.toUpperCase() })}
                      className="font-semibold text-pri hover:underline"
                    >
                      ↓ CSV {lang.toUpperCase()}
                    </a>
                  ))}
                </span>
              </label>
            </li>
          ))}
        </ol>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-heading">
          {t('step2', { template: t(`templates.${template}.title`) })}
        </h2>
        <div className="space-y-1.5">
          <Label htmlFor="import-file">{t('fileLabel')}</Label>
          <input
            id="import-file"
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => reset({ file: e.target.files?.[0] ?? null })}
            className={cn(
              'block w-full rounded-ctl border border-line bg-panel p-2 text-small file:me-3 file:rounded-lg file:border-0 file:bg-panel2 file:px-3 file:py-1.5 file:font-semibold',
              focusRing,
            )}
          />
          <p className="text-small text-sub">{t('limits')}</p>
        </div>
        <Button variant="pri" disabled={!file || pending} onClick={() => send(false)}>
          {pending && !report ? t('checking') : t('check')}
        </Button>
      </Card>

      {report && (
        <Card className="space-y-3" data-testid="import-report">
          {!report.ok ? (
            <>
              <h2 className="text-heading text-bad">
                {t('refused', { count: report.errors.length })}
              </h2>
              <p className="text-small text-sub">{t('refusedHint')}</p>
              <Table>
                <THead>
                  <Tr>
                    <Th>{t('row')}</Th>
                    <Th>{t('column')}</Th>
                    <Th>{t('problem')}</Th>
                  </Tr>
                </THead>
                <TBody>
                  {report.errors.slice(0, 200).map((e, i) => (
                    <Tr key={i}>
                      <Td>{e.row > 0 ? e.row : '—'}</Td>
                      <Td className="font-mono">{e.column ?? '—'}</Td>
                      <Td>{t(`errors.${e.code}`)}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </>
          ) : report.committed ? (
            <div role="status" className="space-y-2">
              <h2 className="text-heading text-ok">{t('done', { rows: report.rows })}</h2>
              <Summary counts={counts} />
            </div>
          ) : (
            <>
              <h2 className="text-heading">
                {nothing ? t('nothing') : t('ready', { rows: report.rows })}
              </h2>
              <Summary counts={counts} />
              {!nothing && (
                <Button variant="pri" disabled={pending} onClick={() => send(true)}>
                  {pending ? t('importing') : t('confirm')}
                </Button>
              )}
            </>
          )}
        </Card>
      )}
    </div>
  );
}

function Summary({
  counts,
}: {
  counts: [string, { created: number; updated: number } | undefined][];
}) {
  const t = useTranslations('import');
  if (counts.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {counts.map(([model, c]) => (
        <li key={model}>
          <Chip tone="pri">
            {t(`models.${model}`)}:{' '}
            {t('counts', { created: c?.created ?? 0, updated: c?.updated ?? 0 })}
          </Chip>
        </li>
      ))}
    </ul>
  );
}
