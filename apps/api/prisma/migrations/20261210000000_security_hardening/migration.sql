-- Defense in depth for the Supabase public schema.
-- The inspected Supabase SQL connection runs as postgres (BYPASSRLS). Before
-- deployment, confirm Render's DATABASE_URL uses the same bypass-capable role;
-- otherwise Prisma requests would be subject to RLS and need table policies.
-- anon/authenticated currently have no direct table grants; do not grant them
-- access without first designing table-specific RLS policies.
-- The migration role is postgres. Supabase's separate supabase_admin role has
-- its own default ACLs and is not a member of supabase_admin; this migration
-- cannot alter that platform-managed role's defaults.
ALTER TABLE public.couriers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_verification_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.establishments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_payout_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_scanner_accesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_stand_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_stand_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_ticket_lot_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_ticket_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_ticket_scan_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_ticket_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saspay_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;

-- Prevent future objects created by the application's postgres migration role
-- from being exposed to browser-facing roles by default. service_role access is
-- retained for trusted server-side integrations.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;

-- Pin the search path for trigger functions. Their table/type references are
-- schema-qualified, so this does not change their intended behavior.
ALTER FUNCTION public.studify_notify_admin_new_order()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.studify_set_new_orders_pending()
  SET search_path = pg_catalog, public;
