-- D9: Direction invitation tokens
ALTER TYPE "TokenPurpose" ADD VALUE 'INVITE';

-- D9: at most one active Direction account, enforced by the database itself.
-- The role changes hands only through `pnpm direction transfer` (revoke, then grant, in one transaction).
CREATE FUNCTION timelab_single_direction() RETURNS trigger AS $$
BEGIN
  IF NEW."role" = 'DIRECTION' AND NEW."status" = 'GRANTED' AND EXISTS (
    SELECT 1 FROM "RoleAssignment"
    WHERE "role" = 'DIRECTION' AND "status" = 'GRANTED' AND "id" <> NEW."id"
  ) THEN
    RAISE EXCEPTION 'Only one Direction account may be active (decision D9)';
  END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER timelab_single_direction
BEFORE INSERT OR UPDATE ON "RoleAssignment"
FOR EACH ROW EXECUTE FUNCTION timelab_single_direction();
