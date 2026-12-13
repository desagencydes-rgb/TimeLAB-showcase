# TimeLAB

[![CI](https://github.com/desagencydes-rgb/TimeLAB-showcase/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/desagencydes-rgb/TimeLAB-showcase/actions/workflows/ci.yml)

Academic timetabling and scheduling workspace for **ENSIASD Taroudant** (Université Ibn Zohr).

Coordinators build each class's weekly timetable within the school's rules. Every change goes through human approval, and the result is published to professors and students. From v1.0 TimeLAB is open to the whole school: people sign up, the administration verifies who they are and grants their role, and coordinators create their own classes in the app or by CSV upload.

> **Status:** `v1.0.2` released on 12 December 2026, demonstrated on the lead's staging machine and ready to install on the school's server.
> **Hosting:** only on the school's own servers, for privacy. Until the school provides one, TimeLAB runs on staging with demo data only, so the school cannot sign up yet.

![Version roadmap](docs/design/diagrams/d10-version-roadmap.png)

## About this repository

This is the **showcase repository of TimeLAB v1.0.2**, the version we present for the course.

- **Why a new repository.** TimeLAB was developed in a private repository (41 pull requests by the team, each checked by CI, and three release tags). Its history holds test data taken from the school's real documents, so it cannot be opened. This repository starts from a clean snapshot of v1.0.2, pushed as one commit, with no history.
- **Mock data only.** Every person in this repository is fictional: the demo accounts, the professors of the ENSIASD demo timetable and their emails. The demo data still follows the school's real rules: its filières, modules, rooms, time slots and the rules H1–H8.
- **Our plans changed.** To meet the deadline we adapted the plan: the feature code was finished first, and the team's roles were then adjusted to acceptance testing, usability review, user guides and the test report. Those contributions arrive here as reviewed pull requests from each member ([#11 to #18](https://github.com/desagencydes-rgb/TimeLAB-showcase/pulls?q=is%3Apr+is%3Amerged)). The documents in `docs/design` and `docs/execution` show the original plan.
- **Project board.** Delivered work, open issues and the roadmap are on the [TimeLAB board](https://github.com/users/desagencydes-rgb/projects/2) (GitHub Projects).
- **What comes next.** We remain committed to the project after the course: install TimeLAB on the school's own server, open it to the school, and ship the later versions below.

## What v1.0 does

- **Sign-up and approval.** Users create an account, confirm their email and request a role (student, professor, coordinator, administration) with their student or staff number. An administrator checks it against the school's records and approves. Nothing is visible before approval.
- **Structure.** Coordinators create filières, classes, groups, modules with hour budgets, rooms and professors, in the app or from CSV templates.
- **Timetable builder.** A weekly grid with a live check of the hard rules H1–H8 (daily limit, overlaps, hour budgets, 30 % remote cap, availability, rooms, schedule mode).
- **Approval and publishing.** Change request → approval (ALL / MAJORITY / N acting admins) → publish as a new version → every role sees its week.
- **Attendance.** Professors mark present, absent or late per session from a phone, for 48 hours; each student sees their unjustified hours against the 8 / 10 / 14 / 16 / 20 h thresholds (règlement, art. 3), and the student and the scolarité are notified when one is reached.
- **Notifications and emails.** In-app bell, decision emails, password reset, CSV import of the structure.
- **Security:** two-factor sign-in for privileged roles, Argon2id passwords, strict Content-Security-Policy, audit log, encrypted backups, scans on every PR ([security baseline](docs/security/README.md)).
- **FR / EN, light / dark, phones, HTTPS.**

Later versions:
- **v1.1:** AI assistant (drafts only), Arabic, digests, absence justifications, rattrapage.
- **v1.2:** OR-Tools solver, realtime, grades.
- **v2.0:** clubs, chat, SSO.

See [the version roadmap](docs/design/diagrams/d10-version-roadmap.png).

### Known issues in v1.0.2

Found during acceptance testing on 13 December 2026 and open for the next release:

- [#8](https://github.com/desagencydes-rgb/TimeLAB-showcase/issues/8): a common password (`password1234`) is accepted at sign-up.
- [#9](https://github.com/desagencydes-rgb/TimeLAB-showcase/issues/9): placing a session without a room saves without asking for confirmation.
- [#10](https://github.com/desagencydes-rgb/TimeLAB-showcase/issues/10): the settings page is still a placeholder.
- [#15](https://github.com/desagencydes-rgb/TimeLAB-showcase/issues/15): 8 Vitest files fail to load on Windows (they pass in CI).

## Team

The table shows the original split of the work. How it changed is explained in [About this repository](#about-this-repository).

| Member | GitHub | Role | Owned in the original plan |
|---|---|---|---|
| Rayane EL HADI | desagencydes-rgb | **Project lead · tech lead** | Everything outside feature code: staging, the hardened deployment bundle and the school server guide, backups, email, GitHub, CI/CD, security scans, releases, hand-off to the school. Plus the shared foundation, `packages/security`, two-factor sign-in, reviews and merges |
| Ahmed EL HAMDAOUY | AHMED-itsme | Accounts, access & communication | Sign-up, confirmation, reset, role requests, account review, permissions, emails, CSV import, notifications, audit log, attendance |
| Fouad ZAHOUANI | FOUAD-0-2 | Structure, builder & UI | Design system in code, app shell, school structure, weekly builder, live check display, budgets panel, role timetable views, accessibility |
| Chadi BLAL | ChadiBlal | Rules, approvals & QA | Rules engine H1–H8, budgets, change requests, approvals, publish, versions, settings, approvals inbox, end-to-end tests |

In the plan, each member owned whole features end to end, so nobody waited on anybody: see [how nobody waits](docs/execution/README.md#how-nobody-waits-for-anybody). The day-by-day tasks are in the [v1.0 backlog](docs/execution/v1.0-mvp.md); it replaces the team split shown in the PDF documents and the 4-day plan diagram.

In this repository, each member's work is in their pull requests and documents:

| Member | Pull requests | Documents |
|---|---|---|
| Rayane EL HADI | reviews and merges | the snapshot of v1.0.2, [coordinator guide](docs/guides/coordinators.md) |
| Ahmed EL HAMDAOUY | [#11](https://github.com/desagencydes-rgb/TimeLAB-showcase/pull/11), [#12](https://github.com/desagencydes-rgb/TimeLAB-showcase/pull/12) | [requirements check](docs/acceptance/requirements-check.md), [user guide](docs/guides/students-and-professors.md), [lessons](docs/team/ahmed-lessons.md) |
| Fouad ZAHOUANI | [#17](https://github.com/desagencydes-rgb/TimeLAB-showcase/pull/17), [#18](https://github.com/desagencydes-rgb/TimeLAB-showcase/pull/18) | [usability review](docs/acceptance/usability-review.md), [lessons](docs/team/fouad-lessons.md) |
| Chadi BLAL | [#13](https://github.com/desagencydes-rgb/TimeLAB-showcase/pull/13), [#14](https://github.com/desagencydes-rgb/TimeLAB-showcase/pull/14), [#16](https://github.com/desagencydes-rgb/TimeLAB-showcase/pull/16) | [test report](docs/acceptance/test-report.md), [test runs](docs/acceptance/test-runs), [lessons](docs/team/chadi-lessons.md) |

## Architecture

![v1.0 architecture](docs/design/diagrams/d09-mvp-architecture.png)

| Concern | Choice |
|---|---|
| App | Next.js 15 (App Router), React, TypeScript strict, server actions |
| Data | PostgreSQL 16 + Prisma, Zod validation |
| Auth | Auth.js credentials (Argon2id), TOTP two-factor for privileged roles, email confirmation, role + scope on every action |
| Rules | `packages/rules`: H1–H8 as pure TypeScript, same code in the browser and on the server |
| UI | Tailwind + shadcn/ui themed with the “Calm” tokens, next-intl (FR/EN, AR in v1.1) |
| Email | Mailpit locally; the school's SMTP relay when installed; TLS always required ([guide](docs/ops/email.md)) |
| Tests | Vitest, Playwright |
| Runtime | Docker Compose (app, postgres, caddy) on the school's server, built there from a release tag by `infra/install.sh` ([guide](infra/SERVER.md)); CI builds and scans the same images on every PR; staging on the lead's machine |
| Security | OWASP ASVS L2 (L3 for sign-in and administration); CI scans: gitleaks, `pnpm audit`, Semgrep, Trivy; pnpm 7-day release age |

## Backlogs

Every task to ship each version, sprint by sprint, assigned to a role (M1–M4), is in [docs/execution](docs/execution/README.md). v1.0 is delivered; the windows of the later versions are planned dates.

| Backlog | Window |
|---|---|
| [v1.0 MVP](docs/execution/v1.0-mvp.md) | Tue 8 → Sat 12 Dec 2026 |
| [v1.1 Assist & communicate](docs/execution/v1.1.md) | Mon 14 → Sat 19 Dec 2026 |
| [v1.2 Automate](docs/execution/v1.2.md) | 4 → 15 Jan 2027 |
| [v2.0 Campus life](docs/execution/v2.0.md) | S2 2027 |

## Documentation

| Document | Contents |
|---|---|
| [01 · Project plan](docs/design/documents/01-project-plan.pdf) | Goal, team, roadmap, 4-day plan with daily gates, v1.0 backlog, working agreements, tests, risks |
| [02 · Requirements (SRS)](docs/design/documents/02-requirements-srs.pdf) | Actors, use cases, functional requirements with versions, business rules H1–H8, quality requirements |
| [03 · Architecture](docs/design/documents/03-architecture.pdf) | v1.0 and target architecture, rules engine, change requests, data model, security, operations, ADRs |
| [04 · Decisions and open questions](docs/design/documents/04-decisions-and-open-questions.pdf) | Decisions D1–D9, configurable settings with defaults, pending answers from the school |
| [Security baseline](docs/security/README.md) | The security checklist with an owner per control; how to report a problem in [SECURITY.md](SECURITY.md) |
| [Email guide](docs/ops/email.md) | Mailpit now, the school's relay later, an optional EU test account |
| [05 · Supervisor questions](docs/design/documents/05-supervisor-questions.pdf) | The 66 questions (Q1–Q66) referenced across the documents |
| [Test report](docs/acceptance/test-report.md) | Test cases T01–T24 run on v1.0.2, with actual results and defects |
| [Requirements check](docs/acceptance/requirements-check.md) | The 25 functional requirements of v1.0 checked in the running app |
| [Usability review](docs/acceptance/usability-review.md) | Every screen on laptop and phone, light and dark, with its findings |
| [User guides](docs/guides) | For [students and professors](docs/guides/students-and-professors.md) and for [coordinators](docs/guides/coordinators.md) |

**Diagrams** ([docs/design/diagrams](docs/design/diagrams)):
- d01–d02: target architecture and deployment
- d03: data model
- d04: approval workflow
- d05: AI proposal sequence
- d06: absence flow
- d07–d08: use cases
- d09: v1.0 architecture
- d10: roadmap
- d11: 4-day plan

**UI** ([docs/design/ui](docs/design/ui)):
- u00: the “Calm” design system (logo, colours light and dark, type, components)
- u01–u11: key screens, including dark versions of u01 and u06, and sign-up and account review (u10, u11)

**Design system files** ([docs/design/system](docs/design/system)): `tokens.css`, `tailwind.preset.js` and the three logo SVGs, used as-is by `packages/ui`.

## Working agreements

- **Branches:** `main` is protected and always deployable: a pull request needs one approving review and green `check` and `security` jobs. Work happens on short branches (`feat/D2-M3-04-builder-grid`, named after the task ID) merged the same day.
- **Commits:** conventional (`feat:`, `fix:`, `chore:`) with the task ID, e.g. `feat(builder): weekly grid [D2-M3-04]`.
- **Releases:** git tags `v1.0.0`, `v1.0.1`…; staging and the school server run tags only; rollback = previous tag.
- **Database:** changes only through Prisma migrations.
- **Daily rhythm:** stand-up 09:00 · merge windows 13:00 and 18:00 · demo on staging 19:00 · feature freeze Thursday 20:00.
- **Security:** GitHub two-factor on for every member; never paste a secret anywhere; see the [security rules](docs/execution/README.md#security-rules-everyone).

## Repository layout

```
apps/web/            Next.js 15 app: routes in src/app, one folder per module in src/modules
packages/contracts/  shared types, Zod schemas and cross-module function signatures
packages/rules/      rules engine H1–H8 (pure TypeScript)
packages/db/         Prisma schema, migrations, seed (with --demo data)
packages/ui/         design tokens, Tailwind preset, base components
packages/i18n/       FR/EN messages, one file per module
packages/security/   password hashing, tokens, SMTP TLS policy (use it; never write your own crypto)
e2e/                 Playwright tests
docs/execution/      task backlogs per version and sprint, assigned to roles M1–M4
docs/acceptance/     test report, requirements check, usability review, screenshots and test runs
docs/guides/         user guides for students, professors and coordinators
docs/team/           each member's challenges and lessons learned
docs/security/       security baseline and checklist
docs/ops/            operations guides (email)
infra/               local services (Postgres, Mailpit) and the server install: Dockerfile, Compose, Caddy, install, backup and restore
docs/design/         rendered design package (PDF documents, PNG diagrams, UI boards) and design system files
```

To run it locally, follow [CONTRIBUTING.md](CONTRIBUTING.md): install, seed the demo school, then open `/dev/login` to act as any role.

To install it on a server or a new computer (empty, as a school starting out): [infra/SERVER.md](infra/SERVER.md), in short `cd infra && ./install.sh`.
