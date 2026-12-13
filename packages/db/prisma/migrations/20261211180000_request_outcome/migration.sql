-- D3-M4-02: when a request was decided, and why an approved request could not be applied.
ALTER TABLE "ChangeRequest" ADD COLUMN "decidedAt" TIMESTAMP(3),
ADD COLUMN "outcome" JSONB;
