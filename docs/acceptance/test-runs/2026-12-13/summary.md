# TimeLAB QA baseline — 2026-12-13

Chadi BLAL ran the team-kit suite on Windows using installed Google Chrome. The source was the original TimeLAB checkout at commit `166abcb` with the team-provided demo dataset and focused test updates applied locally. A direct Showcase run is pending.

| Check | Result | Time |
| --- | --- | ---: |
| ESLint | Passed | 11 s |
| TypeScript | Passed | 14 s |
| Vitest with coverage | 208 tests passed across 23 files. Eight files failed to load. | 14 s |
| Next.js production build | Failed during standalone packaging | 61 s |
| Playwright | 14 passed, 0 failed, 0 skipped | 52 s |

The focused demo test passed all three cases after the dataset update. Vitest reported unresolved `@/` imports in eight files, so this run did not produce a complete rules-engine coverage result. The production build reported Windows `EPERM` while creating symlinks. Playwright passed separately in Chrome.

## Logs

- [Lint](1-lint.txt)
- [Type check](2-typecheck.txt)
- [Unit and database tests](3-unit-and-db-tests.txt)
- [Production build](4-build.txt)
- [Browser tests](5-browser-tests.txt)
