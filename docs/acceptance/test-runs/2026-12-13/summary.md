# Automated test run, 2026-12-13

Run by: Chadi BLAL on Windows 10 with Google Chrome, from the TimeLAB-showcase `main` branch at commit `90e8083`.
Command: `node tools/run-tests.mjs` from the team kit, which runs the same steps as the project's CI.

| Step | Command | Result | Time |
|---|---|---|---|
| Code style and common mistakes (ESLint) | `pnpm lint` | ✅ Passed | 14 s |
| Type checking (TypeScript, strict) | `pnpm typecheck` | ✅ Passed | 17 s |
| Unit and database tests with rules-engine coverage (Vitest) | `pnpm test --coverage` | ❌ Failed | 13 s |
| Production build (Next.js) | `pnpm build` | ✅ Passed | 68 s |
| End-to-end browser tests (Playwright) | `pnpm e2e --reporter=list` | ✅ Passed | 54 s |

## Key numbers

- **Unit and database tests:** files 8 failed | 23 passed (31); tests 208 passed (208).
- **Rules engine coverage:** unavailable because eight Vitest test files failed to load.
- **Browser (end-to-end) tests:** 14 passed, 0 failed, 0 skipped.

## Browser test list

```
  ok  2 e2e\accounts.spec.ts:46:1 › an invitation link sets the password once, then the account signs in (7.3s)
  ok  1 e2e\attendance.spec.ts:109:1 › a professor marks a student absent on a phone and the student counter goes up (8.7s)
  ok  3 e2e\accounts.spec.ts:75:1 › a wrong password and an unknown email get the same answer (1.6s)
  ok  5 e2e\accounts.spec.ts:82:1 › a forgotten password: same answer for any email, the reset ends old sessions (3.3s)
  ok  4 e2e\import.spec.ts:17:1 › a coordinator checks a groups file, sees the bad row, then imports the fixed file (5.9s)
  ok  6 e2e\accounts.spec.ts:131:1 › a newcomer signs up, asks for a role, is approved and reaches the app (7.7s)
  ok  8 e2e\accounts.spec.ts:191:1 › a student is refused the review queue with a 403 (1.9s)
  ok  9 e2e\smoke.spec.ts:5:1 › health endpoint reports the database (66ms)
  ok 10 e2e\smoke.spec.ts:11:1 › signed-out visitors are sent to sign-in (715ms)
  ok 11 e2e\structure.spec.ts:49:1 › a coordinator builds a class with its groups, inside their filière only (6.4s)
  ok 12 e2e\structure.spec.ts:91:1 › a read-only admin sees every filière and no edit button (1.9s)
  ok 13 e2e\two-factor.spec.ts:43:1 › the password alone does not open the app; the right code does, once (6.8s)
  ok 14 e2e\two-factor.spec.ts:66:1 › a staff account without a second factor sets it up at its first sign-in (3.8s)
  ok  7 e2e\new-school.spec.ts:111:1 › a new filière goes from empty to a published timetable (29.6s)
```

## Full outputs

- [1-lint.txt](1-lint.txt)
- [2-typecheck.txt](2-typecheck.txt)
- [3-unit-and-db-tests.txt](3-unit-and-db-tests.txt)
- [4-build.txt](4-build.txt)
- [5-browser-tests.txt](5-browser-tests.txt)

## My notes

Lint, type checking, the production build and all 14 browser tests passed on TimeLAB-showcase. Vitest passed 208 tests in 23 files, but eight other files could not load because imports beginning with `@/` did not resolve. I cannot claim a complete unit test pass or a rules engine coverage percentage from this run. The earlier Windows symlink error did not recur after Developer Mode was enabled. The import failure needs investigation, while GitHub CI provides the team reference result.
