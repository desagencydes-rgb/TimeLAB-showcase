// SMTP connection policy (owner: M1). Every sender in TimeLAB builds its transport from this,
// so the TLS rules live in one place. Guide: docs/ops/email.md.
//
// - Port 465: TLS from the first byte (implicit TLS).
// - Any other port: STARTTLS is required; the message is never sent in clear text.
// - TLS 1.2 or newer, and the server certificate is always verified.
// - The only exception is a mail catcher on this machine (Mailpit), which has no TLS.

export type SmtpEnv = Record<string, string | undefined>;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'mailpit']);

export function smtpTransportOptions(env: SmtpEnv = process.env) {
  const host = env.SMTP_HOST || 'localhost';
  const port = Number(env.SMTP_PORT || (LOCAL_HOSTS.has(host) ? 1025 : 587));
  const local = LOCAL_HOSTS.has(host);
  return {
    host,
    port,
    secure: port === 465,
    requireTLS: !local && port !== 465,
    ignoreTLS: local,
    tls: { minVersion: 'TLSv1.2' as const, rejectUnauthorized: true },
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } : undefined,
  };
}
