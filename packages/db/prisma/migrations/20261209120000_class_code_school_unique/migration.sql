-- Class codes are unique across the whole school, ignoring case (D1-M3-03): CSV files and
-- other screens find a class by its code alone. The structure API checks first for a clear
-- message; this index closes the race between two writers.
CREATE UNIQUE INDEX "Class_code_school_unique" ON "Class" (lower("code"));
