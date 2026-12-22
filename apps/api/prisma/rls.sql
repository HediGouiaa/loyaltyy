-- Database-level integrity constraints
ALTER TABLE memberships
  DROP CONSTRAINT IF EXISTS memberships_points_balance_non_negative,
  ADD CONSTRAINT memberships_points_balance_non_negative CHECK (points_balance >= 0);

ALTER TABLE points_ledger
  DROP CONSTRAINT IF EXISTS points_ledger_balance_after_non_negative,
  ADD CONSTRAINT points_ledger_balance_after_non_negative CHECK (balance_after >= 0);

-- Grant table privileges to unprivileged runtime role
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;

-- Enable and FORCE Row-Level Security on all shop-owned tables
DO $$
DECLARE
  tbl TEXT;
  shop_tables TEXT[] := ARRAY[
    'shop_staff',
    'staff_invitations',
    'memberships',
    'points_ledger',
    'qr_tokens',
    'rewards',
    'products',
    'promotions',
    'news',
    'events',
    'event_registrations',
    'notifications',
    'audit_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY shop_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I
       USING (
         current_setting(''app.bypass_rls'', true) = ''on''
         OR shop_id = NULLIF(current_setting(''app.current_shop_id'', true), '''')::uuid
       )
       WITH CHECK (
         current_setting(''app.bypass_rls'', true) = ''on''
         OR shop_id = NULLIF(current_setting(''app.current_shop_id'', true), '''')::uuid
       )',
      tbl
    );
  END LOOP;
END
$$;
