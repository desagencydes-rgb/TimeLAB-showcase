-- CreateTable
CREATE TABLE "SecondFactorChallenge" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "passedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SecondFactorChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SecondFactorChallenge_tokenHash_key" ON "SecondFactorChallenge"("tokenHash");

-- CreateIndex
CREATE INDEX "SecondFactorChallenge_userId_idx" ON "SecondFactorChallenge"("userId");

-- AddForeignKey
ALTER TABLE "SecondFactorChallenge" ADD CONSTRAINT "SecondFactorChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Two-factor sign-in starts now for the privileged roles: close their open sessions, so each of
-- them passes the new code step (or enrols) at the next sign-in.
DELETE FROM "Session" WHERE "userId" IN (
  SELECT "userId" FROM "RoleAssignment"
  WHERE "status" = 'GRANTED' AND "role" IN ('DIRECTION', 'ADMIN_ACTING', 'SCOLARITE', 'COORDINATOR')
);
