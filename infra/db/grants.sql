-- The app user's rights, applied after every migration (D1-M1-03, D3-M2-04).
-- Data rights only: no schema changes. The audit log is append-only for the app.
GRANT USAGE ON SCHEMA public TO timelab_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO timelab_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO timelab_app;
REVOKE UPDATE, DELETE, TRUNCATE ON "AuditLog" FROM timelab_app;
REVOKE ALL ON "_prisma_migrations" FROM timelab_app;
