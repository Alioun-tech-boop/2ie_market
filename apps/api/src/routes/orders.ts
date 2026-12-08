import {
  generateReference,
  ORDER_STATUS_TRANSITIONS,
  orderStatusSchema,
  checkoutSchema,
  toE164,
  TWO_IE_ESTABLISHMENT_ID,
  type OrderStatus,
} from '@2ie/shared'
import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod/v3'
import { authenticate } from '../middlewares/authenticate'
import { authorize } from '../middlewares/authorize'
import { HttpError } from '../lib/errors'
import { publishNotification, toNotificationDto, type NotificationDto } from '../lib/notifications'
import {
  cartItemInclude,
  orderGroupInclude,
  orderInclude,
  toOrderDto,
  toOrderGroupDto,
} from '../lib/orderDto'
import { prisma } from '../lib/prisma'
import { sendNewOrderEmail } from '../lib/transactionalEmails'
import { createSasPayCheckout } from '../lib/saspay'
import { config } from '../config'

const idParam = z.object({ id: z.string().uuid('Commande invalide.') })
const referenceParam = z.object({ reference: z.string().trim().min(5).max(32) })

function buildReference(): string {
  const now = new Date()
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  const suffix = randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
  return `CMD-${date}-${suffix}`
}

function aggregateStatus(statuses: OrderStatus[]): OrderStatus {
  if (statuses.length === 0) return 'PENDING'
  if (statuses.every((status) => status === 'COMPLETED')) return 'COMPLETED'
  if (statuses.every((status) => status === 'CANCELLED')) return 'CANCELLED'
  if (statuses.includes('PENDING')) return 'PENDING'
  if (statuses.includes('REJECTED')) return 'REJECTED'
  if (statuses.includes('PREPARING')) return 'PREPARING'
  if (statuses.every((status) => status === 'READY')) return 'READY'
  return 'CONFIRMED'
}

export async function orderRoutes(app: FastifyInstance) {
  const requireClientSpace = async (request: FastifyRequest) => {
    if (request.user?.role === 'MERCHANT' && request.headers['x-studify-space'] !== 'CLIENT') {
      throw new HttpError(403, 'CLIENT_SPACE_REQUIRED', 'Passez à votre espace client pour effectuer cette opération.')
    }
  }
  const clientGuard = { preHandler: [authenticate, requireClientSpace] }
  const merchantGuard = { preHandler: [authenticate, authorize('MERCHANT')] }

  app.get('/meeting-points', async () => {
    const meetingPoints = await prisma.meetingPoint.findMany({
      where: { isActive: true },
      select: { id: true, site: true, label: true, description: true },
      orderBy: [{ site: 'asc' }, { label: 'asc' }],
    })
    return { meetingPoints }
  })

  app.get('/orders', clientGuard, async (request) => {
    const groups = await prisma.orderGroup.findMany({
      where: { clientId: request.user!.id },
      include: orderGroupInclude,
      orderBy: { createdAt: 'desc' },
    })
    return { groups: groups.map(toOrderGroupDto) }
  })

  app.get('/orders/:reference', clientGuard, async (request) => {
    const { reference } = referenceParam.parse(request.params)
    const group = await prisma.orderGroup.findFirst({
      where: { reference, clientId: request.user!.id },
      include: orderGroupInclude,
    })
    if (!group) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Commande introuvable.')
    return { group: toOrderGroupDto(group) }
  })

  app.post('/orders', clientGuard, async (request) => {
    const input = checkoutSchema.parse(request.body)
    const userId = request.user!.id
    const clientAccount = await prisma.user.findUnique({
      where: { id: userId },
      select: { establishmentId: true, establishment: { select: { name: true, city: true } } },
    })
    const isTwoIE = clientAccount?.establishmentId === TWO_IE_ESTABLISHMENT_ID

    const [items, noteRows] = await Promise.all([
      prisma.cartItem.findMany({ where: { userId }, include: cartItemInclude, orderBy: { createdAt: 'asc' } }),
      prisma.cartNote.findMany({ where: { userId }, select: { storeId: true, note: true } }),
    ])
    if (items.length === 0) throw new HttpError(400, 'EMPTY_CART', 'Votre panier est vide.')

    for (const item of items) {
      const listing = item.listing
      if (listing.store.ownerId === userId) {
        throw new HttpError(403, 'OWN_LISTING', 'Vous ne pouvez pas commander votre propre annonce.')
      }
      if (
        listing.status !== 'PUBLISHED' ||
        !listing.store.isActive ||
        listing.availability !== 'AVAILABLE' ||
        item.quantity > (listing.quantity ?? 99)
      ) {
        throw new HttpError(409, 'CART_CHANGED', `« ${listing.title} » n’est plus disponible dans cette quantité.`)
      }
    }

    const grouped = new Map<
      string,
      {
        store: (typeof items)[number]['listing']['store']
        items: (typeof items)[number][]
      }
    >()
    for (const item of items) {
      const storeId = item.listing.store.id
      const current = grouped.get(storeId)
      if (current) current.items.push(item)
      else grouped.set(storeId, { store: item.listing.store, items: [item] })
    }

    const externalStoreGroups = [...grouped.values()].filter((group) => group.store.establishmentId !== TWO_IE_ESTABLISHMENT_ID)
    const hasExternalStores = externalStoreGroups.length > 0
    if (hasExternalStores && externalStoreGroups.length !== grouped.size) {
      throw new HttpError(400, 'DELIVERY_MODE_UNAVAILABLE', 'Passez deux commandes distinctes pour les boutiques 2iE et les boutiques hors 2iE.')
    }
    if (hasExternalStores && input.deliveryMode === 'COURIER_DELIVERY') {
      if (!input.deliveryLocationType || !input.deliveryLocationDetail?.trim() || !input.deliveryCity?.trim()) {
        throw new HttpError(400, 'DELIVERY_LOCATION_REQUIRED', 'Indiquez la ville et l’adresse précise où recevoir votre commande.')
      }
      if (externalStoreGroups.some((group) => group.items.some((item) => !item.listing.deliveryEnabled))) {
        throw new HttpError(400, 'DELIVERY_MODE_UNAVAILABLE', 'Au moins un article de cette commande ne propose pas la livraison. Choisissez le retrait en boutique ou contactez le vendeur sur WhatsApp.')
      }
    } else if (!isTwoIE && !hasExternalStores && (!input.deliveryLocationType || !input.deliveryLocationDetail?.trim())) {
      throw new HttpError(400, 'DELIVERY_LOCATION_REQUIRED', 'Indiquez un lieu précis de réception avant de confirmer la commande.')
    }

    for (const group of grouped.values()) {
      const isExternalStore = group.store.establishmentId !== TWO_IE_ESTABLISHMENT_ID
      if (isExternalStore) {
        if (input.deliveryMode === 'MEETUP_POINT') {
          throw new HttpError(400, 'DELIVERY_MODE_UNAVAILABLE', `La boutique « ${group.store.name} » propose uniquement le retrait en boutique ou la livraison.`)
        }
        if (input.deliveryMode === 'COURIER_DELIVERY' && group.items.some((item) => !item.listing.deliveryEnabled)) {
          throw new HttpError(400, 'DELIVERY_MODE_UNAVAILABLE', `La boutique « ${group.store.name} » ne propose pas la livraison pour tous les articles de votre panier.`)
        }
        continue
      }
      const requiredStoreMode = input.deliveryMode === 'COURIER_DELIVERY' ? 'HAND_DELIVERY' : input.deliveryMode
      if (!group.store.deliveryModes.includes(requiredStoreMode)) {
        throw new HttpError(400, 'DELIVERY_MODE_UNAVAILABLE', `La boutique « ${group.store.name} » ne propose pas ce mode de remise.`)
      }
    }

    let meetingPoint: { id: string; label: string } | null = null
    if (input.deliveryMode === 'MEETUP_POINT') {
      const point = await prisma.meetingPoint.findUnique({
        where: { id: input.meetingPointId! },
        select: { id: true, label: true, isActive: true, site: true },
      })
      if (!point || !point.isActive) {
        throw new HttpError(400, 'MEETING_POINT_INVALID', 'Ce point de rendez-vous n’est pas disponible.')
      }
      meetingPoint = { id: point.id, label: point.label }
    }

    const phone = toE164(input.clientPhone, '226')
    if (!phone) throw new HttpError(400, 'PHONE_INVALID', 'Numéro de téléphone invalide.')
    const locationRef = generateReference(input.buildingNumber, input.roomNumber, input.floor)
    const groupReference = buildReference()
    const noteMap = new Map(noteRows.map((row) => [row.storeId, row.note]))
    const subtotalCents = items.reduce((sum, item) => sum + item.listing.priceCents * item.quantity, 0)
    const deliveryFeesByStore = new Map<string, number>()
    if (input.deliveryMode === 'HAND_DELIVERY') {
      for (const [storeId, groupData] of grouped) {
        // Pour une boutique externe, HAND_DELIVERY signifie retrait sur place : aucun frais de livraison.
        if (groupData.store.establishmentId !== TWO_IE_ESTABLISHMENT_ID) continue
        const fee = groupData.items.reduce((highest, item) => {
          const listing = item.listing
          return listing.deliveryEnabled && listing.deliveryFeeCents !== null ? Math.max(highest, listing.deliveryFeeCents) : highest
        }, 0)
        deliveryFeesByStore.set(storeId, fee)
      }
    }
    const totalDeliveryFeesCents = [...deliveryFeesByStore.values()].reduce((sum, fee) => sum + fee, 0)
    const totalCents = subtotalCents + totalDeliveryFeesCents
    const paymentModes = new Set([...grouped.values()].map((group) => group.store.requiresSasPayForOrders))
    if (paymentModes.size > 1) throw new HttpError(400, 'MIXED_STORE_PAYMENT_MODES', 'Les boutiques de votre panier n’utilisent pas le même mode de paiement. Effectuez des commandes séparées.')
    const requiresSasPayForOrders = paymentModes.has(true)
    const pendingNotifications: Array<{ userId: string; notification: NotificationDto }> = []

    const created = await prisma.$transaction(async (tx) => {
      const group = await tx.orderGroup.create({
        data: {
          reference: groupReference,
          clientId: userId,
          totalCents,
          deliveryFeeCents: totalDeliveryFeesCents,
          currency: 'XOF',
          status: 'PENDING',
          paymentStatus: requiresSasPayForOrders ? 'PENDING' : 'NOT_REQUIRED',
          deliveryMode: input.deliveryMode,
          meetingPointId: meetingPoint?.id ?? null,
          snapshotClientName: input.clientName,
          snapshotClientPhone: phone,
          snapshotSite: input.site,
          snapshotBuildingNumber: input.buildingNumber,
          snapshotRoomNumber: input.roomNumber,
          snapshotFloor: input.floor,
          snapshotLocationRef: locationRef,
          snapshotDeliveryLocationType: hasExternalStores ? (input.deliveryMode === 'COURIER_DELIVERY' ? input.deliveryLocationType ?? null : null) : isTwoIE ? null : input.deliveryLocationType ?? null,
          snapshotDeliveryCity: input.deliveryMode === 'COURIER_DELIVERY' ? (hasExternalStores ? input.deliveryCity?.trim() ?? null : isTwoIE ? (input.site === 'KAMBOINSIN' ? 'Kamboinsin' : 'Ouagadougou') : input.deliveryCity?.trim() ?? clientAccount?.establishment?.city ?? null) : null,
          snapshotDeliveryLocationDetail: hasExternalStores
            ? input.deliveryMode === 'COURIER_DELIVERY'
              ? input.deliveryLocationType === 'SCHOOL'
                ? [clientAccount?.establishment?.name, input.deliveryLocationDetail?.trim()].filter(Boolean).join(' — ')
                : input.deliveryLocationDetail?.trim() ?? null
              : null
            : isTwoIE ? null : input.deliveryLocationType === 'SCHOOL'
              ? [clientAccount?.establishment?.name, input.deliveryLocationDetail?.trim()].filter(Boolean).join(' — ')
              : input.deliveryLocationDetail?.trim() ?? null,
        },
      })

      const clientNotification = await tx.notification.create({
        data: {
          userId,
          type: 'ORDER_PLACED',
          payload: {
            groupReference,
            orderNumber: groupReference,
            totalCents,
            storeCount: grouped.size,
          },
        },
      })
      pendingNotifications.push({
        userId,
        notification: toNotificationDto(clientNotification),
      })

      let index = 1
      for (const [storeId, groupData] of grouped) {
        const orderNumber = `${groupReference}-${String(index).padStart(2, '0')}`
        const orderSubtotal = groupData.items.reduce(
          (sum, item) => sum + item.listing.priceCents * item.quantity,
          0,
        )
        const deliveryFeeCents = deliveryFeesByStore.get(storeId) ?? 0
        const orderTotal = orderSubtotal + deliveryFeeCents

        await tx.order.create({
          data: {
            orderNumber,
            orderGroupId: group.id,
            clientId: userId,
            storeId,
            status: 'PENDING',
            totalCents: orderTotal,
            deliveryFeeCents,
            currency: 'XOF',
            clientNote: noteMap.get(storeId) || null,
            deliveryMode: input.deliveryMode,
            meetingPointId: meetingPoint?.id ?? null,
            snapshotClientName: input.clientName,
            snapshotClientWhatsapp: phone,
            snapshotClientPhone: phone,
            snapshotBuildingNumber: input.buildingNumber,
            snapshotRoomNumber: input.roomNumber,
            snapshotFloor: input.floor,
            snapshotLocationRef: locationRef,
            snapshotSite: input.site,
            snapshotMeetingPointLabel: meetingPoint?.label ?? null,
            snapshotStoreAddress: groupData.store.addressLine,
            snapshotStoreCity: groupData.store.city,
            snapshotStoreDistrict: groupData.store.district,
            snapshotStoreLandmark: groupData.store.landmark,
            snapshotStoreLatitude: groupData.store.latitude,
            snapshotStoreLongitude: groupData.store.longitude,
            items: {
              create: groupData.items.map((item) => ({
                listingId: item.listingId,
                snapshotTitle: item.listing.title,
                snapshotType: item.listing.type,
                unitPriceCents: item.listing.priceCents,
                quantity: item.quantity,
                lineTotalCents: item.listing.priceCents * item.quantity,
              })),
            },
          },
        })

        for (const item of groupData.items) {
          if (item.listing.quantity === null) continue
          const updated = await tx.listing.updateMany({
            where: { id: item.listingId, quantity: { gte: item.quantity } },
            data: { quantity: { decrement: item.quantity } },
          })
          if (updated.count !== 1) {
            throw new HttpError(409, 'CART_CHANGED', `Le stock de « ${item.listing.title} » a changé.`)
          }
          await tx.listing.updateMany({
            where: { id: item.listingId, quantity: 0 },
            data: { availability: 'OUT_OF_STOCK' },
          })
        }

        if (!requiresSasPayForOrders) {
        const merchantNotification = await tx.notification.create({
          data: {
            userId: groupData.store.ownerId,
            type: 'NEW_ORDER',
            payload: {
              groupReference,
              orderNumber,
              totalCents: orderTotal,
              storeName: groupData.store.name,
              clientName: input.clientName,
              locationRef,
              itemsCount: groupData.items.length,
            },
          },
        })
        pendingNotifications.push({
          userId: groupData.store.ownerId,
          notification: toNotificationDto(merchantNotification),
        })
        }
        index += 1
      }

      await tx.cartItem.deleteMany({ where: { userId } })
      await tx.cartNote.deleteMany({ where: { userId } })
      return group
    })

    let checkoutUrl: string | null = null
    if (requiresSasPayForOrders) {
      const buyer = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { firstName: true, lastName: true, email: true, phoneE164: true },
      })
      let providerSessionCreated = false
      try {
        const checkout = await createSasPayCheckout({
          amount: totalCents,
          description: `Studify — Commande ${groupReference}`,
          customerName: `${buyer.firstName} ${buyer.lastName}`,
          customerEmail: buyer.email,
          customerPhone: buyer.phoneE164,
          returnUrl: `${config.frontendUrl}/commandes?payment=store-order`,
          metadata: { purpose: 'STORE_ORDER_GROUP', record_id: created.id },
        })
        providerSessionCreated = true
        const saved = await prisma.orderGroup.updateMany({
          where: { id: created.id, paymentStatus: 'PENDING' },
          data: { saspaySessionId: checkout.sessionId, checkoutUrl: checkout.checkoutUrl },
        })
        if (saved.count === 1) {
          checkoutUrl = checkout.checkoutUrl
        } else {
          // Le webhook peut confirmer le paiement avant que la réponse de création
          // de session soit persistée : ne jamais rétrograder une commande déjà payée.
          const latest = await prisma.orderGroup.findUnique({ where: { id: created.id }, select: { paymentStatus: true } })
          if (latest?.paymentStatus !== 'PAID') {
            throw new HttpError(409, 'ORDER_PAYMENT_STATE_CHANGED', 'Le statut du paiement a changé. Contactez le support avant de recommencer.')
          }
        }
      } catch (error) {
        // Après une réponse SasPay positive, une erreur locale de persistance
        // ne prouve jamais que le paiement externe a échoué : garder la commande
        // réservée pour rapprochement, sans rembourser le stock automatiquement.
        if (!providerSessionCreated && !(error instanceof HttpError && error.code === 'SASPAY_CHECKOUT_UNCERTAIN')) {
          await prisma.$transaction(async (tx) => {
            const cancelled = await tx.orderGroup.updateMany({
              where: { id: created.id, paymentStatus: 'PENDING' },
              data: { paymentStatus: 'FAILED', status: 'CANCELLED' },
            })
            // Si un webhook a déjà validé le paiement, la commande est intangible.
            if (cancelled.count === 1) {
              const orders = await tx.order.findMany({ where: { orderGroupId: created.id }, include: { items: true } })
              for (const order of orders) {
                await tx.order.updateMany({ where: { id: order.id, status: 'PENDING' }, data: { status: 'CANCELLED', statusUpdatedAt: new Date() } })
                for (const item of order.items) {
                  if (item.listingId) await tx.listing.updateMany({ where: { id: item.listingId }, data: { quantity: { increment: item.quantity }, availability: 'AVAILABLE' } })
                }
              }
            }
          })
        }
        throw error
      }
    }

    const full = await prisma.orderGroup.findUnique({
      where: { id: created.id },
      include: orderGroupInclude,
    })
    if (!full) throw new HttpError(500, 'ORDER_READ_FAILED', 'Commande enregistrée mais lecture impossible.')
    for (const pending of pendingNotifications) {
      publishNotification(pending.userId, pending.notification)
    }
    if (!requiresSasPayForOrders) for (const order of full.orders) {
      void sendNewOrderEmail({
        to: order.store.owner.email,
        firstName: order.store.owner.firstName,
        storeName: order.store.name,
        orderNumber: order.orderNumber,
        totalCents: order.totalCents,
        clientName: order.snapshotClientName,
        items: order.items.map((item) => ({ title: item.snapshotTitle, quantity: item.quantity, lineTotalCents: item.lineTotalCents })),
      }).catch((error) => request.log.error({ err: error, orderId: order.id }, 'Unable to send seller new-order email'))
    }
    return { group: toOrderGroupDto(full), ...(checkoutUrl ? { checkoutUrl } : {}) }
  })

  app.patch('/me/orders/:id/status', merchantGuard, async (request) => {
    const { id } = idParam.parse(request.params)
    const { status } = orderStatusSchema.parse(request.body)

    const existing = await prisma.order.findFirst({
      where: { id, store: { ownerId: request.user!.id } },
      include: orderInclude,
    })
    if (!existing) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Commande introuvable.')
    if (existing.orderGroup?.paymentStatus === 'PENDING') throw new HttpError(409, 'ORDER_PAYMENT_PENDING', 'Cette commande attend encore la confirmation du paiement du client.')
    if (existing.orderGroup?.paymentStatus === 'FAILED') throw new HttpError(409, 'ORDER_PAYMENT_FAILED', 'Le paiement de cette commande a échoué. Elle ne peut pas être traitée.')
    if (!ORDER_STATUS_TRANSITIONS[existing.status].includes(status)) {
      throw new HttpError(400, 'INVALID_STATUS', `Transition impossible depuis « ${existing.status} ».`)
    }

    const pendingNotifications: Array<{ userId: string; notification: NotificationDto }> = []
    const updated = await prisma.$transaction(async (tx) => {
      // Transition conditionnelle : deux requêtes concurrentes ne peuvent pas
      // restaurer le stock deux fois pour la même commande.
      const transitioned = await tx.order.updateMany({
        where: { id, status: existing.status },
        data: { status: status === 'CONFIRMED' ? 'COMPLETED' : status, statusUpdatedAt: new Date() },

      })
      if (transitioned.count !== 1) {
        throw new HttpError(409, 'ORDER_CHANGED', 'Le statut de cette commande a déjà changé. Réessayez.')
      }

      const order = await tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude })

      // Un refus ou une annulation libère les quantités réservées à la commande.
      if (status === 'REJECTED' || status === 'CANCELLED') {
        for (const item of existing.items) {
          if (!item.listingId) continue
          const listing = await tx.listing.findUnique({
            where: { id: item.listingId },
            select: { quantity: true },
          })
          if (!listing || listing.quantity === null) continue
          await tx.listing.update({
            where: { id: item.listingId },
            data: { quantity: { increment: item.quantity } },
          })
          await tx.listing.updateMany({
            where: { id: item.listingId, availability: 'OUT_OF_STOCK' },
            data: { availability: 'AVAILABLE' },
          })
        }
      }

      if (order.orderGroupId) {
        const siblings = await tx.order.findMany({
          where: { orderGroupId: order.orderGroupId },
          select: { status: true },
        })
        await tx.orderGroup.update({
          where: { id: order.orderGroupId },
          data: { status: aggregateStatus(siblings.map((row) => row.status)) },
        })
      }

      const statusNotification = await tx.notification.create({
        data: {
          userId: order.clientId,
          type: 'ORDER_STATUS',
          payload: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            groupReference: order.orderGroup?.reference ?? '',
            status: status === 'CONFIRMED' ? 'COMPLETED' : status,
            storeName: order.store.name,
          },
        },
      })
      pendingNotifications.push({
        userId: order.clientId,
        notification: toNotificationDto(statusNotification),
      })
      return order
    })

    for (const pending of pendingNotifications) {
      publishNotification(pending.userId, pending.notification)
    }
    return { order: toOrderDto(updated) }
  })

  app.get('/me/orders/:id/couriers', merchantGuard, async (request) => {
    const { id } = idParam.parse(request.params)
    const order = await prisma.order.findFirst({
      where: { id, store: { ownerId: request.user!.id } },
      include: { orderGroup: true, store: { select: { name: true } } },
    })
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Commande introuvable.')
    if (order.deliveryMode !== 'COURIER_DELIVERY' || !order.orderGroup?.snapshotDeliveryCity) {
      throw new HttpError(400, 'DELIVERY_NOT_APPLICABLE', 'Cette commande ne nécessite pas une livraison à domicile.')
    }
    if (!['CONFIRMED', 'PREPARING', 'READY', 'COMPLETED'].includes(order.status)) {
      throw new HttpError(409, 'ORDER_NOT_CONFIRMED', 'Les livreurs sont accessibles après acceptation de la commande.')
    }
    const city = order.orderGroup.snapshotDeliveryCity
    const nowParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Ouagadougou', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date())
    const parts = Object.fromEntries(nowParts.map((part) => [part.type, part.value]))
    const day = String(parts.weekday ?? '').toUpperCase()
    const currentTime = String(parts.hour ?? '00') + ':' + String(parts.minute ?? '00')
    const couriers = await prisma.courier.findMany({
      where: { isActive: true },
      orderBy: { fullName: 'asc' },
    })
    return {
      city,
      couriers: couriers.filter((courier) =>
        courier.coverageCities.some((coveredCity) => coveredCity.trim().toLocaleLowerCase('fr-FR') === city.trim().toLocaleLowerCase('fr-FR')),
      ).map(({ id: courierId, fullName, phoneE164, coverageCities, serviceDays, startTime, endTime }) => ({
        id: courierId, fullName, phoneE164, coverageCities, serviceDays, startTime, endTime,
        availableNow: serviceDays.includes(day) && currentTime >= startTime && currentTime <= endTime,
      })),
      assignedCourier: order.courierId ? await prisma.courier.findUnique({ where: { id: order.courierId }, select: { id: true, fullName: true } }) : null,
    }
  })

  app.post('/me/orders/:id/courier', merchantGuard, async (request) => {
    const { id } = idParam.parse(request.params)
    const payload = z.object({ courierId: z.string().uuid() }).strict().parse(request.body)
    const order = await prisma.order.findFirst({
      where: { id, store: { ownerId: request.user!.id } },
      include: { items: true, orderGroup: true, store: { select: { name: true, whatsappE164: true } } },
    })
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Commande introuvable.')
    if (order.deliveryMode !== 'COURIER_DELIVERY' || !order.orderGroup?.snapshotDeliveryCity) {
      throw new HttpError(400, 'DELIVERY_NOT_APPLICABLE', 'Cette commande ne nécessite pas une livraison à domicile.')
    }
    if (!['CONFIRMED', 'PREPARING', 'READY', 'COMPLETED'].includes(order.status)) {
      throw new HttpError(409, 'ORDER_NOT_CONFIRMED', 'Acceptez la commande avant de choisir un livreur.')
    }
    const city = order.orderGroup.snapshotDeliveryCity
    const nowParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Ouagadougou', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date())
    const parts = Object.fromEntries(nowParts.map((part) => [part.type, part.value]))
    const day = String(parts.weekday ?? '').toUpperCase()
    const currentTime = String(parts.hour ?? '00') + ':' + String(parts.minute ?? '00')
    const courier = await prisma.courier.findFirst({
      where: { id: payload.courierId, isActive: true },
    })
    if (!courier || !courier.coverageCities.some((coveredCity) => coveredCity.trim().toLocaleLowerCase('fr-FR') === city.trim().toLocaleLowerCase('fr-FR')) || !courier.serviceDays.includes(day) || currentTime < courier.startTime || currentTime > courier.endTime) {
      throw new HttpError(409, 'COURIER_UNAVAILABLE', 'Ce livreur ne couvre pas cette ville ou n’est pas en service actuellement.')
    }
    await prisma.order.update({ where: { id }, data: { courierId: courier.id, courierAssignedAt: new Date() } })
    const itemsText = order.items.map((item) => '- ' + item.quantity + ' × ' + item.snapshotTitle).join('\n')
    const deliveryPlace = order.orderGroup.snapshotDeliveryLocationDetail
      ? order.orderGroup.snapshotDeliveryLocationDetail
      : [order.snapshotLocationRef, 'Bât. ' + order.snapshotBuildingNumber, 'Chambre ' + order.snapshotRoomNumber, 'Étage ' + order.snapshotFloor].join(' · ')
    const message = [
      'Bonjour ' + courier.fullName + ',',
      'Une demande de livraison Studify vous est proposée.',
      'Commande : ' + order.orderNumber,
      'Boutique : ' + order.store.name,
      'Contact vendeur : ' + order.store.whatsappE164,
      'Client : ' + order.snapshotClientName,
      'Téléphone client : ' + (order.snapshotClientWhatsapp || order.snapshotClientPhone),
      'Ville : ' + city,
      'Lieu de réception : ' + deliveryPlace,
      'Articles :',
      itemsText,
      'Merci de confirmer votre disponibilité et de convenir directement avec nous du tarif de livraison. Le tarif est fixé hors Studify.',
    ].join('\n')
    const phone = courier.phoneE164.replace(/\D/g, '')
    return {
      courier: { id: courier.id, fullName: courier.fullName, phoneE164: courier.phoneE164 },
      whatsappUrl: 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message),
    }
  })

}
