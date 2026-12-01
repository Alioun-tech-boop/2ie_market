import { prisma } from './prisma'
import { publishNotification, toNotificationDto } from './notifications'

/**
 * Called by Supabase Cron every ten minutes. The SQL insert is idempotent per
 * order/window and only selects orders that are still awaiting the seller.
 */
export async function runPendingOrderReminders(): Promise<void> {
  const notifications = await prisma.$queryRaw<Array<{
    id: string
    user_id: string
    type: 'NEW_ORDER'
    payload: unknown
    read_at: Date | null
    created_at: Date
  }>>`
    WITH candidates AS (
      SELECT o.id, o.order_number, o.order_group_id, o.total_cents,
             o.client_id, s.owner_id, s.name AS store_name,
             concat_ws(' ', u.first_name, u.last_name) AS client_name,
             og.reference AS group_reference
      FROM public.orders o
      JOIN public.stores s ON s.id = o.store_id
      JOIN public.users u ON u.id = o.client_id
      LEFT JOIN public.order_groups og ON og.id = o.order_group_id
      WHERE o.status = 'PENDING'
        AND o.created_at <= now() - interval '10 minutes'
        AND NOT EXISTS (
          SELECT 1 FROM public.notifications n
          WHERE n.user_id = s.owner_id
            AND n.type = 'NEW_ORDER'
            AND n.payload->>'orderId' = o.id::text
            AND n.payload->>'reminder' = 'true'
            AND n.created_at > now() - interval '10 minutes'
        )
      ORDER BY o.created_at ASC
      LIMIT 500
    )
    INSERT INTO public.notifications (id, user_id, type, payload, created_at)
    SELECT gen_random_uuid(), c.owner_id, 'NEW_ORDER',
      jsonb_build_object(
        'orderId', c.id,
        'orderNumber', c.order_number,
        'groupReference', coalesce(c.group_reference, ''),
        'totalCents', c.total_cents,
        'storeName', c.store_name,
        'clientName', c.client_name,
        'reminder', true
      ),
      now()
    FROM candidates c
    RETURNING id, user_id, type, payload, read_at, created_at
  `

  for (const notification of notifications) {
    publishNotification(notification.user_id, toNotificationDto({
      id: notification.id,
      userId: notification.user_id,
      type: notification.type,
      payload: notification.payload as never,
      readAt: notification.read_at,
      createdAt: notification.created_at,
    }))
  }

  // SQL triggers create durable admin alerts in the same transaction as the
  // order. Claim them once here, then fan them out through Web Push and SSE.
  const adminAlerts = await prisma.$queryRaw<Array<{
    id: string
    user_id: string
    type: 'NEW_ORDER'
    payload: unknown
    read_at: Date | null
    created_at: Date
  }>>`
    UPDATE public.notifications
    SET payload = payload || '{"pushDispatched": true}'::jsonb
    WHERE type = 'NEW_ORDER'
      AND payload->>'adminAlert' = 'true'
      AND coalesce(payload->>'pushDispatched', 'false') <> 'true'
      AND created_at > now() - interval '1 day'
    RETURNING id, user_id, type, payload, read_at, created_at
  `

  for (const notification of adminAlerts) {
    publishNotification(notification.user_id, toNotificationDto({
      id: notification.id,
      userId: notification.user_id,
      type: notification.type,
      payload: notification.payload as never,
      readAt: notification.read_at,
      createdAt: notification.created_at,
    }))
  }
}
