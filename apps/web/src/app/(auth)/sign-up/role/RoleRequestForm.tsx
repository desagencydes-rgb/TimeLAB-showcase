'use client';

import { useActionState, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Role, ScopeType } from '@timelab/contracts';
import { Button, Input, Label } from '@timelab/ui';
import { submitRoleRequestAction, type RoleRequestActionState } from '@/modules/accounts/actions';
import type { ScopeFiliereOption } from '@/modules/accounts/role-request';

type Props = {
  filieres: ScopeFiliereOption[];
  initial?: {
    role: Role;
    scopeType: ScopeType;
    scopeId: string | null;
    idType: 'CNE' | 'STAFF' | null;
    idNumber: string | null;
  };
};

const SELECTABLE_ROLES: Role[] = [
  'STUDENT',
  'PROFESSOR',
  'COORDINATOR',
  'SCOLARITE',
  'ADMIN_ACTING',
  'ADMIN_VIEWER',
];

const initialState: RoleRequestActionState = {};

export function RoleRequestForm({ filieres, initial }: Props) {
  const t = useTranslations('accounts.roleRequest');
  const [state, action, pending] = useActionState(submitRoleRequestAction, initialState);

  const [role, setRole] = useState<Role>(initial?.role ?? 'STUDENT');

  // Derive initial filiere/year/class/group selections if editing an existing request
  const initialSelections = useMemo(() => {
    const firstFiliere = filieres[0];
    const defaultFiliereId = firstFiliere?.id ?? '';
    const defaultYearId = firstFiliere?.years[0]?.id ?? '';
    const defaultClassId = firstFiliere?.years[0]?.classes[0]?.id ?? '';
    const defaultGroupId = firstFiliere?.years[0]?.classes[0]?.groups[0]?.id ?? '';

    if (!initial?.scopeId) {
      return {
        filiereId: defaultFiliereId,
        yearId: defaultYearId,
        classId: defaultClassId,
        groupId: defaultGroupId,
      };
    }

    for (const f of filieres) {
      if (initial.scopeType === 'FILIERE' && f.id === initial.scopeId) {
        return {
          filiereId: f.id,
          yearId: f.years[0]?.id ?? '',
          classId: f.years[0]?.classes[0]?.id ?? '',
          groupId: f.years[0]?.classes[0]?.groups[0]?.id ?? '',
        };
      }
      for (const y of f.years) {
        if (initial.scopeType === 'YEAR' && y.id === initial.scopeId) {
          return {
            filiereId: f.id,
            yearId: y.id,
            classId: y.classes[0]?.id ?? '',
            groupId: y.classes[0]?.groups[0]?.id ?? '',
          };
        }
        for (const c of y.classes) {
          if (initial.scopeType === 'CLASS' && c.id === initial.scopeId) {
            return {
              filiereId: f.id,
              yearId: y.id,
              classId: c.id,
              groupId: c.groups[0]?.id ?? '',
            };
          }
          for (const g of c.groups) {
            if (initial.scopeType === 'GROUP' && g.id === initial.scopeId) {
              return {
                filiereId: f.id,
                yearId: y.id,
                classId: c.id,
                groupId: g.id,
              };
            }
          }
        }
      }
    }

    return {
      filiereId: defaultFiliereId,
      yearId: defaultYearId,
      classId: defaultClassId,
      groupId: defaultGroupId,
    };
  }, [filieres, initial]);

  const [filiereId, setFiliereId] = useState(initialSelections.filiereId);
  const [yearId, setYearId] = useState(initialSelections.yearId);
  const [classId, setClassId] = useState(initialSelections.classId);
  const [groupId, setGroupId] = useState(initialSelections.groupId);
  const [idNumber, setIdNumber] = useState(initial?.idNumber ?? '');

  const currentFiliere = filieres.find((f) => f.id === filiereId) ?? filieres[0];
  const years = currentFiliere?.years ?? [];
  const currentYear = years.find((y) => y.id === yearId) ?? years[0];
  const classes = currentYear?.classes ?? [];
  const currentClass = classes.find((c) => c.id === classId) ?? classes[0];
  const groups = currentClass?.groups ?? [];
  const currentGroup = groups.find((g) => g.id === groupId) ?? groups[0];

  const idType: 'CNE' | 'STAFF' = role === 'STUDENT' ? 'CNE' : 'STAFF';

  const computedScope: { scopeType: ScopeType; scopeId: string } = useMemo(() => {
    if (role === 'STUDENT') {
      if (currentGroup) return { scopeType: 'GROUP', scopeId: currentGroup.id };
      if (currentClass) return { scopeType: 'CLASS', scopeId: currentClass.id };
      if (currentYear) return { scopeType: 'YEAR', scopeId: currentYear.id };
      return { scopeType: 'FILIERE', scopeId: currentFiliere?.id ?? '' };
    }
    if (role === 'COORDINATOR') {
      return { scopeType: 'FILIERE', scopeId: currentFiliere?.id ?? '' };
    }
    return { scopeType: 'SCHOOL', scopeId: '' };
  }, [role, currentGroup, currentClass, currentYear, currentFiliere]);

  const bannerError =
    state.error === 'INVALID_CNE'
      ? t('errors.invalidCne')
      : state.error === 'INVALID_SCOPE'
        ? t('errors.invalidScope')
        : state.error === 'NOT_EDITABLE'
          ? t('errors.notEditable')
          : state.error === 'VALIDATION_ERROR'
            ? t('errors.validation')
            : null;

  return (
    <form action={action} className="space-y-5" noValidate>
      {bannerError && (
        <div
          role="alert"
          className="rounded-ctl border border-bad/40 bg-bad/10 px-3 py-2 text-small text-bad"
        >
          {bannerError}
        </div>
      )}

      <input type="hidden" name="scopeType" value={computedScope.scopeType} />
      <input type="hidden" name="scopeId" value={computedScope.scopeId} />
      <input type="hidden" name="idType" value={idType} />

      <div className="space-y-2">
        <Label>{t('roleLabel')}</Label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SELECTABLE_ROLES.map((r) => {
            const active = role === r;
            return (
              <label
                key={r}
                className={`flex cursor-pointer items-start gap-2.5 rounded-ctl border px-3 py-2.5 text-small transition-colors ${
                  active
                    ? 'border-pri bg-pri/10 text-ink'
                    : 'border-line bg-panel text-sub hover:bg-panel2'
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={r}
                  checked={active}
                  onChange={() => setRole(r)}
                  className="mt-0.5 accent-[color:var(--pri)]"
                />
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{t(`roles.${r}.label`)}</span>
                  <span className="block text-xs text-sub">{t(`roles.${r}.desc`)}</span>
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {(role === 'STUDENT' || role === 'COORDINATOR') && (
        <div className="space-y-3 rounded-ctl border border-line bg-panel2 p-3">
          <div className="text-small font-semibold text-ink">{t('scopeHeading')}</div>

          <div className="space-y-1">
            <Label htmlFor="scope-filiere">{t('filiereLabel')}</Label>
            <select
              id="scope-filiere"
              value={currentFiliere?.id ?? ''}
              onChange={(e) => {
                const nextF = filieres.find((f) => f.id === e.target.value);
                setFiliereId(e.target.value);
                setYearId(nextF?.years[0]?.id ?? '');
                setClassId(nextF?.years[0]?.classes[0]?.id ?? '');
                setGroupId(nextF?.years[0]?.classes[0]?.groups[0]?.id ?? '');
              }}
              className="w-full rounded-ctl border border-line bg-panel px-3 py-2 text-body text-ink"
            >
              {filieres.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} — {f.name}
                </option>
              ))}
            </select>
          </div>

          {role === 'STUDENT' && years.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="scope-year">{t('yearLabel')}</Label>
                <select
                  id="scope-year"
                  value={currentYear?.id ?? ''}
                  onChange={(e) => {
                    const nextY = years.find((y) => y.id === e.target.value);
                    setYearId(e.target.value);
                    setClassId(nextY?.classes[0]?.id ?? '');
                    setGroupId(nextY?.classes[0]?.groups[0]?.id ?? '');
                  }}
                  className="w-full rounded-ctl border border-line bg-panel px-3 py-2 text-body text-ink"
                >
                  {years.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.code} — {y.name}
                    </option>
                  ))}
                </select>
              </div>

              {classes.length > 0 && (
                <div className="space-y-1">
                  <Label htmlFor="scope-class">{t('classLabel')}</Label>
                  <select
                    id="scope-class"
                    value={currentClass?.id ?? ''}
                    onChange={(e) => {
                      const nextC = classes.find((c) => c.id === e.target.value);
                      setClassId(e.target.value);
                      setGroupId(nextC?.groups[0]?.id ?? '');
                    }}
                    className="w-full rounded-ctl border border-line bg-panel px-3 py-2 text-body text-ink"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {role === 'STUDENT' && groups.length > 0 && (
            <div className="space-y-1">
              <Label htmlFor="scope-group">{t('groupLabel')}</Label>
              <select
                id="scope-group"
                value={currentGroup?.id ?? ''}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full rounded-ctl border border-line bg-panel px-3 py-2 text-body text-ink"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.code} ({g.kind})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {role !== 'STUDENT' && role !== 'COORDINATOR' && (
        <div className="rounded-ctl border border-line bg-panel2 px-3 py-2 text-small text-sub">
          {t('schoolScopeNotice')}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="id-number">
          {idType === 'CNE' ? t('cneLabel') : t('staffNumberLabel')}
        </Label>
        <Input
          id="id-number"
          name="idNumber"
          type="text"
          value={idNumber}
          onChange={(e) => setIdNumber(e.target.value)}
          placeholder={idType === 'CNE' ? t('cnePlaceholder') : t('staffPlaceholder')}
          required
        />
        <p className="text-small text-sub">{idType === 'CNE' ? t('cneHint') : t('staffHint')}</p>
      </div>

      <Button type="submit" variant="pri" className="w-full" disabled={pending}>
        {pending ? t('submitting') : initial ? t('updateSubmit') : t('submit')}
      </Button>
    </form>
  );
}
