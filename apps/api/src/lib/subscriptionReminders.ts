import { prisma } from './prisma'
import { publishNotification, toNotificationDto } from './notifications'

/**
 * The scheduler runs this frequently, but each store receives only the two
 * intended monthly reminders: exactly J-7 and J-1 (once per local date).
 */
export async function runSubscriptionReminders(): Promise<void> {
  const now = new Date()
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const horizon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)

  const stores = await prisma.store.findMany({
    where: {
      approvalStatus: 'APPROVED',
      subscriptionExpiresAt: { not: null, gt: now, lte: horizon },
      OR: [
        { lastSubscriptionReminderAt: null },
        { lastSubscriptionReminderAt: { lt: today } },
      ],
    },
    select: { id: true },
    take: 500,
  })
  if (!stores.length) return

  for (const candidate of stores) {
    const createdNotifications = await prisma.$transaction(async (tx) => {
      const store = await tx.store.findUnique({
        where: { id: candidate.id },
        select: { id: true, name: true, ownerId: true, subscriptionExpiresAt: true, lastSubscriptionReminderAt: true },
      })
      if (!store?.subscriptionExpiresAt) return []

      const daysLeft = Math.ceil((store.subscriptionExpiresAt.getTime() - now.getTime()) / 86_400_000)
      if (daysLeft !== 7 && daysLeft !== 1) return []
      if (store.lastSubscriptionReminderAt && store.lastSubscriptionReminderAt >= today) return []

      const claimed = await tx.store.updateMany({
        where: {
          id: store.id,
          approvalStatus: 'APPROVED',
          subscriptionExpiresAt: store.subscriptionExpiresAt,
          OR: [
            { lastSubscriptionReminderAt: null },
            { lastSubscriptionReminderAt: { lt: today } },
          ],
        },
        data: { lastSubscriptionReminderAt: now },
      })
      if (claimed.count !== 1) return []

      const notification = await tx.notification.create({
        data: {
          userId: store.ownerId,
          type: 'SUBSCRIPTION_REMINDER',
          payload: {
            storeId: store.id,
            storeName: store.name,
            expiresAt: store.subscriptionExpiresAt.toISOString(),
            amount: 1000,
            daysLeft,
          },
        },
      })
      return [notification]
    })

    for (const notification of createdNotifications) {
      publishNotification(notification.userId, toNotificationDto(notification))
    }
  }
}
