# Test report: TimeLAB v1.0.2

**Tested by:** Chadi BLAL (testing and quality lead)  
**Date:** 2026-12-13  
**Version:** TimeLAB-showcase `main` at `90e8083`, demonstration data  
**Environment:** Windows 10, Google Chrome; local pnpm 10.34.9 and Node 24.21.0

## 1. Test strategy

The test campaign combines unit and database tests, browser tests, and manual acceptance checks. Vitest checks individual rules and workflows, including accounts, requests, attendance, CSV import, and the timetable rules engine. Playwright exercises user stories in Chrome against the running app, covering sign-in, permissions, import, publication, and attendance. Manual checks are intended to inspect the same stories and their messages on desktop and phone, especially behavior that automated assertions do not describe well. GitHub CI reruns the automated checks on pull requests; the local Windows run is independent evidence and exposes portability problems. Results below distinguish passing assertions from test files that never loaded and from manual work that still needs observation.

## 2. Automated test run

I ran `node tools/run-tests.mjs` on TimeLAB-showcase. Full outputs and the completed summary are in [test-runs/2026-12-13](test-runs/2026-12-13/); the same run was reviewed in [PR #14](https://github.com/desagencydes-rgb/TimeLAB-showcase/pull/14). GitHub CI passed its three checks on that PR.

| Step | Result |
|---|---|
| Lint (ESLint) | Passed in 14 s |
| Type check (TypeScript strict) | Passed in 17 s |
| Unit and database tests (Vitest) | 208 tests passed in 23 files; 8 more files failed to load, so the command failed |
| Rules-engine coverage | Not reported because Vitest did not complete |
| Production build | Passed in 68 s after Windows Developer Mode was enabled |
| Browser tests (Playwright) | 14 of 14 passed in Chrome in 54 s |

The eight import failures are recorded in [issue #15](https://github.com/desagencydes-rgb/TimeLAB-showcase/issues/15). A passing test count does not cover assertions in those eight files.

## 3. Test cases

**Status key:** Pass (automated) means the named automated test passed in the local run. Pass (browser) means the end-to-end test passed. Partial means one cited test passed but another file failed to load. These statuses do not imply a separate manual check. The twelve manual checks listed below remain pending until observed in the running app.

| ID | Description | Expected result | Automated test | Manual check | Actual result | Status |
|---|---|---|---|---|---|---|
| T01 | Sign in with the right password | Session opens; failure counter reset | `auth.test.ts` | Pending | 15 auth tests passed; this case was not repeated manually. | Pass (automated) |
| T02 | Wrong password and unknown email | Same message for both | `auth.test.ts`, `e2e/accounts.spec.ts` | Pending | Auth tests and the matching browser story passed. | Pass (browser) |
| T03 | Five wrong passwords, then the right one | Locked 15 min; right password refused while locked | `auth.test.ts` | Pending | Auth suite passed; manual lockout was not performed. | Pass (automated) |
| T04 | Parallel password guesses | At most five checked | `auth.test.ts` | Automated only | Auth suite passed. | Pass (automated) |
| T05 | Weak, common, or name-based password | Validation error | `signup.test.ts`, `security.test.ts` | Pending | Five signup and twelve security tests passed, but Ahmed observed `password1234` accepted in the real sign-up UI (#8). | Partial; issue #8 |
| T06 | Sign up with email already taken | Same answer as new email; no leak | `signup.test.ts` | Pending | Signup tests passed; no independent manual comparison recorded. | Pass (automated) |
| T07 | Newcomer signs up, requests role, is approved | Reaches app after approval | `e2e/accounts.spec.ts` | Automated only | Browser story passed. | Pass (browser) |
| T08 | Student opens review queue | 403, audited | `e2e/accounts.spec.ts` | Pending | Browser story passed with a 403; no separate manual check recorded. | Pass (browser) |
| T09 | Coordinator writes in another filière | Refused and audited | `rbac.test.ts`, `structure.db.test.ts` | Automated only | RBAC tests passed; `structure.db.test.ts` did not load due to #15. | Partial; issue #15 |
| T10 | Admin approves own request | Refused | `workflow-core.test.ts` | Automated only | Ten workflow-core tests passed. | Pass (automated) |
| T11 | Password then one-time code | App opens only after correct one-use code | `e2e/two-factor.spec.ts` | Automated only | Both two-factor browser stories passed. | Pass (browser) |
| T12 | Three 1 h 45 sessions for professor in one day | H1 violation at 315 min | `check.test.ts` | Pending | Rules check suite passed 74 tests; no separate builder observation recorded. | Pass (automated) |
| T13 | Professor in two groups at same time | H2 violation | `check.test.ts` | Pending | Rules check suite passed; no separate builder observation recorded. | Pass (automated) |
| T14 | Back-to-back slots | No clash | `check.test.ts` | Pending | Rules check suite passed; no separate builder observation recorded. | Pass (automated) |
| T15 | Remote hours above 30% | H5 violation; warning from 28% | `check.test.ts`, `budget.test.ts` | Automated only | Rules check and budget suites passed (74 and 9 tests). | Pass (automated) |
| T16 | ALL, MAJORITY, N policies; odd/even voters | Correct outcome; author cannot vote | `workflow-core.test.ts` | Automated only | Workflow-core suite passed; configurable UI is separately reported by Ahmed in #10. | Pass (automated) |
| T17 | Illegal request state changes | Refused; terminal states reject changes | `workflow-core.test.ts` | Automated only | Workflow-core suite passed. | Pass (automated) |
| T18 | New filière through published timetable | New version published | `e2e/new-school.spec.ts` | Automated only | Browser story passed. | Pass (browser) |
| T19 | Formula, missing value, excessive CSV rows | Refused with row and column | `csv.test.ts` | Automated only | Four CSV tests passed. | Pass (automated) |
| T20 | Coordinator checks then fixes groups CSV | Bad row shown; fixed file imported | `e2e/import.spec.ts` | Automated only | Browser story passed. | Pass (browser) |
| T21 | Professor marks absence on phone | Student counter increases; thresholds shown | `e2e/attendance.spec.ts` | Pending | Phone browser story passed; no independent manual observation recorded. | Pass (browser) |
| T22 | Edit attendance outside allowed period | Refused | `core.test.ts` | Automated only | Four attendance-core tests passed; attendance DB test did not load (#15). | Partial; issue #15 |
| T23 | Read-only admin opens timetable | All filières visible; no edit button | `e2e/structure.spec.ts` | Pending | Browser story passed; no separate manual observation recorded. | Pass (browser) |
| T24 | Health endpoint and signed-out visitor | Database reported; redirect to sign-in | `e2e/smoke.spec.ts` | Pending | Both smoke browser stories passed; no separate manual observation recorded. | Pass (browser) |

### Manual checks: observation record

These are the twelve checks requested in the guide, in its prescribed order. **Pending** means no first-hand result or screenshot by Chadi is available; the automated results above and Ahmed's screenshots are separate evidence. Complete these in a running app before calling this manual campaign finished.

| Case | Manual action | What I saw |
|---|---|---|
| T01 | Sign out; sign in as the demo student with the correct password. | Pending independent observation. |
| T02 | Compare wrong password with unknown email at `/sign-in`. | Pending independent observation; Playwright story passed. |
| T05 | Try short, common, and name-based passwords at `/sign-up`. | Pending independent observation; Ahmed reported a common-password defect in #8. |
| T06 | Try an existing email and compare the response with a new one. | Pending independent observation. |
| T08 | As a student, visit `/admin/accounts`. | Pending independent observation; Playwright saw a 403. |
| T12 | As coordinator, place three 1 h 45 sessions for one professor on one day. | Pending independent observation; rules tests passed. |
| T13 | Place one professor in two groups at the same time. | Pending independent observation; rules tests passed. |
| T14 | Place the same professor in adjacent slots. | Pending independent observation; rules tests passed. |
| T21 | On phone viewport, mark an absence as professor and inspect student's counter. | Pending independent observation; Playwright story passed. |
| T23 | As read-only viewer, inspect timetable and Structure controls. | Pending independent observation; Playwright story passed. |
| T24 | Visit `/api/health`, sign out, and visit `/timetable`. | Pending independent observation; both Playwright stories passed. |
| T03 | Finally, try five wrong professor passwords and then the correct one. | Pending independent observation; this should be last because it locks the account. |

## 4. Defects found

| Issue | Found in | Description | Severity | Status |
|---|---|---|---|---|
| [#15](https://github.com/desagencydes-rgb/TimeLAB-showcase/issues/15) | Chadi's local `pnpm test --coverage` run | Eight Vitest files fail to load on Windows because `@/` imports are unresolved; coverage is unavailable. | Medium: local test portability and incomplete local verification | Open |
| [#8](https://github.com/desagencydes-rgb/TimeLAB-showcase/issues/8) | Ahmed's acceptance check | `password1234` accepted on sign-up despite the common-password requirement. Chadi has not independently reproduced it. | High: password policy | Open, reported by Ahmed |
| [#9](https://github.com/desagencydes-rgb/TimeLAB-showcase/issues/9) | Ahmed's acceptance check | Builder saves a session without a room without confirmation. Chadi has not independently reproduced it. | Low: missing confirmation | Open, reported by Ahmed |
| [#10](https://github.com/desagencydes-rgb/TimeLAB-showcase/issues/10) | Ahmed's acceptance check | Settings page is a placeholder, so approval policies cannot be configured in UI. Chadi has not independently reproduced it. | Medium: incomplete admin configuration | Open, reported by Ahmed |

## 5. Corrections

No fix for #8, #9, #10, or #15 was verified in this campaign. Windows Developer Mode resolved the earlier local build permission error, and the production build passed on the Showcase run; that environment change is not an application code fix. PR #14 records the local run and its limitations.

## 6. Conclusion

The Showcase build, lint, typecheck, and all fourteen browser stories passed, giving useful evidence for a controlled pilot. The local unit run is incomplete because eight files failed at import, even though 208 tests passed, so the rules-engine coverage number cannot be claimed from it. The twelve prescribed manual checks still need first-hand observations, and Ahmed's three reported issues need triage; I would not describe acceptance testing as complete yet. Before broader use at ENSIASD, fix the Windows test loading problem, verify password-policy behavior and configuration gaps, and run the manual checklist. I would next test concurrent use by about 150 users and retest the affected workflows after fixes.
