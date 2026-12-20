-- Account creation may use only the Free defaults. Paid writes require a separate principal.
REVOKE INSERT, UPDATE ON switchqr.subscriptions FROM switchqr_runtime;
GRANT INSERT (account_id) ON switchqr.subscriptions TO switchqr_runtime;

-- The caller commits expiry, selection and history in one account transaction.
CREATE FUNCTION switchqr.expire_subscription(owner_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM 1 FROM switchqr.accounts WHERE id = owner_id FOR UPDATE;
  UPDATE switchqr.subscriptions
     SET status = 'expired', cancel_at_end = false, version = version + 1
   WHERE account_id = owner_id AND plan = 'pro' AND status = 'active'
     AND paid_through <= clock_timestamp();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription is not due for expiry';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION switchqr.expire_subscription(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION switchqr.expire_subscription(uuid) TO switchqr_runtime;
