'use client';
// Filière tree (D1-M3-03, S-05): years → classes → groups, with create, edit and delete.
// What the user may change is decided on the server; these flags only hide buttons. Owner: M3.
import { useState, useTransition, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Card, Chip, Dialog, EmptyState, Tag, cn, focusRing, useToast } from '@timelab/ui';
import { deleteStructureAction } from '../actions';
import type { FiliereTree } from '../queries';
import { StructureForm, type FormState, type TreeEntity } from './StructureForm';

type Group = FiliereTree[number]['years'][number]['classes'][number]['groups'][number];

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-mute hover:bg-panel2 hover:text-ink md:h-8 md:w-8',
        focusRing,
      )}
    >
      {children}
    </button>
  );
}

const Pencil = () => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />
  </svg>
);
const Trash = () => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
  </svg>
);
const Plus = () => <span aria-hidden="true">+</span>;

export function StructureView({
  tree,
  canCreateFiliere,
  writable,
}: {
  tree: FiliereTree;
  canCreateFiliere: boolean;
  writable: Record<string, boolean>;
}) {
  const t = useTranslations('structure');
  const toast = useToast();
  const [form, setForm] = useState<FormState | null>(null);
  const [toDelete, setToDelete] = useState<{ entity: TreeEntity; id: string; name: string } | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();

  const open = (
    entity: TreeEntity,
    values: Record<string, string>,
    extra: Partial<FormState> = {},
  ) => setForm({ entity, values, ...extra });

  const confirmDelete = () => {
    if (!toDelete) return;
    startDelete(async () => {
      try {
        const r = await deleteStructureAction(toDelete.entity, toDelete.id);
        if (r.ok) {
          toast(t('deleted'));
          setToDelete(null);
        } else setDeleteError(t(`errors.${r.error}`));
      } catch (err) {
        console.error(err);
        setDeleteError(t('errors.UNKNOWN'));
      }
    });
  };

  const rowActions = (
    entity: TreeEntity,
    name: string,
    id: string,
    edit: () => void,
    canEdit: boolean,
    canDelete: boolean,
  ) => (
    <span className="ms-auto flex items-center">
      {canEdit && (
        <IconButton label={t('editNamed', { name })} onClick={edit}>
          <Pencil />
        </IconButton>
      )}
      {canDelete && (
        <IconButton
          label={t('deleteNamed', { name })}
          onClick={() => {
            setDeleteError(null);
            setToDelete({ entity, id, name });
          }}
        >
          <Trash />
        </IconButton>
      )}
    </span>
  );

  const groupTree = (groups: Group[], classId: string, canWrite: boolean) => {
    const children = new Map<string | null, Group[]>();
    for (const g of groups) {
      const parent =
        g.parentGroupId && groups.some((p) => p.id === g.parentGroupId) ? g.parentGroupId : null;
      children.set(parent, [...(children.get(parent) ?? []), g]);
    }
    const options = groups.map((g) => ({ id: g.id, code: g.code, kind: g.kind }));
    const render = (parent: string | null, depth: number): ReactNode => {
      const list = children.get(parent);
      if (!list?.length) return null;
      return (
        <ul className={cn(depth > 0 && 'ms-3 border-s border-line ps-3')}>
          {list.map((g) => (
            <li key={g.id}>
              <div className="flex min-h-9 items-center gap-2">
                {g.kind === 'CLASS' ? (
                  <Chip tone="neutral">{t('kind.CLASS')}</Chip>
                ) : (
                  <Tag type={g.kind === 'TD' ? 'td' : 'tp'}>{g.kind}</Tag>
                )}
                <span className="font-semibold">{g.code}</span>
                <span className="text-small text-sub tabular-nums">
                  {t('students', { count: g.size })}
                </span>
                {rowActions(
                  'group',
                  g.code,
                  g.id,
                  () =>
                    open(
                      'group',
                      {
                        code: g.code,
                        kind: g.kind,
                        parentGroupId: g.parentGroupId ?? '',
                        size: String(g.size),
                      },
                      { id: g.id, parentId: classId, groupOptions: options },
                    ),
                  canWrite,
                  canWrite,
                )}
              </div>
              {render(g.id, depth + 1)}
            </li>
          ))}
        </ul>
      );
    };
    return render(null, 0);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <p className="max-w-2xl text-sub">{t('subtitle')}</p>
        </div>
        {canCreateFiliere && (
          <Button
            variant="pri"
            onClick={() => open('filiere', { code: '', name: '', language: 'FR' })}
          >
            <Plus /> {t('new.filiere')}
          </Button>
        )}
      </div>

      {tree.length === 0 && (
        <EmptyState
          title={t('empty.filieres')}
          action={
            canCreateFiliere ? (
              <Button
                variant="pri"
                onClick={() => open('filiere', { code: '', name: '', language: 'FR' })}
              >
                {t('new.filiere')}
              </Button>
            ) : undefined
          }
        >
          {canCreateFiliere ? t('empty.filieresHint') : t('empty.filieresNone')}
        </EmptyState>
      )}

      {tree.map((f) => {
        const canWrite = !!writable[f.id];
        return (
          <Card key={f.id} className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="pri">{f.code}</Chip>
              <h2 id={`f-${f.id}`} className="min-w-0 text-title font-display">
                {f.name}
              </h2>
              <Chip tone="neutral">{t(`language.${f.language}`)}</Chip>
              {!canWrite && <Chip tone="neutral">{t('readOnly')}</Chip>}
              {rowActions(
                'filiere',
                f.code,
                f.id,
                () =>
                  open(
                    'filiere',
                    { code: f.code, name: f.name, language: f.language },
                    { id: f.id },
                  ),
                canWrite,
                canCreateFiliere,
              )}
            </div>

            {f.years.length === 0 && <p className="text-sub">{t('empty.years')}</p>}

            {f.years.map((y) => (
              <section
                key={y.id}
                aria-labelledby={`y-${y.id}`}
                className="space-y-3 border-t border-line pt-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h3 id={`y-${y.id}`} className="text-heading">
                    {y.code} <span className="font-normal text-sub">· {y.name}</span>
                  </h3>
                  {rowActions(
                    'year',
                    y.code,
                    y.id,
                    () =>
                      open('year', { code: y.code, name: y.name }, { id: y.id, parentId: f.id }),
                    canWrite,
                    canWrite,
                  )}
                </div>
                {y.classes.length === 0 && (
                  <p className="text-small text-sub">{t('empty.classes')}</p>
                )}
                <div className="grid gap-3 lg:grid-cols-2">
                  {y.classes.map((c) => (
                    <div key={c.id} className="rounded-tile border border-line bg-panel2 p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-heading">{c.name}</div>
                          <div className="text-small text-mute">{c.code}</div>
                        </div>
                        {rowActions(
                          'class',
                          c.code,
                          c.id,
                          () =>
                            open(
                              'class',
                              { code: c.code, name: c.name },
                              { id: c.id, parentId: y.id },
                            ),
                          canWrite,
                          canWrite,
                        )}
                      </div>
                      {c.groups.length === 0 ? (
                        <p className="text-small text-sub">{t('empty.groups')}</p>
                      ) : (
                        groupTree(c.groups, c.id, canWrite)
                      )}
                      {canWrite && (
                        <Button
                          size="sm"
                          className="mt-2"
                          onClick={() =>
                            open(
                              'group',
                              {
                                code: '',
                                kind: c.groups.length ? 'TD' : 'CLASS',
                                parentGroupId: c.groups.find((g) => g.kind === 'CLASS')?.id ?? '',
                                size: '',
                              },
                              {
                                parentId: c.id,
                                groupOptions: c.groups.map((g) => ({
                                  id: g.id,
                                  code: g.code,
                                  kind: g.kind,
                                })),
                              },
                            )
                          }
                        >
                          <Plus /> {t('new.group')}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                {canWrite && (
                  <Button
                    size="sm"
                    onClick={() => open('class', { code: '', name: '' }, { parentId: y.id })}
                  >
                    <Plus /> {t('new.class')}
                  </Button>
                )}
              </section>
            ))}

            {canWrite && (
              <div className="border-t border-line pt-4">
                <Button
                  size="sm"
                  onClick={() => open('year', { code: '', name: '' }, { parentId: f.id })}
                >
                  <Plus /> {t('new.year')}
                </Button>
              </div>
            )}
          </Card>
        );
      })}

      {form && (
        <StructureForm
          key={`${form.entity}-${form.id ?? 'new'}`}
          form={form}
          onClose={() => setForm(null)}
        />
      )}

      <Dialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        closeLabel={t('cancel')}
        title={toDelete ? t('deleteNamed', { name: toDelete.name }) : ''}
        description={toDelete ? t('confirmDelete', { name: toDelete.name }) : undefined}
        footer={
          <>
            <Button onClick={() => setToDelete(null)}>{t('cancel')}</Button>
            <Button variant="bad" onClick={confirmDelete} disabled={deleting}>
              {t('delete')}
            </Button>
          </>
        }
      >
        {deleteError && (
          <p role="alert" className="rounded-ctl bg-bad-50 px-3 py-2 text-body text-bad">
            {deleteError}
          </p>
        )}
      </Dialog>
    </div>
  );
}
