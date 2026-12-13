// Sends one test email with the SMTP settings from .env (docs/ops/email.md).
//   pnpm mail:test you@example.com
import { resolve } from 'node:path';
import { config } from 'dotenv';
import nodemailer from 'nodemailer';
import { smtpTransportOptions } from '@timelab/security';

config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });
const to = process.argv[2];
if (!to) {
  console.error('Usage: pnpm mail:test you@example.com');
  process.exit(1);
}
const host = process.env.SMTP_HOST;
if (!host) {
  console.error('SMTP_HOST is not set in .env');
  process.exit(1);
}
const transport = nodemailer.createTransport(smtpTransportOptions());
transport
  .sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject: 'TimeLAB · test email',
    text: `This is a test from TimeLAB (${new Date().toISOString()}). If you see it, SMTP works.`,
  })
  .then((info) =>
    console.log(
      `Sent through ${host}:${smtpTransportOptions().port}. Message id: ${info.messageId}`,
    ),
  )
  .catch((e: unknown) => {
    console.error(`Failed: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
  });
