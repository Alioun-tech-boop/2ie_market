-- Defense in depth for the Supabase public schema.
-- The application accesses PostgreSQL through its trusted server-side Prisma
-- connection (the Supabase database role was verified to have BYPASSRLS).
-- anon/authenticated currently have no direct table grants; do not grant them
-- access without first designing table-specific RLS policies.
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

-- Pin the search path for trigger functions. Their table/type references are
-- schema-qualified, so this does not change their intended behavior.
ALTER FUNCTION public.studify_notify_admin_new_order()
  SET search_path = pg_catalog, public;
ALTER FUNCTION public.studify_set_new_orders_pending()
  SET search_path = pg_catalog, public;
