# Rules test table (D0-M4-01)

Every row is a Vitest case of the same id in [`src/check.test.ts`](src/check.test.ts) (SEED rows: [`apps/web/src/modules/requests/snapshot.db.test.ts`](../../apps/web/src/modules/requests/snapshot.db.test.ts)). Change a rule here and in the test together.

**Base data** for the cases:

- **Grid:** the Normal grid, Monday to Saturday: 08:30–10:15, 10:30–12:15, 14:30–16:15, 16:30–18:15 (105 min each). The semester has 14 weeks.
- **Groups:** class CI1 (60) → TD1, TD2 (30) → TP1, TP2 under TD1, TP3 under TD2 (15). DEIS-CI1 (45) is another filière's class.
- **Rooms:** Amphi A (120), Salle 1 (40), Salle 9 (30), Labo info 1 (lab, 20).
- **Professors:** Pr. Amrani and Pr. Benali (240 min/day), M. El Fassi (vacataire, 120 min/day).
- **Budgets:** Analyse CM 24.5 h, TD 24.5 h. Algorithmique CM 24.5 h, TP 24.5 h.

"Other" means a published session of another class: the engine counts it but never reports a problem between two of them.

## Decisions

| Topic                     | Decision                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who is reported           | Only violations that involve at least one session of the class being edited.                                                                                                                                                                                                                                                                                                    |
| Time conflicts            | Compare slot start and end times. Touching slots (10:00 / 10:00) don't clash.                                                                                                                                                                                                                                                                                                   |
| One violation per problem | H1 per professor and day. H2, H3 and H7 clashes per cluster of overlapping sessions (3 sessions at once = 1 violation).                                                                                                                                                                                                                                                         |
| H3 groups                 | Two groups clash when one is the other or contains it (CI1 ⊃ TD1 ⊃ TP1). Sibling groups don't.                                                                                                                                                                                                                                                                                  |
| H4 budgets                | Per element and type, the hours **one student** receives: their TP, its TD and the whole class added up. TD1 and TD2 each get the full TD budget (the demo seed and the u01 mock-up read it this way); a whole-class TD plus a TD1 TD both count for TD1's students. Planned = weekly minutes × semester weeks. A session whose element has no budget for its type is an error. |
| H5 remote share           | Remote hours a student receives in a module (their TP, its TD, the whole class) ÷ the module's total budget (all elements and types). The worst student path is reported. Error above the cap; warning from cap − margin up to the cap, both ends included. Defaults: cap 30 %, margin 2 points.                                                                                |
| H6 availability           | Only a slot the professor marked **unavailable** is an error. Nothing declared = no limit.                                                                                                                                                                                                                                                                                      |
| H7 rooms                  | Rooms are optional: no room, or a remote session, means no room check. The only type rule is TP → lab. Capacity ≥ group size.                                                                                                                                                                                                                                                   |
| H8 days and slots         | The slot is in the active mode, on the session's day, and never Sunday. A session that fails H8 is skipped by the time-based rules (nothing to compare).                                                                                                                                                                                                                        |
| Bad data                  | Unknown professor, room, group or slot: the engine skips what it can't judge and never throws (it runs live in the browser).                                                                                                                                                                                                                                                    |
| Units                     | Whole minutes for H1, H4 and H5, so 240 min and 30.0 % are exact.                                                                                                                                                                                                                                                                                                               |
| Settings not yet read     | `rules.dailyLimit.countedTypes`, `rules.weeklyLoadCheck` and `rules.tpMayBeRemote` are not in `Snapshot.settings`: the engine applies their defaults (every type counts, no weekly check, TP may be remote). D3-M4-04 wires them in or keeps them off the settings screen.                                                                                                      |

## Cases

| Id       | Input                                                                              | Expected                                            |
| -------- | ---------------------------------------------------------------------------------- | --------------------------------------------------- |
| H1-01    | Pr. Amrani: CM, TD, TD on Tuesday (3 × 105 = 315 min)                              | H1 error, sessions a b c, 315 > 240                 |
| H1-02    | Two sessions (210 min), limit 210                                                  | none                                                |
| H1-03    | Same, limit 209                                                                    | H1 error                                            |
| H1-04    | Two 2 h slots that touch (exactly 4 h)                                             | no H1                                               |
| H1-05    | CM + remote TD + TD on one day                                                     | H1 error: remote counts                             |
| H1-06    | CM + TD + TP on one day                                                            | H1 error, 315 min: all types count                  |
| H1-07    | Two SDBDIA sessions + one DEIS session (other) on Friday                           | H1 error including the DEIS session (cross-filière) |
| H1-08    | Other class over the limit on Saturday; this class only on Monday                  | none                                                |
| H1-09    | Two sessions Monday, one Tuesday                                                   | no H1                                               |
| H1-10    | Vacataire (120 min) with two sessions                                              | H1 error, limit 120                                 |
| H2-01    | Same professor, TD1 and TD2, Monday 08:30                                          | H2 error, both sessions                             |
| H2-02    | Same professor, 08:00–10:00 then 10:00–12:00                                       | no H2                                               |
| H2-03    | Professor busy in DEIS (other) at the SDBDIA slot                                  | H2 error with the DEIS session (cross-filière)      |
| H2-04    | Three sessions of one professor at once (one in DEIS)                              | one H2 error with 3 sessions                        |
| H2-05    | Two professors at the same time                                                    | none                                                |
| H3-01    | TD1 twice at the same time                                                         | H3 error, groups "TD1"                              |
| H3-02    | Whole-class CM and a TD1 session at once                                           | H3 error, groups "CI1, TD1"                         |
| H3-03    | Whole-class CM and a TP1 session at once                                           | H3 error                                            |
| H3-04    | TD1 and TD2 at once                                                                | none                                                |
| H3-05    | TP1 (under TD1) and TP3 (under TD2) at once                                        | no H3                                               |
| H3-06    | TD1 and TP2 (part of TD1) at once                                                  | H3 error                                            |
| H3-07    | Group data with a loop (X → Y → X)                                                 | H3 error, no hang                                   |
| H3-08    | Whole-class CM, TD1 and TD2 at once                                                | one H3 error with 3 sessions                        |
| H4-01    | One weekly TD for TD1: 105 min × 14 = 24.5 h                                       | none                                                |
| H4-02    | Two weekly TD for TD1 (49 h)                                                       | H4 error, planned 49, budget 24.5                   |
| H4-03    | One weekly TD for TD1 and one for TD2                                              | none (budget per group)                             |
| H4-04    | A TP of Analyse, which has no TP budget                                            | H4 error "no budget"                                |
| H4-05    | 15-week semester, one weekly TD (26.25 h)                                          | H4 error                                            |
| H4-06    | Another class's TD sessions                                                        | never counted here                                  |
| H4-07    | A whole-class TD and a TD1 TD (49 h for TD1's students)                            | H4 error, both sessions, group TD1                  |
| H4-08    | A whole-class TD on its own                                                        | none                                                |
| H5-01    | 12 h remote over a 40 h module (exactly 30.0 %)                                    | H5 warning, no error                                |
| H5-02    | 12 h remote over 39 h (30.8 %)                                                     | H5 error                                            |
| H5-03    | 7 h remote over 25 h (exactly 28.0 %)                                              | H5 warning                                          |
| H5-04    | 12 h remote over 43 h (27.9 %)                                                     | none                                                |
| H5-05    | 12 h remote CM; budgets CM 25 h + TD 15 h                                          | warning at 30 %: the total is the whole module      |
| H5-06    | Remote whole-class CM + remote TD1 (24 h over 60 h)                                | H5 error at 40 %, both sessions                     |
| H5-07    | Remote TD for TD1 and for TD2 (12 h each over 60 h)                                | none: no student has both                           |
| H5-08    | Remote session in a module with no budget                                          | H4 "no budget" only                                 |
| H5-09    | Cap 50 %, margin 25 points, 30 % remote                                            | H5 warning with cap 50                              |
| H6-01    | Session on a slot the professor marked unavailable                                 | H6 error                                            |
| H6-02    | Slot marked preferred, then available                                              | none                                                |
| H6-03    | Professor who declared nothing, Saturday 16:30                                     | none                                                |
| H6-04    | Another professor is unavailable at that slot                                      | none                                                |
| H7-01    | Salle 1 booked twice by this class                                                 | H7 room clash                                       |
| H7-02    | Amphi A booked by DEIS (other) at the same time                                    | H7 room clash with the DEIS session (cross-filière) |
| H7-03    | TP in Salle 1 (classroom)                                                          | H7 "not a lab"                                      |
| H7-04    | TP in Labo info 1                                                                  | none                                                |
| H7-05    | Whole class (60) in Salle 1 (40)                                                   | H7 capacity                                         |
| H7-06    | TD1 (30) in Salle 9 (30)                                                           | none                                                |
| H7-07    | Two sessions at once with no room                                                  | no H7                                               |
| H7-08    | Remote session with a room, and an in-person session in that room at the same time | no H7                                               |
| H8-01    | Session on Sunday                                                                  | H8 "Sunday"                                         |
| H8-02    | Two sessions on a slot not in the active mode                                      | 2 × H8 "not in mode", no clash reported             |
| H8-03    | Session on Monday's slot but marked Tuesday                                        | H8 "not in mode"                                    |
| H8-04    | Saturday session                                                                   | none                                                |
| H8-05    | A mode that defines a Sunday slot                                                  | H8 "Sunday"                                         |
| GEN-01   | Empty snapshot                                                                     | none                                                |
| GEN-02   | Two other-class sessions clash with each other                                     | none                                                |
| GEN-03   | Same sessions in another order                                                     | same result, sorted by rule, message, sessions      |
| GEN-04   | Unknown professor, room and group                                                  | violations without names, no exception              |
| GEN-05   | Draft session with the same id as its published copy                               | no self-clash                                       |
| GEN-06   | 400 sessions (40 own, 360 other)                                                   | well under 150 ms (logged)                          |
| MSG-01   | FR and EN `rules.json`                                                             | a message for every key the engine emits, no extra  |
| MSG-02   | Placeholders in each message                                                       | all are that violation's params                     |
| MSG-03   | `sampleViolations` used by screens                                                 | real keys and params                                |
| SEED-01  | Demo seed, SDBDIA CI1, published and with its draft ops                            | none                                                |
| SEED-02  | Demo seed, DEIS CI1, published and with its pending ops                            | none                                                |
| JOINT-01 | Same professor, room and slot in two classes (a shared lecture)                    | no H2, H3 or H7                                     |
| JOINT-02 | Same professor, two different rooms at the same time                               | H2                                                  |
| JOINT-03 | Two professors in one room at the same time                                        | H7                                                  |
| JOINT-04 | A joint slot against the daily limit                                               | counted once                                        |
| JOINT-05 | One module: whole-class part and a sub-group part, one professor, two rooms        | no H2, H3                                           |
| JOINT-06 | Two unrelated groups, one professor, two rooms                                     | H2                                                  |
| JOINT-07 | Two professors co-teaching one module in one room                                  | no H3, H7 clash                                     |
| JOINT-08 | Two professors in one room, different modules                                      | H7                                                  |

Every case also checks that each violation's params match its message's placeholders.
