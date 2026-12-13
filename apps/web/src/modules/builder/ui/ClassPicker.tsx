'use client';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Select } from '@timelab/ui';

export function ClassPicker({
  classes,
  value,
  basePath,
}: {
  classes: { id: string; code: string; name: string; filiere: string }[];
  value: string;
  basePath: string;
}) {
  const t = useTranslations('builder');
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-small text-sub">
      <span>{t('class')}</span>
      <Select
        value={value}
        className="w-auto min-w-48"
        onChange={(e) => router.push(`${basePath}?class=${encodeURIComponent(e.target.value)}`)}
      >
        {classes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.code} · {c.name}
          </option>
        ))}
      </Select>
    </label>
  );
}
