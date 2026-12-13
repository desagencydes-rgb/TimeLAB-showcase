// Rate limits backed by the RateLimit table (fixed windows), so they hold across restarts and
// parallel requests. Keys never contain an email or IP in clear: they are hashed first.
// Owner: M2.
import 'server-only';
import { prisma } from '@timelab/db';
import { hashToken } from '@timelab/security';

export type RateLimitStore = {
  /** Counts one event and returns the count in the current window (atomic). */
  hit: (key: string, windowMs: number, now: Date) => Promise<number>;
  /** Returns the count in the current window without counting. */
  peek: (key: string, now: Date) => Promise<number>;
};

export const rateKey = (scope: string, value: string) => `${scope}:${hashToken(value)}`;

export const dbRateLimit: RateLimitStore = {
  async hit(key, windowMs, now) {
    const resetAt = new Date(now.getTime() + windowMs);
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${key}, 1, ${resetAt})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
        "resetAt" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN ${resetAt} ELSE "RateLimit"."resetAt" END
      RETURNING "count"`;
    return Number(rows[0]?.count ?? 1);
  },
  async peek(key, now) {
    const row = await prisma.rateLimit.findUnique({ where: { key } });
    return row && row.resetAt > now ? row.count : 0;
  },
};
