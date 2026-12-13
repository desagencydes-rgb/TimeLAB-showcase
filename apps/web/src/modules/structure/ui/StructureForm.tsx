'use client';
// Create and edit dialog for filières, years, classes and groups (D1-M3-03). Owner: M3.
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Dialog, Field, Input, Select, useToast } from '@timelab/ui';
import { createStructureAction, updateStructureAction } from '../actions';
import type { StructureResult } from '../structure-core';

export type TreeEntity = 'filiere' | 'year' | 'class' | 'group';

export type FormState = {
  entity: TreeEntity;
  /** Present when editing. */
  id?: string;
  /** Parent id: filiereId, yearId or classId. */
  parentId?: string;
  values: Record<string, string>;
  /** Groups of the class, for the "part of" list. */
  groupOptions?: { id: string; code: string; kind: string }[];
};

const FIELDS: Record<TreeEntity, string[]> = {
  filiere: ['code', 'name', 'language'],
  year: ['code', 'name'],
  class: ['code', 'name'],
  group: ['code', 'kind', 'parentGroupId', 'size'],
};

function toInput(f: FormState): Record<string, unknown> {
  const v = f.values;
  switch (f.entity) {
    case 'filiere':
      return { code: v.code, name: v.name, language: v.language };
    case 'year':
      return { filiereId: f.parentId, code: v.code, name: v.name };
    case 'class':
      return { yearId: f.parentId, code: v.code, name: v.name };
    case 'group':
      return {
        classId: f.parentId,
        code: v.code,
        kind: v.kind,
        parentGroupId: v.kind === 'CLASS' ? null : v.parentGroupId || null,
        size: v.size === '' ? null : Number(v.size),
      };
  }
}

export function StructureForm({ form, onClose }: { form: FormState; onClose: () => void }) {
  const t = useTranslations('structure');
  const tUi = useTranslations('ui');
  const toast = useToast();
  const [values, setValues] = useState(form.values);
  // UNKNOWN: the request itself failed (network, server error), not a refusal.
  const [result, setResult] = useState<
    | Extract<StructureResult, { ok: false }>
    | { ok: false; error: 'UNKNOWN'; fieldErrors?: undefined }
    | null
  >(null);
  const [pending, start] = useTransition();
  const editing = !!form.id;
  const set = (k: string) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [k]: e.target.value }));

  const fieldError = (k: string) => {
    const code = result?.fieldErrors?.[k]?.[0];
    if (!code) return undefined;
    return t.has(`fieldErrors.${code}`) ? t(`fieldErrors.${code}`) : t('fieldErrors.default');
  };
  const control = (k: string) => ({
    id: `sf-${k}`,
    name: k,
    'aria-invalid': fieldError(k) ? true : undefined,
    'aria-describedby': `sf-${k}-msg`,
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const input = toInput({ ...form, values });
      try {
        const r = editing
          ? await updateStructureAction(form.entity, form.id!, input)
          : await createStructureAction(form.entity, input);
        if (r.ok) {
          toast(t('saved'));
          onClose();
        } else setResult(r);
      } catch (err) {
        console.error(err);
        setResult({ ok: false, error: 'UNKNOWN' });
      }
    });
  };

  // Fields this dialog shows; an error on any other field goes in the alert at the top.
  const shown = FIELDS[form.entity].filter((k) => k !== 'parentGroupId' || values.kind !== 'CLASS');

  const parentChoices = (form.groupOptions ?? []).filter(
    (g) => g.id !== form.id && (values.kind === 'TP' ? g.kind !== 'TP' : g.kind === 'CLASS'),
  );

  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={tUi('close')}
      title={editing ? t(`edit.${form.entity}`) : t(`new.${form.entity}`)}
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {result && !Object.keys(result.fieldErrors ?? {}).some((k) => shown.includes(k)) && (
          <p role="alert" className="rounded-ctl bg-bad-50 px-3 py-2 text-body text-bad">
            {result.error === 'VALIDATION' ? t('errors.stale') : t(`errors.${result.error}`)}
          </p>
        )}
        {FIELDS[form.entity].includes('code') && (
          <Field
            id="sf-code"
            label={t('fields.code')}
            hint={form.entity === 'class' ? t('fields.classCodeHint') : t('fields.codeHint')}
            error={fieldError('code')}
          >
            <Input
              {...control('code')}
              value={values.code ?? ''}
              onChange={set('code')}
              maxLength={32}
              required
              data-autofocus
            />
          </Field>
        )}
        {FIELDS[form.entity].includes('name') && (
          <Field id="sf-name" label={t('fields.name')} error={fieldError('name')}>
            <Input
              {...control('name')}
              value={values.name ?? ''}
              onChange={set('name')}
              maxLength={160}
              required
            />
          </Field>
        )}
        {form.entity === 'filiere' && (
          <Field id="sf-language" label={t('fields.language')} error={fieldError('language')}>
            <Select
              {...control('language')}
              value={values.language ?? 'FR'}
              onChange={set('language')}
            >
              <option value="FR">{t('language.FR')}</option>
              <option value="EN">{t('language.EN')}</option>
            </Select>
          </Field>
        )}
        {form.entity === 'group' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="sf-kind" label={t('fields.kind')} error={fieldError('kind')}>
              <Select {...control('kind')} value={values.kind ?? 'TD'} onChange={set('kind')}>
                {(['CLASS', 'TD', 'TP'] as const).map((k) => (
                  <option key={k} value={k}>
                    {t(`kind.${k}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="sf-size" label={t('fields.size')} error={fieldError('size')}>
              <Input
                {...control('size')}
                type="number"
                inputMode="numeric"
                min={1}
                max={500}
                value={values.size ?? ''}
                onChange={set('size')}
                required
              />
            </Field>
            {values.kind !== 'CLASS' && (
              <Field
                id="sf-parentGroupId"
                label={t('fields.parent')}
                error={fieldError('parentGroupId')}
                className="sm:col-span-2"
              >
                <Select
                  {...control('parentGroupId')}
                  value={values.parentGroupId ?? ''}
                  onChange={set('parentGroupId')}
                  required
                >
                  <option value="" disabled>
                    —
                  </option>
                  {parentChoices.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.code} · {t(`kind.${g.kind}`)}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" variant="pri" disabled={pending}>
            {editing ? t('save') : t('create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
