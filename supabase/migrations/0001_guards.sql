CREATE FUNCTION switchqr.reject_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Permanent record';
END;
$$;
CREATE TRIGGER permanent_code BEFORE DELETE ON switchqr.editable_codes
FOR EACH ROW EXECUTE FUNCTION switchqr.reject_change();
CREATE TRIGGER permanent_identity BEFORE UPDATE ON switchqr.editable_codes
FOR EACH ROW WHEN (
  (NEW.id, NEW.owner_id, NEW.slug, NEW.create_key, NEW.create_fingerprint, NEW.created_at)
  IS DISTINCT FROM
  (OLD.id, OLD.owner_id, OLD.slug, OLD.create_key, OLD.create_fingerprint, OLD.created_at)
) EXECUTE FUNCTION switchqr.reject_change();
CREATE TRIGGER permanent_destinations BEFORE UPDATE OR DELETE ON switchqr.destination_changes
FOR EACH ROW EXECUTE FUNCTION switchqr.reject_change();
CREATE TRIGGER permanent_access BEFORE UPDATE OR DELETE ON switchqr.access_changes
FOR EACH ROW EXECUTE FUNCTION switchqr.reject_change();

-- Grant this group to the server login separately. The migration owner retains DDL.
CREATE ROLE switchqr_runtime NOLOGIN;
REVOKE ALL ON SCHEMA switchqr FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA switchqr FROM PUBLIC;
GRANT USAGE ON SCHEMA switchqr TO switchqr_runtime;
GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA switchqr TO switchqr_runtime;
GRANT UPDATE ON switchqr.accounts, switchqr.subscriptions, switchqr.editable_codes,
  switchqr.daily_scans TO switchqr_runtime;
