-- At most one open role request per user, so two parallel submits cannot create two.
CREATE UNIQUE INDEX "RoleAssignment_one_open_request"
ON "RoleAssignment" ("userId")
WHERE "status" = 'REQUESTED';
