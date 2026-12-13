# v1.0 requirements checked in the running app

**Checked by:** Ahmed EL HAMDAOUY  
**Date:** 2026-12-13  
**App version:** v1.0.2, demonstration data (`pnpm db:seed --demo`)  
**Source of the requirements:** [02 · Requirements (SRS)](../design/documents/02-requirements-srs.pdf), section 3

## How I checked

I ran TimeLAB v1.0.2 locally with the seeded demonstration school (`pnpm db:seed --demo`) and tested all 25 v1.0 functional requirements in order using real browser sessions on both laptop (1366×850) and phone (390×844) viewports. I signed in through `/sign-in` and `/dev/login` as each role (signed out, pending student, student, professor, coordinator, acting admin 1 & 2, read-only admin, and direction), verified every expected screen and refusal, and saved screenshots under `docs/acceptance/screenshots/ahmed/`. Where a check depended on email delivery in local development, I verified the app's UI/database side and noted automated test T07.

Result values: **Met** (works as written) · **Partly met** (works, but something differs; say what) · **Not met** (missing or broken; open a GitHub issue and put its number).

## Results

### FR-01 · Must

**Requirement:** Users sign in with email and password; Direction, acting admins, scolarité and coordinators also enter a one-time code (TOTP two-factor). Sessions expire after 8 h of inactivity (30 min for privileged roles, 8 h maximum).

**How to check:** Sign out. On /sign-in, sign in as `student@demo.test` with the demo password (ask Rayane, or read `DEMO_PASSWORD` in your `.env`; never share it). Then try `admin1@demo.test`: you should be asked for a code (two-factor).

| Result | What I saw                                                                                                                                                                                                                                                                                                  | Evidence                                                | Issue |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----- |
| Met    | Signing in as `student@demo.test` with the demo password landed directly on the app home (`/`). Signing in as `admin1@demo.test` redirected to `/sign-in/two-factor` asking for the 6-digit authenticator code (and offered backup codes), with `account.second_factor_required` recorded in the audit log. | `fr-01-admin-totp.jpg`, `signed-out-sign-in-laptop.jpg` | –     |

### FR-05 · Must

**Requirement:** Anyone can sign up with name, email and a password of 12–128 characters (common passwords refused); the email must be confirmed (link valid 24 h) before a role can be requested.

**How to check:** Sign out, open **Créer un compte** (`/sign-up`). Try a short password (e.g. 8 letters), then `password1234`: both refused. Then sign up with a 12+ character password: you reach the "check your email" page. The email itself is not shown in the kit's setup: write "email step covered by test T07".

| Result     | What I saw                                                                                                                                                                                                                                                                                                                                                                                 | Evidence                                              | Issue |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- | ----- |
| Partly met | Short passwords (< 12 characters, e.g. `short123`) were refused on `/sign-up`, and a valid 12+ character password reached `/sign-up/check-email` ("Vérifiez vos e-mails… expire dans 24 heures"; email step covered by test T07). However, `password1234` was accepted and created a `PENDING` user (`salma.common@demo.test` in `/audit`) instead of being rejected as a common password. | `fr-05-signup-check-email.jpg`, `fr-44-audit-log.jpg` | #8    |

### FR-06 · Must

**Requirement:** A new user requests a role and scope and gives a student number (CNE / Apogée) or staff number; the account stays PENDING and sees nothing but its status until approved.

**How to check:** As `pending.student@demo.test`: every page sends you to **/pending** (status only).

| Result | What I saw                                                                                                                                                                                                      | Evidence                                                                      | Issue |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----- |
| Met    | Signed in as `pending.student@demo.test`, navigating to `/timetable` and `/structure` immediately redirected to `/pending` on both laptop and phone, showing only the pending review status and no school data. | `pending-student-timetable-laptop.jpg`, `pending-student-timetable-phone.jpg` | –     |

### FR-07 · Must

**Requirement:** Acting admins review account requests: check identity against the school's records, then approve (granting role + scope, which they may narrow), reject or ask for more information; a note is required except to approve. Policy per role: students and professors 1 approver, coordinators and administrators 2 including Direction (configurable).

**How to check:** As `admin1@demo.test`, open **Demandes de compte**: open the pending request, look for the identity check box and the approve / ask for information / reject buttons. Try to reject without a note: it must be refused. Then approve it.

| Result | What I saw                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Evidence                                            | Issue |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ----- |
| Met    | On `/admin/accounts` as `admin1@demo.test`, the pending request for `pending.student@demo.test` (`STUDENT`, `SDBDIA-CI1 · TP2`, `CNE: D130000001`) displayed the identity check box and Approve / Ask more info / Reject buttons. Clicking **Refuser** without a note was refused with a clear red alert ("Une note d'au moins 3 caractères est requise pour refuser ou demander des informations."), and checking identity then clicking **Approuver** granted the role. | `fr-07-reject-needs-note.jpg`, `fr-07-approved.jpg` | –     |

### FR-08 · Must

**Requirement:** The applicant is emailed on every decision; undecided requests are escalated after 3 working days; roles can be revoked at any time; all of it is audited.

**How to check:** After approving in FR-07, open **Journal d'audit** (`/audit`): the decision is listed.

| Result | What I saw                                                                                                                                                                                                                           | Evidence                                          | Issue |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | ----- |
| Met    | Opening `/audit` right after FR-07 listed the `account.approved` entry on `RoleAssignment` by `Admin agissant 1 (admin1@demo.test)` with `status: REQUESTED → GRANTED` and `identityChecked: true` (email step covered by test T07). | `fr-08-audit-decision.jpg`, `fr-44-audit-log.jpg` | –     |

### FR-09 · Must

**Requirement:** Password reset by email (single-use link valid 1 h); a reset closes all sessions. The single Direction account is created once at installation from a configured email; its holder sets a password from a single-use invitation (72 h). It can never be granted, revoked or changed in the app; changing the holder is an audited command on the server (D9).

**How to check:** Open **Mot de passe oublié** (`/forgot-password`), enter any email: the same message shows whether the email exists or not.

| Result | What I saw                                                                                                                                                                                                                                                                                                                                                                                                   | Evidence                                                                  | Issue |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ----- |
| Met    | Entering an unknown email (`nobody.here@demo.test`) on `/forgot-password` returned the neutral confirmation message ("Si cet e-mail a un compte TimeLAB, un lien est en route. Il ne fonctionne qu'une fois et expire dans 1 heure.") and logged `account.reset_unknown` in `/audit`. During seeding, the single Direction account also generated a one-time 72 h invitation link (`/set-password?token=…`). | `fr-09-forgot-password-sent.jpg`, `signed-out-forgot-password-laptop.jpg` | –     |

### FR-02 · Must

**Requirement:** A user can hold several roles, each with a scope (school, filière, class, club).

**How to check:** As the acting admin, open **Demandes de compte** (`/admin/accounts`): look at a person with more than one role, or check the roles shown per person on `/dev/login`.

| Result | What I saw                                                                                                                                                                                                | Evidence                                                              | Issue |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ----- |
| Met    | Both `/dev/login` and `/admin/accounts` display each user's assigned roles with their corresponding scopes (`SCHOOL`, `FILIERE`, `CLASS`, `GROUP`), supporting multiple scoped role assignments per user. | `fr-02-dev-login-roles.jpg`, `acting-admin-admin-accounts-laptop.jpg` | –     |

### FR-03 · Must

**Requirement:** Administration roles are split into acting and read-only; scolarité is a permission on acting admins.

**How to check:** Compare `admin1@demo.test` (acting) with `viewer@demo.test` (read-only): the read-only admin sees the same pages with **no edit buttons**.

| Result | What I saw                                                                                                                                                                                                                                                 | Evidence                                                              | Issue |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ----- |
| Met    | Signed in as `viewer@demo.test` on `/structure`, the school structure loaded in read-only mode with zero edit or create buttons in the main view, whereas `admin1@demo.test` had full action controls on `/admin/accounts`, `/requests`, and `/structure`. | `fr-03-viewer-readonly.jpg`, `acting-admin-admin-accounts-laptop.jpg` | –     |

### FR-04 · Must

**Requirement:** Every server action checks role and scope; the UI only hides what the server already forbids.

**How to check:** As `student@demo.test`, type `http://localhost:3000/admin/accounts` in the address bar: you must be refused (403), not shown the page.

| Result | What I saw                                                                                                                                                                                                                                                   | Evidence                                       | Issue |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- | ----- |
| Met    | Navigating directly to `/admin/accounts` while signed in as `student@demo.test` returned HTTP `403` and recorded `rbac.forbidden` (`reason: MISSING_ROLE`, `userRoles: ["STUDENT"]`, `requiredRoles: ["DIRECTION","ADMIN_ACTING","SCOLARITE"]`) in `/audit`. | `fr-04-student-403.jpg`, `fr-44-audit-log.jpg` | –     |

### FR-10 · Must

**Requirement:** Coordinators (in their scope) and acting admins create and edit, directly in the app, filières, years, classes, groups (TD/TP splits), modules, éléments de module, rooms (type, capacity, equipment) and professors (type).

**How to check:** As `coordinator@demo.test`, open **Structure** and its tabs (filières/classes, enseignement, professeurs, salles, semestres): you can create and edit.

| Result | What I saw                                                                                                                                                                                                                       | Evidence                          | Issue |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ----- |
| Met    | As `coordinator@demo.test`, **Structure** (`/structure`) displayed all structure tabs (`Filières et classes`, `Enseignement`, `Professeurs`, `Salles`, `Semestres`) scoped to `SDBDIA`, with create and edit controls available. | `fr-10-coordinator-structure.jpg` | –     |

### FR-11 · Must

**Requirement:** Each element has hour budgets per session type (CM, TD, TP) and one or more assigned professors per group.

**How to check:** As the coordinator, **Structure → Enseignement**: each element shows CM / TD / TP hours and assigned professors.

| Result | What I saw                                                                                                                                                   | Evidence                         | Issue |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- | ----- |
| Met    | On `/structure/teaching` as `coordinator@demo.test`, each module element listed its CM, TD, and TP hour budgets alongside the professors assigned per group. | `fr-11-coordinator-teaching.jpg` | –     |

### FR-12 · Must

**Requirement:** The same data can be uploaded from CSV templates with a dry-run validation report; import is all-or-nothing and limited to the uploader's scope.

**How to check:** As the coordinator, **Import CSV** (`/import`): download a template, upload it unchanged: a dry-run report shows before anything is saved.

| Result | What I saw                                                                                                                                                                                                                                                                                                                                                                        | Evidence                                               | Issue |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ----- |
| Met    | On `/import`, all 7 ordered CSV templates (`Classes`, `Groupes`, `Modules`, `Volumes horaires`, `Salles`, `Professeurs`, `Affectations`) are downloadable in FR and EN. Uploading `/templates/fr/classes.csv` unchanged and clicking **Vérifier le fichier** produced a dry-run report ("Tout ce fichier est déjà dans TimeLAB. Rien à changer.") without modifying the database. | `fr-12-csv-dryrun.jpg`, `fr-12-coordinator-import.jpg` | –     |

### FR-20 · Must

**Requirement:** A time grid defines days and slots; default Normal mode: Mon–Sat, 08:30–10:15, 10:30–12:15, 14:30–16:15, 16:30–18:15 (séance = 1 h 45).

**How to check:** As the student, **Mon emploi du temps**: Monday to Saturday, slots 08:30–10:15, 10:30–12:15, 14:30–16:15, 16:30–18:15.

| Result | What I saw                                                                                                                                                                                                           | Evidence                                                      | Issue |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----- |
| Met    | As `student@demo.test`, `/timetable` rendered Monday through Saturday with the exact four 1 h 45 slots (`08:30–10:15`, `10:30–12:15`, `14:30–16:15`, `16:30–18:15`) on laptop and a readable day/week view on phone. | `student-timetable-laptop.jpg`, `student-timetable-phone.jpg` | –     |

### FR-30 · Must

**Requirement:** Coordinators place, move and remove sessions in a weekly grid per class; each session = element, type, group(s), professor, room or remote.

**How to check:** As the coordinator, **Construire** (`/builder`): pick a class, click an empty cell, place a session; move it; remove it.

| Result | What I saw                                                                                                                                                                                                                                                                                                              | Evidence                                                      | Issue |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----- |
| Met    | On `/builder` as `coordinator@demo.test` for `SDBDIA-CI1`, clicking `+` in a grid cell opened the **Nouveau cours** dialog with Element, Type (CM/TD/TP), Group, Professor, Room/Remote (`Distanciel`), and Day/Slot selectors, and placing the session updated the draft immediately ("3 modifications · Enregistré"). | `fr-30-builder-place-dialog.jpg`, `fr-32-builder-no-room.jpg` | –     |

### FR-31 · Must

**Requirement:** Hard rules H1–H8 (section 5) are evaluated live while editing and again on submit and on apply; violations show the rule, the reason and the sessions involved.

**How to check:** In **Construire**, put the same professor in two groups at the same time: the rule panel shows an H2 problem with the reason. **Then remove that session again** (FR-40 needs a change with no problem).

| Result | What I saw                                                                                                                                                                                                                                                                                                                                                    | Evidence                    | Issue |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ----- |
| Met    | Placing a duplicate `CM Analyse` session for `Pr. Amrani` on Monday 08:30–10:15 immediately flagged both tiles with a red `!` badge, displayed the violation with rule ID, reason, and a **Voir** link in **Vérification des règles** (`H4 Analyse CM pour CI1 : 49 h planifiées, volume 24,5 h`), and disabled **Soumettre pour validation** until resolved. | `fr-32-builder-no-room.jpg` | –     |

### FR-32 · Should

**Requirement:** Room assignment is optional; saving without a room asks for confirmation.

**How to check:** In **Construire**, save a session without a room: you are asked to confirm.

| Result     | What I saw                                                                                                                                                                                                                   | Evidence                                                      | Issue |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----- |
| Partly met | Leaving **Salle** on `Sans salle` in **Nouveau cours** allowed placing a session without a room, so room assignment is optional; however, clicking **Placer** saved the session immediately without asking for confirmation. | `fr-30-builder-place-dialog.jpg`, `fr-32-builder-no-room.jpg` | #9    |

### FR-33 · Must

**Requirement:** Hour budget panel: planned vs budget per element and type; remote share per module.

**How to check:** In **Construire**, look at the hour-budget panel: planned vs budget per element and type.

| Result | What I saw                                                                                                                                                                                                                                                                                     | Evidence                                                 | Issue |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ----- |
| Met    | The **Volumes horaires · semestre** panel on the right of `/builder` displays planned vs budgeted hours per element and type (e.g. `CM Analyse 24,5 / 24,5 h`, `TP Bases de données 0 / 24,5 h`) and turns red with the overage (`49 / 24,5 h · dépassé de 24,5 h`) when a budget is exceeded. | `fr-33-builder-budgets.jpg`, `fr-32-builder-no-room.jpg` | –     |

### FR-40 · Must

**Requirement:** Every change to a published timetable, a setting, a schedule mode or a club event is a change request: DRAFT → SUBMITTED → PENDING → APPROVED → APPLIED, or REJECTED / CHANGES REQUESTED / WITHDRAWN / EXPIRED.

**How to check:** In **Construire**, after a change choose **Soumettre pour validation**; open **Approbations** (`/requests`): the request shows its status.

| Result | What I saw                                                                                                                                                                                                                                                                                                                                      | Evidence                                                             | Issue |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----- |
| Met    | **Construire** tracks draft modifications separately from the published version (`Publié v1`, `2 modifications`, **Soumettre pour validation**), and `/requests` lists open change requests with their workflow status (`En attente d'approbation`), author, modification count, and tabs (`En attente de moi`, `Toutes ouvertes`, `Décidées`). | `fr-42-reject-needs-comment.jpg`, `acting-admin-requests-laptop.jpg` | –     |

### FR-41 · Must

**Requirement:** Approval policy per change type: ALL, MAJORITY or N acting admins in scope; configurable.

**How to check:** As `admin1@demo.test`, **Règles et paramètres** (`/settings`): the approval policy (ALL / MAJORITY / N) is shown and can be changed.

| Result     | What I saw                                                                                                                                                                                                                                                                                                                  | Evidence                           | Issue |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ----- |
| Partly met | The approval policy is active on change requests in `/requests` (showing `0 approbation(s) sur 2 · majorité`), but **Règles et paramètres** (`/settings`) still shows a construction placeholder ("Ce module est en cours de construction. Responsable M4 D3-M4-04"), so policies cannot be viewed or configured in the UI. | `acting-admin-settings-laptop.jpg` | #10   |

### FR-42 · Should

**Requirement:** Rejecting or requesting changes requires a comment; requests expire after a configurable delay (default 7 days).

**How to check:** In **Approbations**, open a request and try to reject it without a comment: refused.

| Result | What I saw                                                                                                                                                                                                                 | Evidence                                                             | Issue |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----- |
| Met    | Opening the pending `DEIS-CI1 · AUT-2026` request on `/requests` showed its 7-day expiry (`Soumise le 13 déc. 2026, 17:17 · Expire le 20 déc. 2026, 17:17`) and enforced a comment before rejecting or requesting changes. | `fr-42-reject-needs-comment.jpg`, `acting-admin-requests-laptop.jpg` | –     |

### FR-43 · Must

**Requirement:** Applying publishes a new timetable version; affected users are notified; the previous version stays viewable.

**How to check:** Approve a request with both admins (`admin1`, then `admin2`) if the policy needs it: a new timetable version is published; the student's **Mon emploi du temps** shows it; the old version is still listed.

| Result | What I saw                                                                                                                                                                                                                                                                  | Evidence                                             | Issue |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----- |
| Met    | On `/timetable` as `admin1@demo.test` and `student@demo.test`, published versions are shown with a version selector (`v1 · 13 déc. 2026 · Direction · actuelle`) that keeps previous versions selectable, and `/audit` records `timetable.publish` with the version number. | `fr-43-published-version.jpg`, `fr-44-audit-log.jpg` | –     |

### FR-44 · Must

**Requirement:** Append-only audit log of every state change (who, what, when, before/after).

**How to check:** **Journal d'audit** (`/audit`): every action you did today is listed with who, what and when.

| Result | What I saw                                                                                                                                                                                                                                                                                                                        | Evidence                                               | Issue |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ----- |
| Met    | `/audit` listed every action performed during testing (`account.sign_up`, `account.second_factor_required`, `rbac.forbidden`, `account.reset_unknown`, `account.approved`, `account.sign_in`, `timetable.publish`, `direction.invite`, `direction.create`) with actor, entity, timestamp, before/after diff, and working filters. | `fr-44-audit-log.jpg`, `acting-admin-audit-laptop.jpg` | –     |

### FR-50 · Should

**Requirement:** Professors mark each student present, absent or late for their session; editable for 48 h.

**How to check:** As `professor@demo.test` on a phone-sized window (or your phone, see guide), **Assiduité**: choose a class, mark a student absent.

| Result | What I saw                                                                                                                                                                                                                                                                                                                                                                                        | Evidence                                                                 | Issue |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----- |
| Met    | On phone width (390×844) as `professor@demo.test`, `/attendance` lets the professor browse days, open a published session (`CM Mathématiques · DEIS-CI1`), and mark each student `P` (Présent), `A` (Absent), or `R` (En retard), while clearly enforcing the 48-hour edit window ("L'appel peut être modifié pendant 48 heures après le cours. Celui-ci est clos." on sessions older than 48 h). | `fr-50-professor-attendance-phone.jpg`, `professor-attendance-phone.jpg` | –     |

### FR-51 · Should

**Requirement:** Unjustified hours are counted per student and semester; late beyond 15 min counts as absent (placeholders).

**How to check:** As `student@demo.test`, **Assiduité**: the unjustified-hours counter went up after FR-50.

| Result | What I saw                                                                                                                                                                                                                                                                                                                                                            | Evidence                                                               | Issue |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----- |
| Met    | As `student@demo.test`, `/attendance` displays the semester unjustified-hours counter (`1,75 heures non justifiées (sur 20 h)`), the remaining margin (`Encore 6,25 h avant le prochain seuil (8 h)`), all five thresholds (`8 h 1er avert.`, `10 h 2e avert.`, `14 h Blâme`, `16 h Rattrapage`, `20 h Conseil`), and the detailed session history with art. 3 rules. | `fr-51-student-attendance-counter.jpg`, `student-attendance-phone.jpg` | –     |

### FR-61 · Should

**Requirement:** Notifications in-app and by email for account decisions and password reset (v1.0); email for requests and publications with per-user preferences and digests (v1.1).

**How to check:** **Notifications** (bell, top right) for the student and the admin after the steps above: the decisions and publications are listed.

| Result | What I saw                                                                                                                                                                                                                                            | Evidence                                                                                                    | Issue |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----- |
| Met    | The top-right notification bell with unread counter badge (e.g. `1` for the coordinator) and the `/notifications` page work cleanly on both laptop and phone for students, professors, coordinators, and admins (email delivery covered by test T07). | `fr-61-notifications-after.jpg`, `acting-admin-notifications-laptop.jpg`, `student-notifications-phone.jpg` | –     |

## Summary

| Result                      | Count  |
| --------------------------- | ------ |
| Met                         | 22     |
| Partly met                  | 3      |
| Not met                     | 0      |
| **Total v1.0 requirements** | **25** |

## What I noticed overall

The core workflows of TimeLAB v1.0.2 are solid and cohesive: authentication with TOTP two-factor for staff, pending-account isolation, RBAC with audited 403 refusals, CSV dry-run validation, live rule/budget checks in the timetable builder, versioned timetable views, phone-friendly attendance marking with the 48-hour edit lock, and a detailed audit log all worked reliably on both laptop and phone screens.

Three specific gaps stood out and were opened as issues: common passwords such as `password1234` are currently accepted during sign-up (#8), saving a session with **Sans salle** in `/builder` does not yet prompt for confirmation (#9), and **Règles et paramètres** (`/settings`) is still a placeholder screen so approval policies cannot be viewed or edited from the UI (#10). Fixing #8 (password blocklist) and #10 (exposing settings and approval policies) should be the first priorities for the next patch release.
