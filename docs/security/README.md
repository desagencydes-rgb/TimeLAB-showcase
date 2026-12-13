# TimeLAB security baseline

TimeLAB holds personal data about students and staff: names, ID numbers (CNE), timetables, absences and, later, grades. Moroccan law 09-08 applies. The bar is the **OWASP Application Security Verification Standard (ASVS) level 2** for the whole app, and **level 3** for sign-in, sessions and everything administrators can do.

This page is the checklist. Every control has one owner and one task. Nothing here is optional for v1.0 unless it says so. Owners tick their lines in their own PRs; M1 reviews the list before every release (D4-M1-02).

## Principles

1. **Hosted at the school only.** Data stays on infrastructure the school controls. Until the school provides a server, TimeLAB runs only on the lead's machine for staging and demos (no public address, no cloud host, no real data).
2. **Least privilege everywhere.** Database user, containers, GitHub tokens, roles in the app.
3. **Fail closed.** If a check cannot run, the answer is "no". A production server with unsafe settings refuses to start.
4. **Humans decide.** No automatic approval, no AI action without a person, nothing irreversible without a person.
5. **Every change of rights is audited**, and the audit log cannot be edited.
6. **No secret in the repo, the chat, an issue or a screenshot.** Ever.

## Threat model (short)

| What we protect                                     | From whom                                              | Main controls                                                                      |
| --------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Accounts and roles (who can approve and publish)    | Students trying to gain staff rights; stolen passwords | Approval by humans, 2FA for privileged roles, lockout, audit                       |
| Student personal data (CNE, absences, later grades) | Other students, outsiders                              | Scope checks on every query, no public pages, no data in logs                      |
| Published timetables                                | Tampering before or after approval                     | Change requests, server re-check, versions, audit                                  |
| The Direction account (D9)                          | Takeover, accidental change                            | Set once from config, changed only by an audited command on the server, DB trigger |
| The server and database                             | Internet attackers                                     | School network, closed ports, hardened containers, encrypted backups               |
| The code and its supply chain                       | Malicious dependency, leaked key                       | Lockfile, audits, pinned actions, scans on every PR, protected `main`              |

## Controls

Status: ✅ done · 🔨 in progress · ⬜ to do.

### Authentication (ASVS V2, level 3)

| Control                                                                                                                                                                                                                                                                                                                                                                                   | Owner  | Task                         | Status                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------------------------- | -------------------------------------- |
| Passwords hashed with **Argon2id** (19 MiB, t=2, p=1) through `@timelab/security`; no other hashing anywhere                                                                                                                                                                                                                                                                              | M1     | D0-M1-08                     | ✅                                     |
| Password length 12–128, any characters, no composition rules; refuse the 10 000 most common passwords and the user's own email or name (`checkPasswordPolicy`)                                                                                                                                                                                                                            | M2     | D1-M2-02                     | ✅                                     |
| Same answer for "unknown email", "wrong password" and "locked"; same timing (verify against a dummy hash)                                                                                                                                                                                                                                                                                 | M2     | D1-M2-01                     | ✅                                     |
| Lockout: 5 failed attempts → 15 min per account (counted before the check, so parallel guesses cannot pass); 30 failures per 15 min per IP (the school signs in from one NAT address); sign-up 5 per hour per IP and per email; counters in the database. Reset and resend limits come with D3-M2-01/02                                                                                   | M2     | D1-M2-01, D4-M2-02           | 🔨 sign-in and sign-up done            |
| **Two-factor sign-in (TOTP)** required for DIRECTION, ADMIN_ACTING, SCOLARITE and COORDINATOR (a setting may add roles, never remove these); secret AES-256-GCM-encrypted with `MFA_ENCRYPTION_KEY`; a code is accepted once (atomic `lastStep`), 5 wrong codes → 15 min lock plus a per-IP limit; 10 single-use recovery codes, hashed; lost phone: `pnpm direction reset-2fa` (audited) | M1     | D2-M1-01                     | ✅                                     |
| Sign-in calls `secondFactorStatus()` after the password. When a code is needed, the password opens only a single-use, 10-minute challenge (`/sign-in/two-factor`, at most 5 tries); the session opens after the code. Open privileged sessions were closed when this shipped                                                                                                              | M2     | D1-M2-01                     | ✅                                     |
| Email tokens (confirm, reset, invite): 256-bit random, stored as SHA-256, single use, short TTL (24 h / 1 h / 72 h)                                                                                                                                                                                                                                                                       | M1, M2 | D0-M1-08, D3-M2-01, D3-M2-02 | ✅                                     |
| Password reset closes every session; `/forgot-password` answers the same for any email and before any lookup; email change needs the password                                                                                                                                                                                                                                             | M2     | D3-M2-02                     | ✅ reset (email change: no screen yet) |
| Old hashes are upgraded on the next sign-in (`needsRehash`)                                                                                                                                                                                                                                                                                                                               | M2     | D1-M2-01                     | ✅                                     |
| Dev login: only when `ALLOW_DEV_LOGIN=true` **and** not production; production refuses to start otherwise. Even then it lists and accepts only `@demo.test` personas (page, action and session), never a real account                                                                                                                                                                     | M1     | D0-M1-08                     | ✅                                     |

**Sign-up and enumeration (D3-M2-01, closed):** sign-up answers "check your email" for a new address and for one that already has an account, with the same work on both paths (the password is hashed either way, the email is sent after the answer). Only the owner of the address learns which it was. The confirmation link is single use, valid 24 h, stored hashed; confirming needs a click (a mail scanner opening the link uses nothing) and does not sign in; a role can be asked for only from a confirmed address. Resending is limited to 3 per hour per account.

### Sessions (ASVS V3, level 3)

| Control                                                                                                                                    | Owner | Task     | Status                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ----- | -------- | ---------------------------------------------------- |
| Database sessions, stored as SHA-256 of the cookie; cookie `HttpOnly`, `Secure`, `SameSite=Lax`, host-only, `__Host-` prefix in production | M2    | D1-M2-01 | ✅                                                   |
| Idle timeout 30 min and absolute 8 h for privileged roles; 8 h idle / 7 days absolute for others                                           | M2    | D1-M2-01 | ✅                                                   |
| New session ID at sign-in and at any change of rights; sign-out deletes the session server-side                                            | M2    | D1-M2-01 | ✅                                                   |
| "Sign out everywhere" on the account page                                                                                                  | M2    | D3-M2-02 | ⬜                                                   |
| Revoking or changing a role ends that user's sessions                                                                                      | M2    | D1-M2-04 | 🔨 approve and reject do; revoke comes with D3-M2-03 |
| `AUTH_SECRET` ≥ 32 random bytes; production refuses a short or example value                                                               | M1    | D0-M1-08 | ✅                                                   |

### Access control (ASVS V4)

| Control                                                                                                                                                                                                            | Owner                            | Task                         | Status                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- | ---------------------------- | -------------------------------------------------- |
| Every server action and route calls `requireUser` / `requireRole(role, scope)`; deny by default                                                                                                                    | M2 (helpers), each owner (calls) | D1-M2-05                     | 🔨 helpers done; each owner adds the calls         |
| Scope check on **every** query that returns personal data (school ⊃ filière ⊃ year ⊃ class ⊃ group)                                                                                                                | each owner                       | all                          | ⬜                                                 |
| **DIRECTION can never be granted, revoked or narrowed from the app**; not offered in the role request (u10) and refused by the server; only `pnpm direction transfer` on the server (D9)                           | M2                               | D1-M2-03, D1-M2-04, D3-M2-03 | 🔨 request and approval done; revoke with D3-M2-03 |
| At most one active Direction account, enforced by a database trigger and a partial unique index (race-free)                                                                                                        | M1                               | D0-M1-09                     | ✅                                                 |
| Coordinator and administrator accounts need 2 approvers including Direction                                                                                                                                        | M2                               | D3-M2-03                     | ⬜                                                 |
| Approvers cannot approve their own request or their own change request; each approver decides only the roles policy allows (scolarité: students and professors; Direction: every staff role); decisions are atomic | M2, M4                           | D1-M2-04, D2-M4-04           | 🔨 accounts done; change requests with D2-M4-04    |
| IDs in URLs are random (cuid); never trust an ID without the scope check                                                                                                                                           | each owner                       | all                          | ⬜                                                 |
| A denied action returns 403 and is audited                                                                                                                                                                         | M2                               | D1-M2-05                     | ✅                                                 |

### Input, output and the browser (ASVS V5, V14)

| Control                                                                                                                                                                                                                 | Owner      | Task     | Status            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------- | ----------------- |
| Every input validated on the server with the contract Zod schemas                                                                                                                                                       | each owner | all      | 🔨                |
| No raw SQL with user input (Prisma only; `$queryRaw` only with tagged templates)                                                                                                                                        | each owner | all      | ✅ rule in review |
| CSV import: 2 MB and 5 000 rows, cells starting with `= + - @`, tab or CR refused (OWASP CSV injection); dry run first, then one transaction (all rows or none); scope checked per row; re-read on the server at commit | M2         | D2-M2-03 | ✅                |
| No `dangerouslySetInnerHTML`; React escaping only                                                                                                                                                                       | each owner | all      | ✅ Semgrep in CI  |
| **Content-Security-Policy with a per-request nonce**, `strict-dynamic`, no inline script, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`                                                              | M1         | D0-M1-08 | ✅                |
| Headers: HSTS, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, COOP/CORP same-origin, `Permissions-Policy`, no `X-Powered-By`                                                                       | M1         | D0-M1-08 | ✅                |
| Server actions only accept same-origin requests (Next default); no CORS                                                                                                                                                 | M1         | D0-M1-08 | ✅                |

### Data protection and privacy (ASVS V8, law 09-08)

| Control                                                                                          | Owner    | Task               | Status                 |
| ------------------------------------------------------------------------------------------------ | -------- | ------------------ | ---------------------- |
| Only the data the school's rules need; CNE shown only to scolarité and administration            | M2       | D1-M2-03, D2-M2-02 | ⬜                     |
| No personal data in logs, URLs or error messages                                                 | everyone | all                | 🔨 checked in review   |
| No third-party scripts, fonts or trackers                                                        | M1       | D0-M1-08           | ✅ the CSP blocks them |
| Rejected account requests deleted after 30 days                                                  | M2       | D3-M2-03           | ⬜                     |
| Backups encrypted with `age`; the private key is kept offline by M1 and one school contact       | M1       | D2-M1-03           | ⬜                     |
| Demo data never on a server that holds real data                                                 | M1       | D3-M1-02           | ⬜                     |
| AI features off by default; if enabled, only a provider the school approves (Q61), IDs not names | M1, M3   | v1.1               | ⬜                     |

### Audit and logging (ASVS V7)

| Control                                                                                                                           | Owner      | Task               | Status                                   |
| --------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------ | ---------------------------------------- |
| Every change of rights, structure, timetable and settings writes an audit entry                                                   | each owner | all                | 🔨                                       |
| The app's DB user cannot UPDATE or DELETE `AuditLog`                                                                              | M2         | D3-M2-04           | ✅ (`infra/db/grants.sql`, tested in CI) |
| Security events logged (sign-in success and failure, lockout, 2FA, reset, role change, denied action) without passwords or tokens | M2, M1     | D1-M2-01, D2-M1-01 | ⬜                                       |
| Direction invitations and transfers audited                                                                                       | M1         | D0-M1-09           | ✅                                       |

### Infrastructure (lead's staging machine now, school server later)

| Control                                                                                                                     | Owner | Task     | Status                                                       |
| --------------------------------------------------------------------------------------------------------------------------- | ----- | -------- | ------------------------------------------------------------ |
| Container runs as non-root, read-only filesystem, no new privileges, all capabilities dropped, base images pinned by digest | M1    | D1-M1-03 | ✅                                                           |
| Postgres and Mailpit never published on a host port in staging or production; app reachable only through Caddy              | M1    | D1-M1-03 | ✅                                                           |
| TLS everywhere (Caddy; internal CA on staging, the school's certificate in production)                                      | M1    | D1-M1-01 | ✅                                                           |
| App DB user is not the owner of the schema (separate migration user)                                                        | M1    | D1-M1-03 | ✅                                                           |
| Server hardening guide for the school's IT (`infra/SERVER.md`)                                                              | M1    | D1-M1-02 | ✅                                                           |
| Image scan (Trivy) before every release; SBOM attached to the release                                                       | M1    | D2-M1-02 | 🔨 CI scans the images on every PR; release workflow pending |
| OWASP ZAP baseline scan against staging, findings filed to owners                                                           | M1    | D3-M1-04 | ⬜                                                           |
| SMTP only over TLS 1.2+ with certificate checks (`smtpTransportOptions`)                                                    | M1    | D0-M1-08 | ✅                                                           |

### Code and supply chain

| Control                                                                                                            | Owner    | Task      | Status |
| ------------------------------------------------------------------------------------------------------------------ | -------- | --------- | ------ |
| `main` protected: PR, 1 approving review, CI green, no force push                                                  | M1       | D0-M1-07  | ✅     |
| CI `security` job on every PR: gitleaks (history), `pnpm audit` (high+), Semgrep, Trivy                            | M1       | D0-M1-08  | ✅     |
| GitHub Actions pinned to commit SHAs, scanner images pinned by digest, workflow token read-only                    | M1       | D0-M1-08  | ✅     |
| Dependabot weekly for npm, actions and Compose images                                                              | M1       | D0-M1-08  | ✅     |
| Lockfile committed; `pnpm install --frozen-lockfile` in CI                                                         | M1       | D0-M1-06  | ✅     |
| Every member: GitHub two-factor on, SSH or fine-grained token, no secrets in local shell history                   | everyone | D0-ALL-01 | ⬜     |
| Security regression tests: IDOR across scopes, role escalation, Direction immutability, CSP present, dev login off | M4       | D4-M4-03  | ⬜     |

## Secrets

| Secret                       | Where it lives                                                                                                                                                  | Who                                 |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `AUTH_SECRET`, `JOBS_SECRET` | the server's `.env` (`chmod 600`), generated with `openssl rand -base64 32`                                                                                     | M1                                  |
| `MFA_ENCRYPTION_KEY`         | the server's `.env` (`chmod 600`), `openssl rand -base64 32`; a copy kept offline, apart from the database backups (without it every staff member enrols again) | M1                                  |
| `DATABASE_URL` passwords     | the server's `.env`                                                                                                                                             | M1                                  |
| SMTP user and password       | the server's `.env`, the lead's local `.env`                                                                                                                    | M1 ([email guide](../ops/email.md)) |
| Backup private key (`age`)   | offline, M1 and one school contact                                                                                                                              | M1                                  |
| GitHub Actions secrets       | repository secrets, only what CI needs                                                                                                                          | M1                                  |

A secret that is ever pasted into chat, an issue, a commit or a screenshot is considered leaked: rotate it the same day.

## Reporting a problem

See [SECURITY.md](../../SECURITY.md).
