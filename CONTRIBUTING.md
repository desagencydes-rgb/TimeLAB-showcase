# Contributing to TimeLAB

Read [docs/execution/README.md](docs/execution/README.md) first: your tasks, the ownership rules and the Definition of Done are there.

## First run

```bash
corepack enable                 # pnpm 10 (the exact version is pinned in package.json)
pnpm install
cp .env.example .env
pnpm services:up                # Postgres 16 + Mailpit (needs Docker Desktop)
pnpm db:migrate                 # create the schema
pnpm db:seed --demo             # settings, time grid, Direction account (prints its invitation link), demo school
pnpm dev                        # http://localhost:3000 → /dev/login to act as any demo user
```

Emails sent locally appear in Mailpit at http://localhost:8025. Demo users sign in with `DEMO_PASSWORD` from `.env`.

**Switching from pnpm 9:** if `pnpm -v` still shows 9, run `corepack enable` again, then `pnpm install`. pnpm 10 refuses package versions younger than 7 days and packages whose publishing trust got weaker: if `pnpm add` fails because of that, wait or ask the lead. Never relax those settings in `pnpm-workspace.yaml`.

**No Docker?** Prisma can run a local Postgres for you:

```bash
pnpm --filter @timelab/db exec prisma dev -n timelab -d
```

Put the `postgres://…` URL it prints in `.env` as `DATABASE_URL`, adding `&pgbouncer=true&connection_limit=1` at the end. Without Mailpit, emails fail to send locally; everything else works.

## Every task

1. `git switch main && git pull`
2. `git switch -c feat/<TASK-ID>-<short-name>` (`fix/…`, `chore/…` for other work)
3. Work only in your modules (see "Who owns what" in the backlog). Build against `packages/contracts`, the stubs and the demo data.
4. `pnpm lint && pnpm typecheck && pnpm test` before pushing. CI also runs `security` (gitleaks, `pnpm audit`, Semgrep, Trivy); both checks must be green to merge.
5. Open a PR titled `feat(<module>): <what> [<TASK-ID>]`, fill in the template, get one review, squash-merge.

## Shared files

- **Schema:** `pnpm --filter @timelab/db exec prisma migrate dev --name <change>` in a small PR of its own.
  - Where `migrate dev` cannot make its shadow database (e.g. `prisma dev`, the local PGlite server), write the SQL from the difference instead, then apply it:
    `pnpm --filter @timelab/db exec prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script` into `prisma/migrations/<timestamp>_<change>/migration.sql`, then `pnpm db:deploy && pnpm db:generate`. Check with `--exit-code` that no difference is left.
  - **Never pass your `DATABASE_URL` as `--shadow-database-url`**: Prisma resets the shadow database, so it would wipe yours.
  - Never edit a migration that was merged; add a new one.
- **Contracts:** additive changes only (new field or function); any member may merge after one review.
- **Messages:** `packages/i18n/messages/{fr,en}/<module>.json`, your module's files only.
- **Menu:** your module's `nav.ts` only. Keep `enabled: false` until the screen works.
- **`middleware.ts`:** M1 owns the SECURITY section, M2 the AUTH section.
- **Passwords, tokens, email transport:** always through `@timelab/security`.

## Security

- Turn on two-factor authentication on your GitHub account.
- Never put a secret in a commit, issue, PR, chat or screenshot. `.env` stays on your machine.
- Demo data only on laptops. Report weaknesses privately: [SECURITY.md](SECURITY.md).
- The checklist and who owns each control: [docs/security](docs/security/README.md).

## The Direction account (D9)

It is set once from `SEED_DIRECTOR_EMAIL`. On the first seed the holder gets a single-use invitation link (emailed, or printed once). It never changes by re-seeding. To check or change it on a server:

```bash
pnpm direction status
pnpm direction invite                              # new link if the old one expired
pnpm direction transfer --to new@address           # dry run: shows what would happen
pnpm direction transfer --to new@address --confirm # audited; the old holder loses access
```
