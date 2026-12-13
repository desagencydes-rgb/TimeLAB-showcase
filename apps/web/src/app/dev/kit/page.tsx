// Design kit (D1-M3-01): every component of board u00, side by side in light and dark.
// Development only, like the dev login.
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  Chip,
  EmptyState,
  Field,
  Input,
  Logo,
  Select,
  Table,
  Tabs,
  Tag,
  TBody,
  Td,
  Textarea,
  Th,
  THead,
  Tr,
} from '@timelab/ui';
import { isDevLoginEnabled } from '@/lib/dev-login';
import { KitInteractive } from './KitInteractive';

export const dynamic = 'force-dynamic';

async function Kit({ theme }: { theme: 'light' | 'dark' }) {
  const t = await getTranslations('ui.kit');
  const id = (s: string) => `${theme}-${s}`;
  const section = 'text-small font-semibold uppercase tracking-wide text-mute';
  return (
    <section data-theme={theme} className="space-y-5 rounded-card bg-bg p-4 text-ink md:p-6">
      <h2 className="flex items-center gap-2 text-title font-display">
        <Logo /> {theme === 'light' ? t('light') : t('dark')}
      </h2>

      <Card className="space-y-3">
        <h3 className={section}>{t('buttons')}</h3>
        <div className="flex flex-wrap gap-2">
          <Button variant="pri">{t('submit')}</Button>
          <Button>{t('check')}</Button>
          <Button variant="ai">{t('ai')}</Button>
          <Button variant="bad">{t('reject')}</Button>
          <Button variant="ok">{t('approve')}</Button>
          <Button size="sm">{t('small')}</Button>
          <Button variant="pri" disabled>
            {t('submit')}
          </Button>
        </div>
      </Card>

      <Card className="space-y-3">
        <h3 className={section}>{t('chips')}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="neutral">{t('year')}</Chip>
          <Chip tone="pri">{t('change')}</Chip>
          <Chip tone="ok">{t('approved')}</Chip>
          <Chip tone="warn">{t('pending')}</Chip>
          <Chip tone="bad">{t('violations')}</Chip>
          <Tag type="cm">CM</Tag>
          <Tag type="td">TD</Tag>
          <Tag type="tp">TP</Tag>
          <Tag type="rat">RAT</Tag>
          <Tag type="remote">{t('remote')}</Tag>
        </div>
      </Card>

      <Card className="grid gap-4 sm:grid-cols-2">
        <h3 className={`${section} sm:col-span-2`}>{t('controls')}</h3>
        <Field id={id('name')} label={t('fieldLabel')} hint={t('fieldHint')}>
          <Input id={id('name')} placeholder="SDBDIA CI1" />
        </Field>
        <Field id={id('code')} label="Code" error={t('fieldError')}>
          <Input
            id={id('code')}
            defaultValue="CI1"
            aria-invalid
            aria-describedby={`${id('code')}-msg`}
          />
        </Field>
        <Field id={id('type')} label={t('selectLabel')}>
          <Select id={id('type')} defaultValue="TD">
            <option>CM</option>
            <option>TD</option>
            <option>TP</option>
          </Select>
        </Field>
        <Field id={id('search')} label={t('search')}>
          <Input id={id('search')} type="search" placeholder={t('search')} />
        </Field>
        <Field id={id('notes')} label={t('notes')} className="sm:col-span-2">
          <Textarea id={id('notes')} />
        </Field>
      </Card>

      <Card>
        <CardHeader
          title={t('cardTitle')}
          meta={
            <>
              <Chip tone="bad">{t('violations')}</Chip>
            </>
          }
          actions={<Button size="sm">{t('check')}</Button>}
        />
        <div className="mb-4 flex items-center gap-2">
          <Avatar name="M. Haddou" />
          <Avatar name="Pr. Amrani" />
          <Avatar name="Samira Bennani" size="sm" />
        </div>
        <Table>
          <THead>
            <Tr>
              <Th>{t('colName')}</Th>
              <Th>{t('colRole')}</Th>
              <Th>{t('colStatus')}</Th>
            </Tr>
          </THead>
          <TBody>
            <Tr>
              <Td>Pr. Amrani</Td>
              <Td>PES</Td>
              <Td>
                <Chip tone="ok">{t('approved')}</Chip>
              </Td>
            </Tr>
            <Tr>
              <Td>M. El Fassi</Td>
              <Td>VAC</Td>
              <Td>
                <Chip tone="warn">{t('pending')}</Chip>
              </Td>
            </Tr>
          </TBody>
        </Table>
      </Card>

      <EmptyState title={t('empty')} action={<Button variant="pri">{t('emptyAction')}</Button>}>
        {t('emptyHint')}
      </EmptyState>

      <Card className="space-y-3">
        <h3 className={section}>{t('overlays')}</h3>
        <Tabs
          label={t('tabsLabel')}
          items={[
            { href: '#', label: t('tabWaiting'), active: true, count: 4 },
            { href: '#open', label: t('tabOpen') },
            { href: '#decided', label: t('tabDecided') },
          ]}
        />
        <KitInteractive />
      </Card>
    </section>
  );
}

export default async function KitPage() {
  if (!isDevLoginEnabled()) notFound();
  const t = await getTranslations('ui.kit');
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-4 md:p-6">
      <h1 className="text-display font-display">{t('title')}</h1>
      <p className="text-sub">{t('hint')}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Kit theme="light" />
        <Kit theme="dark" />
      </div>
    </main>
  );
}
