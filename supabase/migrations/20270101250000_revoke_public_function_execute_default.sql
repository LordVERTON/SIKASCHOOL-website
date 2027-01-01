-- TECH-015: PostgreSQL grants EXECUTE on new functions to PUBLIC by default.
-- The schema-scoped default revoke in 20270101240000 does not remove that
-- built-in grant, so new functions created by postgres in public would remain
-- executable by anon (which keeps USAGE on public for explicit RLS reads).
-- Revoke the global PUBLIC default while keeping service_role explicit.
BEGIN;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO service_role;

COMMIT;
