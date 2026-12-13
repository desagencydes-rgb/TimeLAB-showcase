'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Dialog, Field, Input, ToastProvider, useToast } from '@timelab/ui';

function Inner() {
  const t = useTranslations('ui');
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setOpen(true)}>{t('kit.openDialog')}</Button>
      <Button onClick={() => toast(t('kit.toastText'))}>{t('kit.showToast')}</Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('kit.dialogTitle')}
        description={t('kit.dialogText')}
        closeLabel={t('close')}
        footer={
          <>
            <Button onClick={() => setOpen(false)}>{t('kit.cancel')}</Button>
            <Button
              variant="pri"
              onClick={() => {
                setOpen(false);
                toast(t('kit.toastText'));
              }}
            >
              {t('kit.create')}
            </Button>
          </>
        }
      >
        <Field id="kit-dialog-name" label={t('kit.fieldLabel')} hint={t('kit.fieldHint')}>
          <Input id="kit-dialog-name" defaultValue="SDBDIA CI1" data-autofocus />
        </Field>
      </Dialog>
    </div>
  );
}

export function KitInteractive() {
  return (
    <ToastProvider>
      <Inner />
    </ToastProvider>
  );
}
