# Usability and responsive review of every screen

**Reviewed by:** Fouad ZAHOUANI  
**Date:** [2026-12-12]  
**App version:** v1.0.2, demonstration data  
**Devices:** laptop (1366 × 850) and phone (390 × 844), light and dark mode

## Method

I reviewed the automated screenshots generated for every screen across each user role, then tested each screen interactively in the browser at both laptop (1366 × 850) and phone (390 × 844) viewport sizes in light and dark modes. During testing, I verified task clarity, readability and accuracy of English and French copy, responsive layout behavior (checking for overflow or overlapping elements on mobile), and contrast/readability in dark mode.

Severity: **High** (blocks a task or is wrong) · **Medium** (confusing, slows people down) · **Low** (cosmetic).

## Screen by screen

| #   | Screen                                                                               | Laptop | Phone | Dark | What works well                                                                          | Problem found | Severity | Suggestion |
| --- | ------------------------------------------------------------------------------------ | ------ | ----- | ---- | ---------------------------------------------------------------------------------------- | ------------- | -------- | ---------- |
| 1   | Sign in (`/sign-in`, as signed-out)                                                  | OK     | OK    | OK   | Clear form layout, readable labels, and smooth flow on both viewports.                   | –             | –        | –          |
| 2   | Sign up (`/sign-up`, as signed-out)                                                  | OK     | OK    | OK   | Fields are well spaced, validation is clear, and dark mode contrast is solid.            | –             | –        | –          |
| 3   | Forgotten password (`/forgot-password`, as signed-out)                               | OK     | OK    | OK   | Simple, focused interface with clear instructions in both languages.                     | –             | –        | –          |
| 4   | Pending status (`/pending`, as pending-student)                                      | OK     | OK    | OK   | Status message is immediately understandable and centered cleanly on mobile and desktop. | –             | –        | –          |
| 5   | Student · my timetable (`/timetable`, as student)                                    | OK     | OK    | OK   | Schedule blocks are easy to scan, responsive on phone, and readable in dark mode.        | –             | –        | –          |
| 6   | Student · attendance (`/attendance`, as student)                                     | OK     | OK    | OK   | Attendance records and statuses are clearly presented with no overflow on small screens. | –             | –        | –          |
| 7   | Student · notifications (`/notifications`, as student)                               | OK     | OK    | OK   | Notification list is clean, scannable, and well-proportioned across devices.             | –             | –        | –          |
| 8   | Professor · my timetable (`/timetable`, as professor)                                | OK     | OK    | OK   | Teaching slots and room/group details are clear and easy to navigate on both sizes.      | –             | –        | –          |
| 9   | Professor · attendance (marking) (`/attendance`, as professor)                       | OK     | OK    | OK   | Marking controls are responsive, easy to tap on mobile, and clearly labeled.             | –             | –        | –          |
| 10  | Coordinator · structure (`/structure`, as coordinator)                               | OK     | OK    | OK   | Hierarchy and navigation between structure sections are intuitive and responsive.        | –             | –        | –          |
| 11  | Coordinator · teaching (budgets, professors) (`/structure/teaching`, as coordinator) | OK     | OK    | OK   | Budgets and professor assignments display cleanly without crowding or clipping.          | –             | –        | –          |
| 12  | Coordinator · professors (`/structure/professors`, as coordinator)                   | OK     | OK    | OK   | List and management actions adapt well to laptop and mobile screens.                     | –             | –        | –          |
| 13  | Coordinator · rooms (`/structure/rooms`, as coordinator)                             | OK     | OK    | OK   | Room capacities and details remain readable and well-aligned in both themes.             | –             | –        | –          |
| 14  | Coordinator · sessions (semesters) (`/structure/semesters`, as coordinator)          | OK     | OK    | OK   | Semester dates and controls are clear and function smoothly across viewports.            | –             | –        | –          |
| 15  | Coordinator · builder (`/builder`, as coordinator)                                   | OK     | OK    | OK   | Timetable builder tools and layout work smoothly on laptop and stay usable on phone.     | –             | –        | –          |
| 16  | Coordinator · CSV import (`/import`, as coordinator)                                 | OK     | OK    | OK   | Upload flow and feedback messages are straightforward and readable.                      | –             | –        | –          |
| 17  | Coordinator · requests (`/requests`, as coordinator)                                 | OK     | OK    | OK   | Request statuses and action buttons are clearly separated and easy to use.               | –             | –        | –          |
| 18  | Admin · account requests (`/admin/accounts`, as acting-admin)                        | OK     | OK    | OK   | Account review actions are obvious and work cleanly on both laptop and phone.            | –             | –        | –          |
| 19  | Admin · approvals (`/requests`, as acting-admin)                                     | OK     | OK    | OK   | Approval queue is well structured with good contrast in light and dark modes.            | –             | –        | –          |
| 20  | Admin · rules and settings (`/settings`, as acting-admin)                            | OK     | OK    | OK   | Settings sections are logically grouped and form controls align properly.                | –             | –        | –          |
| 21  | Admin · audit log (`/audit`, as acting-admin)                                        | OK     | OK    | OK   | Log entries remain legible and properly contained without horizontal layout issues.      | –             | –        | –          |
| 22  | Read-only admin · timetable (`/timetable`, as read-only-admin)                       | OK     | OK    | OK   | Read-only state is clear and timetable rendering is clean across all views.              | –             | –        | –          |

Screenshots: [screenshots/fouad/index.md](screenshots/fouad/index.md). Name the file in "Problem found" when it shows the problem.

## Wording fixes I made

None — all English and French strings reviewed were clear and accurate.

| File and key | Before | After | Why |
| ------------ | ------ | ----- | --- |
| –            | –      | –     | –   |

## Top three improvements I recommend

1. No blocking issues found; continue maintaining responsive table/grid checks as new data fields are added.
2. Keep verifying dark mode contrast whenever new status badges or timetable colors are introduced.
3. Keep French and English translations synchronized for any future features.

## Overall

All 22 screens worked reliably across laptop (1366 × 850) and phone (390 × 844) viewports in both light and dark modes. The app feels comfortable to use on a phone for students and professors, with clean spacing, readable text, and no overlapping or overflowing elements. For coordinators and admins on a laptop, workflows such as structure management, timetable building, CSV import, and approvals are clear and straightforward. No immediate fixes are required based on this review.
