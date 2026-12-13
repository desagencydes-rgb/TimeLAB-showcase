'use client';
// Place or edit one session (D2-M3-03). Owner: M3.
// Professors come from the class's teaching assignments only (the server refuses anything else).
import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Day, Session, SessionType } from '@timelab/contracts';
import { Button, Dialog, Field, Select } from '@timelab/ui';
import type { BuilderData } from '../load';

export type DialogTarget =
  { mode: 'new'; day: Day; slotId: string; groupId?: string } | { mode: 'edit'; session: Session };

const TYPES: SessionType[] = ['CM', 'TD', 'TP'];

export function SessionDialog({
  target,
  data,
  days,
  onClose,
  onApply,
}: {
  target: DialogTarget;
  data: BuilderData;
  days: Day[];
  onClose: () => void;
  /** next = null removes the session; id = the session being replaced (edit). */
  onApply: (next: Session | null, id?: string) => void;
}) {
  const t = useTranslations('builder');
  const tDays = useTranslations('views.days');
  const { base, assignments, elements } = data;
  const editing = target.mode === 'edit' ? target.session : null;

  const [elementId, setElementId] = useState(editing?.elementId ?? elements[0]?.id ?? '');
  const [type, setType] = useState<SessionType>(editing?.type ?? 'CM');
  const [groupId, setGroupId] = useState(
    editing?.groupId ?? (target.mode === 'new' && target.groupId ? target.groupId : ''),
  );
  const [professorId, setProfessorId] = useState(editing?.professorId ?? '');
  const [roomId, setRoomId] = useState(editing?.roomId ?? '');
  const [remote, setRemote] = useState(editing?.remote ?? false);
  const [slotId, setSlotId] = useState(
    editing?.slotId ?? (target.mode === 'new' ? target.slotId : ''),
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  const forElement = assignments.filter((a) => a.elementId === elementId);
  const typeOptions = forElement.length
    ? TYPES.filter((ty) => forElement.some((a) => a.type === ty))
    : TYPES;
  const effType = typeOptions.includes(type) ? type : (typeOptions[0] ?? 'CM');
  const forType = forElement.filter((a) => a.type === effType);
  const groupOptions = base.groups.filter(
    (g) => forType.length === 0 || forType.some((a) => a.groupId === g.id),
  );
  const effGroup = groupOptions.some((g) => g.id === groupId)
    ? groupId
    : (groupOptions[0]?.id ?? '');
  const profOptions = useMemo(
    () =>
      forType
        .filter((a) => a.groupId === effGroup)
        .map((a) => base.professors.find((p) => p.id === a.professorId))
        .filter((p): p is NonNullable<typeof p> => !!p),
    [forType, effGroup, base.professors],
  );
  const effProf = profOptions.some((p) => p.id === professorId)
    ? professorId
    : (profOptions[0]?.id ?? '');
  const slot = base.slots.find((s) => s.id === slotId);
  const element = elements.find((e) => e.id === elementId);
  const canSave = !!element && !!effGroup && !!effProf && !!slot;

  const save = () => {
    if (!canSave || !slot) return;
    const next: Session = {
      id: editing?.id ?? `new-${crypto.randomUUID()}`,
      elementId,
      moduleId: element.moduleId,
      type: effType,
      groupId: effGroup,
      professorId: effProf,
      roomId: remote ? null : roomId || null,
      remote,
      day: slot.day,
      slotId: slot.id,
    };
    onApply(next, editing?.id);
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={editing ? t('dialog.editTitle') : t('dialog.newTitle')}
      closeLabel={t('dialog.close')}
      footer={
        confirmDelete ? (
          <>
            <span className="me-auto self-center text-body">{t('dialog.deleteConfirm')}</span>
            <Button onClick={() => setConfirmDelete(false)}>{t('dialog.cancel')}</Button>
            <Button variant="bad" onClick={() => onApply(null, editing?.id)}>
              {t('dialog.delete')}
            </Button>
          </>
        ) : (
          <>
            {editing && (
              <Button variant="bad" className="me-auto" onClick={() => setConfirmDelete(true)}>
                {t('dialog.delete')}
              </Button>
            )}
            <Button onClick={onClose}>{t('dialog.cancel')}</Button>
            <Button variant="pri" onClick={save} disabled={!canSave}>
              {editing ? t('dialog.save') : t('dialog.place')}
            </Button>
          </>
        )
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="sd-element" label={t('dialog.element')} className="sm:col-span-2">
          <Select
            id="sd-element"
            data-autofocus
            value={elementId}
            onChange={(e) => setElementId(e.target.value)}
          >
            {elements.map((e) => (
              <option key={e.id} value={e.id}>
                {e.moduleName === e.name ? e.name : `${e.moduleName} · ${e.name}`} ({e.code})
              </option>
            ))}
          </Select>
        </Field>
        <Field id="sd-type" label={t('dialog.type')}>
          <Select
            id="sd-type"
            value={effType}
            onChange={(e) => setType(e.target.value as SessionType)}
          >
            {typeOptions.map((ty) => (
              <option key={ty} value={ty}>
                {t(`types.${ty}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="sd-group" label={t('dialog.group')}>
          <Select id="sd-group" value={effGroup} onChange={(e) => setGroupId(e.target.value)}>
            {groupOptions.map((g) => (
              <option key={g.id} value={g.id}>
                {g.code}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="sd-professor" label={t('dialog.professor')} className="sm:col-span-2">
          {profOptions.length ? (
            <Select
              id="sd-professor"
              value={effProf}
              onChange={(e) => setProfessorId(e.target.value)}
            >
              {profOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          ) : (
            <p id="sd-professor" className="rounded-ctl bg-warn-50 p-2 text-body text-warn">
              {t('dialog.noAssignment')}
            </p>
          )}
        </Field>
        <Field id="sd-room" label={t('dialog.room')}>
          <Select
            id="sd-room"
            value={remote ? '' : roomId}
            disabled={remote}
            onChange={(e) => setRoomId(e.target.value)}
          >
            <option value="">{t('noRoom')}</option>
            {base.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} · {r.capacity}
              </option>
            ))}
          </Select>
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-body">
          <input
            type="checkbox"
            checked={remote}
            onChange={(e) => setRemote(e.target.checked)}
            className="h-4 w-4 accent-[color:var(--pri)]"
          />
          {t('dialog.remote')}
        </label>
        <Field id="sd-when" label={t('dialog.when')} className="sm:col-span-2">
          <Select id="sd-when" value={slotId} onChange={(e) => setSlotId(e.target.value)}>
            {days.flatMap((d) =>
              base.slots
                .filter((s) => s.day === d)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {tDays(d)} {s.start}–{s.end}
                  </option>
                )),
            )}
          </Select>
        </Field>
      </div>
    </Dialog>
  );
}
