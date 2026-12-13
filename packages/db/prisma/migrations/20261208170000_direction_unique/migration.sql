-- D9: race-free guarantee of a single active Direction account.
-- The trigger from 20261208150000 gives a readable error, but cannot see rows that another
-- transaction has not committed yet. A partial unique index can.
CREATE UNIQUE INDEX "RoleAssignment_single_direction"
ON "RoleAssignment" ("role")
WHERE "role" = 'DIRECTION' AND "status" = 'GRANTED';
