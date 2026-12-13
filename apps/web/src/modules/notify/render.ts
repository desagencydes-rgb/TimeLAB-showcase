// Email rendering (D2-M2-01). Owner: M2. Pure: no I/O, so it is unit-tested.
// Every email is FR or EN from messages/<locale>/mail.json, sent as HTML and plain text.
// The HTML has no images, scripts or remote resources; every value is escaped; the only link
// allowed is one that points to TimeLAB itself.
import { createTranslator } from 'next-intl';
import type { MailTemplate } from '@timelab/contracts';
import { getMessages, type Locale } from '@timelab/i18n';

export type RenderedMail = { subject: string; html: string; text: string };

const COLORS = {
  bg: '#f3f4f8',
  panel: '#ffffff',
  ink: '#161a26',
  sub: '#5f6678',
  line: '#e6e8ef',
  pri: '#5b55e8',
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The link must lead to this TimeLAB, never elsewhere (no open redirect through our emails). */
export function safeLink(link: string | undefined, appUrl: string): string | undefined {
  if (!link) return undefined;
  const target = new URL(link);
  const app = new URL(appUrl);
  if (target.origin !== app.origin) throw new Error('MAIL_LINK_OUTSIDE_APP');
  return target.toString();
}

const ACTION: Record<MailTemplate, boolean> = {
  'confirm-email': true,
  'password-reset': true,
  'account-approved': true,
  'account-rejected': false,
  'account-more-info': true,
};

export function renderMail(
  template: MailTemplate,
  data: Record<string, string>,
  locale: Locale,
  appUrl: string,
): RenderedMail {
  const t = createTranslator({ locale, messages: getMessages(locale), namespace: 'mail' });
  const has = (key: string) => t.has(`templates.${template}.${key}` as never);
  const tt = (key: string, values?: Record<string, string>) =>
    t(`templates.${template}.${key}` as never, values as never) as string;

  const name = (data.name ?? '').slice(0, 120);
  const note = (data.note ?? '').slice(0, 1000);
  const role =
    data.role && t.has(`roles.${data.role}` as never)
      ? (t(`roles.${data.role}` as never) as string)
      : '';
  const link = ACTION[template] ? safeLink(data.link, appUrl) : undefined;

  const subject = `TimeLAB · ${tt('subject')}`;
  const greeting = name ? (t('common.greeting', { name }) as string) : '';
  const paragraphs: string[] = [tt('body', { role })];
  if (note && has('note')) paragraphs.push(tt('note', { note }));
  if (has('ignore')) paragraphs.push(tt('ignore'));
  if (has('contact')) paragraphs.push(tt('contact'));

  const text = [
    greeting,
    '',
    ...paragraphs.flatMap((p) => [p, '']),
    ...(link ? [`${tt('action')}: ${link}`, ''] : []),
    t('common.signature'),
    '',
    '--',
    t('common.footer'),
  ]
    .filter((line, i, all) => !(line === '' && all[i - 1] === ''))
    .join('\n')
    .trim();

  const p = (s: string, style = '') =>
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:${COLORS.ink};${style}">${escapeHtml(s)}</p>`;
  const button = link
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:6px 0 18px"><tr><td style="border-radius:10px;background:${COLORS.pri}"><a href="${escapeHtml(link)}" style="display:inline-block;padding:11px 18px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px">${escapeHtml(tt('action'))}</a></td></tr></table>` +
      `<p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:${COLORS.sub}">${escapeHtml(t('common.linkHint'))}<br><span style="word-break:break-all">${escapeHtml(link)}</span></p>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${COLORS.bg};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${COLORS.bg};padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px">
<tr><td style="padding:0 4px 14px;font-size:18px;font-weight:700;color:${COLORS.ink}"><span style="display:inline-block;width:22px;height:22px;border-radius:6px;background:${COLORS.pri};vertical-align:-4px;margin-inline-end:8px"></span>TimeLAB</td></tr>
<tr><td style="background:${COLORS.panel};border:1px solid ${COLORS.line};border-radius:14px;padding:26px 24px">
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:${COLORS.ink}">${escapeHtml(tt('heading'))}</h1>
${greeting ? p(greeting) : ''}${paragraphs.map((s) => p(s)).join('')}${button}${p(t('common.signature'), `color:${COLORS.sub}`)}
</td></tr>
<tr><td style="padding:14px 6px 0;font-size:12px;line-height:1.5;color:${COLORS.sub}">${escapeHtml(t('common.footer'))}</td></tr>
</table></td></tr></table></body></html>`;

  return { subject, html, text };
}
