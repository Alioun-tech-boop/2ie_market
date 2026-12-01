-- Keep new marketplace orders pending until the seller explicitly reacts.
CREATE OR REPLACE FUNCTION public.studify_set_new_orders_pending()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.status := 'PENDING';
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS studify_order_group_pending ON public.order_groups;
CREATE TRIGGER studify_order_group_pending
BEFORE INSERT ON public.order_groups
FOR EACH ROW EXECUTE FUNCTION public.studify_set_new_orders_pending();

DROP TRIGGER IF EXISTS studify_order_pending ON public.orders;
CREATE TRIGGER studify_order_pending
BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.studify_set_new_orders_pending();

-- Admins receive an in-app alert for each incoming seller order.
CREATE OR REPLACE FUNCTION public.studify_notify_admin_new_order()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  store_name text;
  client_name text;
  group_reference text;
BEGIN
  SELECT s.name, concat_ws(' ', u.first_name, u.last_name), og.reference
    INTO store_name, client_name, group_reference
  FROM public.stores s
  JOIN public.users u ON u.id = NEW.client_id
  LEFT JOIN public.order_groups og ON og.id = NEW.order_group_id
  WHERE s.id = NEW.store_id;

  INSERT INTO public.notifications (id, user_id, type, payload, created_at)
  SELECT gen_random_uuid(), u.id, 'NEW_ORDER'::public."NotificationType",
    jsonb_build_object(
      'orderId', NEW.id,
      'orderNumber', NEW.order_number,
      'groupReference', coalesce(group_reference, ''),
      'totalCents', NEW.total_cents,
      'storeName', coalesce(store_name, 'Boutique'),
      'clientName', coalesce(client_name, 'Client'),
      'adminAlert', true
    ),
    now()
  FROM public.users u
  WHERE u.role = 'ADMIN' AND u.status = 'ACTIVE';

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS studify_admin_new_order_notification ON public.orders;
CREATE TRIGGER studify_admin_new_order_notification
AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.studify_notify_admin_new_order();

CREATE INDEX IF NOT EXISTS orders_pending_created_at_idx
ON public.orders (status, created_at);
