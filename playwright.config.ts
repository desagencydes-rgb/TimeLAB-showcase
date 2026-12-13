import { randomBytes } from 'node:crypto';
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  // CI installs Playwright's Chromium; locally E2E_CHANNEL=chrome uses the installed Chrome.
  use: { baseURL: `http://localhost:${PORT}`, channel: process.env.E2E_CHANNEL || undefined },
  webServer: {
    command: `pnpm --filter @timelab/web start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // A production build: the dev login is off and the startup checks apply.
    env: { ALLOW_DEV_LOGIN: 'false', AUTH_SECRET: randomBytes(32).toString('base64') },
  },
});
