import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/web/src/**/*.test.ts'],
    environment: 'node',
    // `pnpm test --coverage` (CI): the rules engine must stay ≥ 90 % covered (D1-M4-01).
    coverage: {
      provider: 'v8',
      include: ['packages/rules/src/**/*.ts'],
      exclude: ['**/*.test.ts', 'packages/rules/src/fixtures.ts', 'packages/rules/src/index.ts'],
      reporter: ['text-summary', 'text'],
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 90 },
    },
  },
  resolve: {
    alias: {
      '@/': here('./apps/web/src/'),
      // Server modules import 'server-only' to stay out of client bundles; tests are server code.
      'server-only': here('./apps/web/node_modules/server-only/empty.js'),
    },
  },
});
