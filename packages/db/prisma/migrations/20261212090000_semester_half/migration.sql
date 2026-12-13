-- A semester is a half of the academic year: autumn runs the odd module semesters, spring the
-- even ones. Existing semesters starting between February and July are spring ones.
CREATE TYPE "SemesterHalf" AS ENUM ('AUTUMN', 'SPRING');

ALTER TABLE "Semester" ADD COLUMN "half" "SemesterHalf" NOT NULL DEFAULT 'AUTUMN';

UPDATE "Semester" SET "half" = 'SPRING' WHERE EXTRACT(MONTH FROM "start") BETWEEN 2 AND 7;
