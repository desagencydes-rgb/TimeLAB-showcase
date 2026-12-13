// Email sending (D2-M2-01). Owner: M2.
// Transport from smtpTransportOptions() (@timelab/security): TLS required except for Mailpit on
// this machine (http://localhost:8025). Content from render.ts: FR/EN, HTML and plain text.
import 'server-only';
import nodemailer from 'nodemailer';
import type { MailTemplate, SendMailFn } from '@timelab/contracts';
import { smtpTransportOptions } from '@timelab/security';
import { renderMail } from './render';

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
const transporter = () => (transport ??= nodemailer.createTransport(smtpTransportOptions()));

export const appUrl = () => process.env.APP_URL ?? process.env.AUTH_URL ?? 'http://localhost:3000';

/** Sends one email; throws when it cannot be delivered. */
export const sendMail: SendMailFn = async (to, template, data, locale) => {
  const mail = renderMail(template, data, locale, appUrl());
  await transporter().sendMail({
    from: process.env.MAIL_FROM ?? 'TimeLAB <no-reply@example.test>',
    to,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });
};

/**
 * For flows that must go on when mail is down (a decision is still recorded, a reset request
 * still answers the same). Logs which template failed, never the address or the link.
 */
export async function deliverMail(
  to: string,
  template: MailTemplate,
  data: Record<string, string>,
  locale: string,
): Promise<boolean> {
  try {
    await sendMail(to, template, data, locale === 'en' ? 'en' : 'fr');
    return true;
  } catch (e) {
    console.error(`[mail] ${template} not delivered: ${(e as Error).message.slice(0, 120)}`);
    return false;
  }
}
