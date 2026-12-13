// The two-factor secret of every demo staff account (pnpm db:seed --demo, D2-M1-01). Public on
// purpose, like DEMO_PASSWORD's role: demo data only goes on a database with no real accounts
// (the seed refuses otherwise). The e2e tests compute codes from it. Never imported by the app.
export const DEMO_TOTP_SECRET = 'TIMELABDEMOSECRETFORDEMOONLYXXXX'; // gitleaks:allow (public demo value)
export const DEMO_TOTP_ROLES = ['ADMIN_ACTING', 'SCOLARITE', 'COORDINATOR'] as const;
