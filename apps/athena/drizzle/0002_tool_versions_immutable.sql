-- Custom migration: Drizzle cannot express triggers (see docs/decisions/tool-creation.md).
-- A tool version is history. It can be inserted, never changed or removed directly.
-- Rows still disappear when their tool is hard-deleted (ON DELETE CASCADE), which runs
-- as a referential action and is allowed through by checking pg_trigger_depth().
CREATE OR REPLACE FUNCTION tool_versions_block_change() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'tool_versions rows are immutable';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER tool_versions_immutable
BEFORE UPDATE OR DELETE ON tool_versions
FOR EACH ROW EXECUTE FUNCTION tool_versions_block_change();
