-- Schedule initials for an employee (the red initials on the Master Schedule), so the Crew Board can show names.
-- APPLIED 2026-12-08 via Supabase MCP (the initials themselves were set in the same step, not in this file).
ALTER TABLE con_contacts ADD COLUMN IF NOT EXISTS initials text;
COMMENT ON COLUMN con_contacts.initials IS 'Schedule initials for an employee (the red initials on the Master Schedule), e.g. JBS. Used by the Crew Board to show names.';
