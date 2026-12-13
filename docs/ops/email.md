# Email: setup guide (owner: M1)

TimeLAB sends a few emails: the Direction invitation, email confirmation, password reset, account decisions and, later, digests. Every sender goes through one TLS policy (`smtpTransportOptions` in `@timelab/security`):

- port **465**: TLS from the first byte
- any other port (usually **587**): STARTTLS is **required**; the app refuses to send in clear text
- TLS 1.2 or newer, and the server's certificate is always checked
- the only exception is Mailpit on your own machine

There are three stages. You only need the first one today.

---

## Stage 1 · Now: Mailpit on your machine (nothing to buy, nothing to configure)

Mailpit catches every email locally. Nothing ever leaves your computer, so it is safe with any data.

1. Start it, either way:
   - with Docker: `pnpm services:up`
   - without Docker (macOS): `brew install mailpit`, then
     `mailpit --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025`.
     The two `127.0.0.1` addresses keep Mailpit reachable from your own machine only; its default would accept connections from the whole network.
2. Keep the defaults in `.env`:
   ```
   SMTP_HOST="localhost"
   SMTP_PORT="1025"
   SMTP_USER=""
   SMTP_PASS=""
   ```
3. Open http://localhost:8025 to read the emails.
4. Test: `pnpm mail:test you@example.test`. The message appears in Mailpit.

The team works like this until TimeLAB is installed on the school's server.

---

## Stage 2 · When TimeLAB moves to the school's server: the school's own mail relay (recommended)

This keeps all email inside the university's systems, which is best for privacy (law 09-08) and needs no outside account. It is **question Q62** to the school.

Ask the school's IT department for:

| What | Example | Goes in |
|---|---|---|
| SMTP server name | `smtp.uiz.ac.ma` | `SMTP_HOST` |
| Port and encryption | 587 with STARTTLS, or 465 with TLS | `SMTP_PORT` |
| A dedicated account for the app (not a person's mailbox), with its password | `timelab@…` | `SMTP_USER`, `SMTP_PASS` |
| The sender address the app may use | `TimeLAB <no-reply@ensiasd.ma>` | `MAIL_FROM` |
| Confirmation that the school's domain already has SPF, DKIM and DMARC that cover this relay | | nothing to set on our side |

Then:

1. Put the values in the **server's** `.env` (`chmod 600`), never in the repository.
2. On the server: `pnpm mail:test your.name@school-address`. You should see `Sent through …`.
3. Check that the email arrived in the inbox, not in spam. If it went to spam, send the full headers of the received email to the school's IT: they are the ones who fix SPF/DKIM.

If the IT department says plain port 25 without TLS: do not accept. Ask for 587 with STARTTLS. The app will refuse to send otherwise, on purpose.

---

## Stage 3 · Optional, only for testing real delivery before the school server exists

Only if you want to see TimeLAB emails arrive in a real inbox (your phone, a teammate's Gmail) during the demo period. **Never with real student data**: only the demo seed and team members.

**A university address (`@edu.uiz.ac.ma`) cannot be used here.** The mail is Google Workspace, and the university's Google admin has turned off app passwords for student accounts: the App passwords page answers "403". Do not look for a way around it.

Pick a provider based in the EU, which is closer to Moroccan data-protection rules than US providers: **Brevo** or **Mailjet** (both French). Both have a free tier large enough for testing.

1. **Create the account** with a team email address you control. Turn on two-factor authentication for the account immediately.
2. **Verify a single sender.** We have no domain, so use the provider's "single sender" or "sender address" verification: enter one address you own (for example your own Gmail), and click the link they send you. That address becomes `MAIL_FROM`.
3. **Create SMTP credentials.** In the provider's SMTP settings, generate an SMTP key or password just for TimeLAB. Note the server name and port it shows (for Brevo it is usually `smtp-relay.brevo.com`, port 587; for Mailjet `in-v3.mailjet.com`, port 587; trust what the page shows over this guide).
4. **Put them in your local `.env` only** (never in chat, a commit or a screenshot):
   ```
   SMTP_HOST="<server name from the provider>"
   SMTP_PORT="587"
   SMTP_USER="<SMTP login from the provider>"
   SMTP_PASS="<SMTP key from the provider>"
   MAIL_FROM="TimeLAB <the-address-you-verified>"
   ```
5. **Test:** `pnpm mail:test your.other.address@gmail.com`. You should see `Sent through …:587`.
6. **When the demo period ends**, delete the SMTP key in the provider's dashboard and switch `.env` back to Mailpit.

Expect some of these emails to land in spam: without our own domain there is no SPF, DKIM or DMARC for TimeLAB. That is fine for testing and is solved by stage 2.

If the CI pipeline ever needs to send real email (it does not today), the same four values go into **GitHub → Settings → Secrets and variables → Actions**, never into the workflow file.

---

## Troubleshooting

| Message from `pnpm mail:test` | Meaning | What to do |
|---|---|---|
| `SMTP_HOST is not set in .env` | `.env` has no SMTP settings | Copy them from `.env.example` |
| `ECONNREFUSED` on localhost | Mailpit is not running | `pnpm services:up`, or `mailpit --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025` |
| Google's App passwords page shows `403` | Your Google admin turned app passwords off (the case for UIZ accounts) | Use Mailpit, or stage 3 with a provider |
| `Invalid login` / `535` | Wrong user or key | Generate a new SMTP key; the account password is not the SMTP key |
| `certificate` / `self-signed` errors | The server's certificate is not trusted | Ask the server's owner to fix it. Never turn certificate checks off |
| `STARTTLS` / `requireTLS` errors | The server does not offer encryption on that port | Use port 587 or 465 |
| `Sender not verified` | `MAIL_FROM` is not the verified address | Use exactly the verified address |
