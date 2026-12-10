-- Defense in depth for every table in the Supabase public schema.
-- Production was hardened with RLS on all 42 public tables. The Render
-- DATABASE_URL runtime role still needs independent confirmation that it
-- bypasses RLS; browser roles must not receive broad table grants or policies.
-- anon/authenticated currently have no direct table grants. Do not grant them
-- access without first designing table-specific RLS policies.
-- The migration role is postgres. Supabase's separate supabase_admin role has
-- its own platform-managed default ACLs, which this migration cannot alter.

ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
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
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merchant_subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refresh_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saspay_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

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
