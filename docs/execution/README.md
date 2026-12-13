# Execution backlog: how to work from it

Every task needed to ship TimeLAB is listed here, version by version, sprint by sprint, each one assigned to one member. Open the current version's file, find your section (M1, M2, M3 or M4) in the current sprint, and work down your list. Open a PR per task and tick it when it is merged.

| File | Scope | Detail level |
|---|---|---|
| [v1.0-mvp.md](v1.0-mvp.md) | **v1.0 MVP**: Tue 8 → Sat 12 Dec 2026 | Task level, ready to execute |
| [v1.1.md](v1.1.md) | v1.1 Assist & communicate: ≈ Mon 14 → Sat 19 Dec | Task level; parts wait for school answers |
| [v1.2.md](v1.2.md) | v1.2 Automate: ≈ 4 Jan → mid-Jan 2027 | Task level; refined at the v1.2 kickoff |
| [v2.0.md](v2.0.md) | v2.0 Campus life: S2 2027 | Epic + task level; refined per sprint |

Background: [project plan](../design/documents/01-project-plan.pdf) · [requirements](../design/documents/02-requirements-srs.pdf) · [architecture](../design/documents/03-architecture.pdf) · [decisions](../design/documents/04-decisions-and-open-questions.pdf) · [UI boards](../design/ui) · [design system files](../design/system).

> The team split in these backlogs replaces the one in the PDF documents (project plan, architecture). Where they differ, this folder is right.

## Roles

| Code | Role | Owns |
|---|---|---|
| **M1** · lead | Project lead · tech lead | **Everything outside feature code:** the staging environment, the hardened deployment bundle and the server guide for the school's IT, database backups, email (Mailpit now, the school's relay later), GitHub (repo settings, branch protection, secrets, collaborators), Docker, CI/CD, security scans, releases, the hand-off to the school. Plus the foundation, `packages/security`, two-factor sign-in, reviews, merges and scope decisions. |
| **M2** · Ahmed | Accounts, access & communication | Sign-up, confirmation, reset, role requests, account review, permissions, emails, CSV import, notifications, audit log, attendance and absences |
| **M3** · Fouad | Structure, builder & UI | Design system in code, app shell, school structure, weekly builder, live check display, budget panel, role timetable views, accessibility and responsive quality |
| **M4** · Blal | Rules, approvals & QA | Rules engine H1–H8, budgets, snapshot loader, change requests, approvals, publish, versions, settings, approvals inbox, end-to-end tests, bug bash |

Each of M2, M3 and M4 owns **whole features**: database queries, server actions, pages, messages and tests. There is no backend-to-frontend hand-off between people.

## How nobody waits for anybody

1. **One shared prerequisite: the foundation (sprint 0, M1).** It contains:
   - the scaffold
   - the full Prisma schema
   - `packages/contracts` with every shared type and function signature
   - working stubs for every cross-module function
   - a dev login that lets you act as any seeded user
   - demo data that includes a published timetable and a pending request

   While it is being built, M2–M4 do their sprint 0 prep tasks, which need no repo.
2. **Build against contracts, stubs and demo data, never against someone's unfinished code.**
   - Need the rule check? `check()` exists from the start; it returns `[]` until M4's engine lands. Test your screen with a fixture snapshot that has violations.
   - Need emails? They land in Mailpit locally.
   - Need a signed-in user? Use the dev login.
3. **`Needs:` only points at sprint 0 or your own earlier tasks.** Another member's related work is listed as `Integrates with:`. That is for information; it never blocks you.
4. **Own your folders.** Work only inside your modules (see the table in each backlog). If you must touch someone else's file, keep it small and tag them in the PR.
5. **Shared files have rules so nobody collides:**
   - **Schema:** the whole v1.0 schema is in the foundation. A later change is a new Prisma migration by the module owner, in its own small PR.
   - **Messages:** one file per module and language, `packages/i18n/messages/{fr,en}/<module>.json`.
   - **Navigation:** each module registers its menu entries in its own `nav.ts`.
   - **Contracts:** additive changes (a new field, a new function) can be merged by **any member** after one review. Meanwhile, keep going with a local stub on your branch.
   - **`apps/web/src/middleware.ts`:** two marked sections. M1 owns SECURITY (CSP nonce and headers); M2 owns AUTH (redirects). Edit only your section.
   - **`packages/security`** is M1's. Use it for passwords, tokens and SMTP; never write your own crypto.
6. **Nobody waits for the server either.** Your "done when" checks run locally (`docker compose` + Mailpit). Showing the gates on staging is M1's job.
7. **Merge every day.** Unfinished screens stay off the menu (`nav.ts`) until they work; don't sit on a branch.

## Task format

```
- [ ] **D2-M3-02** Title · `branch-name`
  What to build, with the key details.
  Done when: the check that proves it works.
  Needs: tasks that must be merged first (sprint 0 or your own).
  Integrates with: related tasks of other members (information only).
```

- **IDs.** v1.0 uses `D<day>-M<member>-<nn>` (D0 is kickoff and foundation). Later versions use `V11-…`, `V12-…`, `V20-…`.
- **Story links.** `S-xx` are the v1.0 stories in the project plan. `FR-xx` are requirements in the SRS. `Qxx` are pending school questions.
- **Priority.** Untagged tasks are **Must**. A task tagged *(Should)* or *(Could)* is the first thing cut when a gate is at risk.

## Daily rhythm (v1.0)

| Time | What |
|---|---|
| 09:00 · 15 min | Stand-up: yesterday's gate, today's tasks, anything blocked. The lead re-cuts scope if a gate failed. |
| 13:00 and 18:00 | Merge windows: PRs reviewed by one other member, merged to `main`; M1 deploys to staging. |
| 19:00 · 20 min | M1 demos the day's gate on staging. Anything unfinished moves to the cut list. |
| Thu 20:00 | **Feature freeze.** Friday is bugs, security, docs, release. |

> **Day 1 is today, Tuesday 8 December, starting late.** Kickoff at 14:30. Merge windows at 17:00 and 20:00. Gate demo at 21:00. From Wednesday on, the normal rhythm applies.

## Git workflow

1. Update your copy of main: `git switch main && git pull`.
2. Branch from it with the task ID: `git switch -c feat/D2-M3-02-grid`, using `fix/…` for fixes and `chore/…` for setup work.
3. Keep PRs small (under ~400 lines) and merge them the same day.
4. Name the task in the PR title: `feat(builder): weekly grid [D2-M3-02]`.
5. CI must be green: `check` (lint, typecheck, tests, build, end-to-end) and `security` (secrets, dependencies, code patterns, Trivy).
6. Get one review. CODEOWNERS suggests the right reviewer.
7. Squash-merge to `main`. `main` is protected: a PR, one approval and green `check` and `security` are required; no direct or force pushes.
8. `lead-branch` is the lead's integration branch.
9. Releases are tags `v1.0.0`, `v1.0.1`…, made by M1. Staging and the school server run tags only.

## Definition of Done (every task)

- The "done when" check passes.
- Typed end to end. Inputs validated with Zod. Permission checked **on the server**.
- All UI text lives in your module's FR and EN message files. The page works at 375 px wide and in dark mode.
- Logic is unit-tested.
- Every state change of accounts, timetables, requests and settings calls `audit()`.
- Your lines of the [security checklist](../security/README.md) hold: scope checked on every query, no personal data in logs or URLs, no `dangerouslySetInnerHTML`.

## Security rules (everyone)

- **Two-factor authentication on your GitHub account.** GitHub cannot enforce it on a personal repository, so each of us turns it on.
- **Never paste a secret** (password, key, token, `.env` line) into chat, an issue, a PR, a commit or a screenshot. If it happens, tell the lead: it gets rotated the same day.
- **No real student data on a laptop.** Work with the demo seed only.
- **No new dependency without a reason in the PR.** pnpm refuses versions younger than 7 days and packages whose publishing trust got weaker; don't turn those settings off.
- Found a weakness? Tell the lead privately ([SECURITY.md](../../SECURITY.md)).

## Cut list (in this order if a gate is at risk)

1. Professor availability (D4-M3-04, *Could*).
2. Attendance and the unjustified-hours counter (D3-M2-06, *Should*).
3. Settings page (D3-M4-04, *Should*). Defaults stay in the database.
4. In-app notifications (D3-M2-05, *Should*). Emails stay.
5. Drag-and-drop in the builder. Click-to-place stays.
6. The signed-in part of the ZAP scan (D3-M1-03). The unauthenticated baseline stays.

**Never cut:**
- sign-up → approval
- structure creation and CSV import
- builder with rule check
- change request → approval → publish
- role views
- backups and the restore drill
- two-factor sign-in for privileged roles, and the security checklist

## Things only M1 can do before launch

None of these block coding: everyone develops locally. They block installing TimeLAB at the school.

- **Hosting (Q58):** ask the school for a server, a TLS certificate for its name, and a backup location (`infra/SERVER.md`, D1-M1-02).
- **Email (Q62):** ask the school for an SMTP relay account. Optional before that: an EU test account ([email guide](../ops/email.md)).
- **D9:** the Direction holder's email, entered once at installation (`SEED_DIRECTOR_EMAIL`).
- **GitHub:** Actions secrets only when a workflow needs one; none today.
