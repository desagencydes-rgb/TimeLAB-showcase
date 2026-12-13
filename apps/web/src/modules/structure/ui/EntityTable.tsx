'use client';
// One table + one dialog for every flat structure list (D2-M3-01, S-05). Owner: M3.
// The page describes the columns and fields (plain data, so it crosses from the server);
// writes go through the same structure actions, which re-check permission and audit.
import { useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  Field,
  Input,
  Select,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
  useToast,
} from '@timelab/ui';
import { createStructureAction, deleteStructureAction, updateStructureAction } from '../actions';
import type { StructureEntity, StructureResult } from '../structure-core';

export type FieldDef = {
  key: string;
  label: string;
  kind: 'text' | 'number' | 'email' | 'date' | 'select' | 'checkbox' | 'list';
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
  /** For number fields: the step (hours can be 1.5). */
  step?: number;
};
export type EntityRow = {
  id: string;
  /** Cell texts, in column order. */
  cells: ReactNode[];
  /** Current values, as the form edits them. */
  values: Record<string, string | boolean>;
};

function toInput(fields: FieldDef[], values: Record<string, string | boolean>) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (f.kind === 'checkbox') out[f.key] = v === true;
    else if (f.kind === 'number') out[f.key] = v === '' || v === undefined ? undefined : Number(v);
    else if (f.kind === 'list')
      out[f.key] = String(v ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    else out[f.key] = v === '' ? (f.required ? '' : null) : v;
  }
  return out;
}

export function EntityTable({
  entity,
  title,
  description,
  columns,
  rows,
  fields,
  fixed = {},
  defaults = {},
  canCreate,
  canEdit,
  emptyText,
  testId,
}: {
  entity: StructureEntity;
  title: string;
  description?: string;
  columns: string[];
  rows: EntityRow[];
  fields: FieldDef[];
  /** Values the form doesn't show (the class a module belongs to). */
  fixed?: Record<string, string>;
  defaults?: Record<string, string | boolean>;
  canCreate: boolean;
  canEdit: boolean;
  emptyText: string;
  testId?: string;
}) {
  const t = useTranslations('structure');
  const tUi = useTranslations('ui');
  const toast = useToast();
  const router = useRouter();
  const [form, setForm] = useState<{
    id?: string;
    values: Record<string, string | boolean>;
  } | null>(null);
  const [result, setResult] = useState<Extract<StructureResult, { ok: false }> | null>(null);
  const [pending, start] = useTransition();

  const open = (id?: string, values: Record<string, string | boolean> = defaults) => {
    setResult(null);
    setForm({ id, values: { ...values } });
  };
  const set = (k: string, v: string | boolean) =>
    setForm((f) => (f ? { ...f, values: { ...f.values, [k]: v } } : f));
  const fieldError = (k: string) => {
    const code = result?.fieldErrors?.[k]?.[0];
    if (!code) return undefined;
    return t.has(`fieldErrors.${code}`) ? t(`fieldErrors.${code}`) : t('fieldErrors.default');
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    start(async () => {
      const input = { ...toInput(fields, form.values), ...fixed };
      const r = form.id
        ? await updateStructureAction(entity, form.id, input)
        : await createStructureAction(entity, input);
      if (r.ok) {
        toast(t('saved'));
        setForm(null);
        router.refresh();
      } else setResult(r);
    });
  };
  const remove = (row: EntityRow) => {
    if (!window.confirm(t('confirmDelete', { name: String(row.cells[0]) }))) return;
    start(async () => {
      const r = await deleteStructureAction(entity, row.id);
      if (r.ok) {
        toast(t('deleted'));
        router.refresh();
      } else toast(t(`errors.${r.error}`), 'bad');
    });
  };

  return (
    <Card className="space-y-3" data-testid={testId}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-title">{title}</h2>
          {description && <p className="mt-0.5 text-small text-sub">{description}</p>}
        </div>
        {canCreate && (
          <Button variant="pri" onClick={() => open()}>
            + {t('add')}
          </Button>
        )}
      </div>
      {rows.length === 0 ? (
        <EmptyState title={emptyText} />
      ) : (
        <Table>
          <THead>
            <Tr>
              {columns.map((c) => (
                <Th key={c}>{c}</Th>
              ))}
              {canEdit && (
                <Th className="w-1">
                  <span className="sr-only">{t('actions')}</span>
                </Th>
              )}
            </Tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <Tr key={r.id}>
                {r.cells.map((c, i) => (
                  <Td key={i} className={i === 0 ? 'font-semibold' : undefined}>
                    {c}
                  </Td>
                ))}
                {canEdit && (
                  <Td className="whitespace-nowrap text-end">
                    <Button
                      size="sm"
                      aria-label={t('editNamed', { name: String(r.cells[0]) })}
                      onClick={() => open(r.id, r.values)}
                    >
                      {t('editShort')}
                    </Button>{' '}
                    <Button
                      size="sm"
                      variant="bad"
                      aria-label={t('deleteNamed', { name: String(r.cells[0]) })}
                      disabled={pending}
                      onClick={() => remove(r)}
                    >
                      {t('delete')}
                    </Button>
                  </Td>
                )}
              </Tr>
            ))}
          </TBody>
        </Table>
      )}

      {form && (
        <Dialog open onClose={() => setForm(null)} closeLabel={tUi('close')} title={title}>
          <form onSubmit={save} noValidate className="space-y-4">
            {result && !fields.some((f) => result.fieldErrors?.[f.key]) && (
              <p role="alert" className="rounded-ctl bg-bad-50 px-3 py-2 text-body text-bad">
                {result.error === 'VALIDATION' ? t('errors.stale') : t(`errors.${result.error}`)}
              </p>
            )}
            {fields.map((f, i) => {
              const id = `ef-${f.key}`;
              const v = form.values[f.key];
              const common = {
                id,
                name: f.key,
                'aria-invalid': fieldError(f.key) ? true : undefined,
                'aria-describedby': `${id}-msg`,
                ...(i === 0 ? { 'data-autofocus': true } : {}),
              };
              if (f.kind === 'checkbox')
                return (
                  <label key={f.key} className="flex items-center gap-2 text-body">
                    <input
                      {...common}
                      type="checkbox"
                      checked={v === true}
                      onChange={(e) => set(f.key, e.target.checked)}
                      className="h-4 w-4 accent-pri"
                    />
                    {f.label}
                  </label>
                );
              return (
                <Field key={f.key} id={id} label={f.label} hint={f.hint} error={fieldError(f.key)}>
                  {f.kind === 'select' ? (
                    <Select
                      {...common}
                      value={String(v ?? '')}
                      onChange={(e) => set(f.key, e.target.value)}
                      required={f.required}
                    >
                      <option value="" disabled={f.required}>
                        —
                      </option>
                      {f.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <Input
                      {...common}
                      type={f.kind === 'list' ? 'text' : f.kind}
                      step={f.step}
                      inputMode={f.kind === 'number' ? 'decimal' : undefined}
                      value={String(v ?? '')}
                      onChange={(e) => set(f.key, e.target.value)}
                      required={f.required}
                      maxLength={f.kind === 'text' || f.kind === 'list' ? 160 : undefined}
                    />
                  )}
                </Field>
              );
            })}
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <Button onClick={() => setForm(null)}>{t('cancel')}</Button>
              <Button type="submit" variant="pri" disabled={pending}>
                {form.id ? t('save') : t('create')}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </Card>
  );
}
