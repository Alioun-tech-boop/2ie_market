import { randomBytes, createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import type { FastifyInstance } from 'fastify'
import { Prisma } from '@prisma/client'
import { z } from 'zod/v3'
import { config } from '../config'
import { verifySasPayWebhookSignature } from '../lib/saspayWebhookSecurity'
import { HttpError } from '../lib/errors'
import { prisma } from '../lib/prisma'
import { sendSubscriptionRenewalEmail, sendTicketPaymentEmail, sendNewOrderEmail, sendSasPayTransactionEmail } from '../lib/transactionalEmails'
import { publishNotification, toNotificationDto, type NotificationDto } from '../lib/notifications'

const webhookSchema = z.object({
  event: z.string().min(1).max(80),
  data: z.object({
    id: z.string().min(1).max(120),
    status: z.string().optional(),
    amount: z.string().optional(),
    charged: z.union([z.string(), z.number()]).optional(),
    net_amount: z.union([z.string(), z.number()]).optional(),
    currency: z.string().optional(),
    metadata: z.record(z.unknown()).optional(),
  }).passthrough(),
}).passthrough()

function validSignature(rawBody: Buffer, signature: string, timestamp: string) {
  return verifySasPayWebhookSignature(rawBody, signature, timestamp, config.saspayWebhookSecret)
}

const qrDigest = (value: string) => createHash('sha256').update(value).digest('hex')
const ticketReference = () => randomBytes(16).toString('hex').toUpperCase()

function optionalInteger(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : null
}

async function recordPaymentLedger(
  tx: Prisma.TransactionClient,
  input: {
    transactionId: string
    purpose: string
    recordId: string
    eventId: string | null
    amount: number
    chargedAmount: number | null
    netAmount: number | null
    status: 'SUCCEEDED' | 'FAILED'
    payload: Prisma.InputJsonValue
  },
) {
  const platformPurpose = ['MERCHANT_SUBSCRIPTION', 'EVENT_CREATION_FEE', 'EVENT_TICKET_LOT', 'STORE_ORDER_GROUP'].includes(input.purpose)
  const destinationKey = platformPurpose ? 'STUDIFY_PLATFORM' : `EVENT:${input.eventId ?? 'UNASSIGNED'}`
  await tx.paymentLedgerEntry.upsert({
    where: { providerTransactionId: input.transactionId },
    create: {
      providerTransactionId: input.transactionId,
      purpose: input.purpose,
      recordId: input.recordId,
      eventId: input.eventId,
      destinationKey,
      amount: input.amount,
      chargedAmount: input.chargedAmount,
      netAmount: input.netAmount,
      currency: 'XOF',
      status: input.status,
      payload: input.payload,
    },
    update: {
      destinationKey,
      eventId: input.eventId,
      status: input.status,
      amount: input.amount,
      chargedAmount: input.chargedAmount,
      netAmount: input.netAmount,
      payload: input.payload,
    },
  })
}

export async function saspayWebhookRoutes(
  app: FastifyInstance,
  dependencies: {
    prisma?: typeof prisma
    publishNotification?: typeof publishNotification
    sendSubscriptionRenewalEmail?: typeof sendSubscriptionRenewalEmail
    sendTicketPaymentEmail?: typeof sendTicketPaymentEmail
    sendNewOrderEmail?: typeof sendNewOrderEmail
    sendSasPayTransactionEmail?: typeof sendSasPayTransactionEmail
  } = {},
) {
  const db = dependencies.prisma ?? prisma
  const notify = dependencies.publishNotification ?? publishNotification
  const sendRenewalEmail = dependencies.sendSubscriptionRenewalEmail ?? sendSubscriptionRenewalEmail
  const sendTicketEmail = dependencies.sendTicketPaymentEmail ?? sendTicketPaymentEmail
  const sendOrderEmail = dependencies.sendNewOrderEmail ?? sendNewOrderEmail
  const sendPaymentReceiptEmail = dependencies.sendSasPayTransactionEmail ?? sendSasPayTransactionEmail
  app.post('/webhooks/saspay', {
    bodyLimit: 256 * 1024,
    preParsing: async (request, _reply, payload) => {
      const maxBytes = 256 * 1024
      const chunks: Buffer[] = []
      let receivedBytes = 0
      for await (const chunk of payload) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        receivedBytes += buffer.length
        // Le bodyLimit du framework n'est pas une protection suffisante quand
        // le flux est remplacé par un hook preParsing personnalisé.
        if (receivedBytes > maxBytes) {
          throw new HttpError(413, 'WEBHOOK_TOO_LARGE', 'Charge utile du webhook trop volumineuse.')
        }
        chunks.push(buffer)
      }
      const rawBody = Buffer.concat(chunks, receivedBytes)
      ;(request as typeof request & { rawBody?: Buffer }).rawBody = rawBody
      return Readable.from([rawBody])
    },
  }, async (request, reply) => {
    const rawBody = (request as typeof request & { rawBody?: Buffer }).rawBody
    const signature = request.headers['x-webhook-signature']
    const timestamp = request.headers['x-webhook-timestamp']
    if (!rawBody || typeof signature !== 'string' || typeof timestamp !== 'string' || !validSignature(rawBody, signature, timestamp)) {
      return reply.code(403).send({ ok: false })
    }

    let parsed: unknown
    try { parsed = JSON.parse(rawBody.toString('utf8')) } catch {
      return reply.code(400).send({ ok: false })
    }
    const event = webhookSchema.safeParse(parsed)
    if (!event.success) return reply.code(400).send({ ok: false })
    const { data } = event.data
    if (!event.data.event.startsWith('transaction.')) return reply.code(200).send({ ok: true })
    const metadata = data.metadata ?? {}
    const purpose = metadata.purpose
    const recordId = typeof metadata.record_id === 'string' ? metadata.record_id : ''
    const rawEventId = typeof metadata.event_id === 'string' ? metadata.event_id : (purpose === 'EVENT_CREATION_FEE' ? recordId : '')
    const eventId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawEventId) ? rawEventId : null
    if (!recordId || !['MERCHANT_SUBSCRIPTION', 'EVENT_CREATION_FEE', 'EVENT_TICKET_LOT', 'EVENT_TICKET_SALE', 'EVENT_STAND_SALE', 'STORE_ORDER_GROUP'].includes(String(purpose))) {
      return reply.code(200).send({ ok: true })
    }

    const succeeded = event.data.event === 'transaction.success' && data.status === 'SUCCESS'
    const failed = event.data.event === 'transaction.failed' || event.data.event === 'transaction.cancelled'
    if (!succeeded && !failed) return reply.code(200).send({ ok: true })

    const receivedAmount = Number(data.amount)
    const orderNotifications: Array<{ userId: string; notification: NotificationDto }> = []
    if (!Number.isFinite(receivedAmount) || !Number.isInteger(receivedAmount) || data.currency !== 'XOF') {
      request.log.warn({ providerTransactionId: data.id }, 'SasPay webhook amount or currency rejected')
      return reply.code(200).send({ ok: true })
    }

    let paymentApplied = false
    try {
      await db.$transaction(async (tx) => {
        if (purpose === 'STORE_ORDER_GROUP') {
          const group = await tx.orderGroup.findUnique({
            where: { id: recordId },
            include: { orders: { include: { items: true, store: { select: { id: true, name: true, ownerId: true } } } } },
          })
          if (!group || group.paymentStatus !== 'PENDING' || group.totalCents !== receivedAmount) return
          if (succeeded) {
            await tx.orderGroup.update({
              where: { id: group.id },
              data: { paymentStatus: 'PAID', providerTransactionId: data.id },
            })
            for (const order of group.orders) {
              const notification = await tx.notification.create({
                data: {
                  userId: order.store.ownerId,
                  type: 'NEW_ORDER',
                  payload: {
                    groupReference: group.reference,
                    orderNumber: order.orderNumber,
                    totalCents: order.totalCents,
                    storeName: order.store.name,
                    clientName: order.snapshotClientName,
                    locationRef: order.snapshotLocationRef,
                    itemsCount: order.items.length,
                  },
                },
              })
              orderNotifications.push({ userId: order.store.ownerId, notification: toNotificationDto(notification) })
            }
          } else {
            await tx.orderGroup.update({
              where: { id: group.id },
              data: { paymentStatus: 'FAILED', status: 'CANCELLED' },
            })
            for (const order of group.orders) {
              await tx.order.updateMany({
                where: { id: order.id, status: 'PENDING' },
                data: { status: 'CANCELLED', statusUpdatedAt: new Date() },
              })
              for (const item of order.items) {
                if (!item.listingId) continue
                await tx.listing.updateMany({
                  where: { id: item.listingId },
                  data: { quantity: { increment: item.quantity }, availability: 'AVAILABLE' },
                })
              }
            }
          }
          await recordPaymentLedger(tx, {
            transactionId: data.id,
            purpose: String(purpose),
            recordId,
            eventId: null,
            amount: receivedAmount,
            chargedAmount: optionalInteger(data.charged),
            netAmount: optionalInteger(data.net_amount),
            status: succeeded ? 'SUCCEEDED' : 'FAILED',
            payload: parsed as Prisma.InputJsonValue,
          })
          await tx.sasPayWebhookEvent.create({
            data: { providerTransactionId: data.id, eventType: event.data.event, payload: parsed as Prisma.InputJsonValue },
          })
          paymentApplied = true
          return
        }

        if (purpose === 'MERCHANT_SUBSCRIPTION') {
          const payment = await tx.merchantSubscriptionPayment.findUnique({
            where: { id: recordId },
            include: { store: { include: { owner: { select: { status: true } } } } },
          })
          if (!payment || payment.status !== 'PENDING' || payment.amount !== receivedAmount) return
          if (succeeded) {
            const now = new Date()
            const base = payment.store.subscriptionExpiresAt && payment.store.subscriptionExpiresAt > now
              ? payment.store.subscriptionExpiresAt : now
            const next = new Date(base)
            const day = next.getDate()
            next.setDate(1)
            next.setMonth(next.getMonth() + payment.durationMonths)
            const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
            next.setDate(Math.min(day, lastDay))
            await tx.merchantSubscriptionPayment.update({
              where: { id: payment.id },
              data: { status: 'APPROVED', providerTransactionId: data.id, reviewedAt: now },
            })
            await tx.store.update({
              where: { id: payment.storeId },
              data: { subscriptionExpiresAt: next, lastSubscriptionReminderAt: null, isActive: payment.store.owner.status === 'ACTIVE' },
            })
          } else {
            await tx.merchantSubscriptionPayment.update({
              where: { id: payment.id },
              data: { status: 'REJECTED', reviewNote: 'Paiement SasPay échoué ou annulé.', reviewedAt: new Date() },
            })
          }
          await recordPaymentLedger(tx, {
            transactionId: data.id,
            purpose: String(purpose),
            recordId,
            eventId,
            amount: receivedAmount,
            chargedAmount: optionalInteger(data.charged),
            netAmount: optionalInteger(data.net_amount),
            status: succeeded ? 'SUCCEEDED' : 'FAILED',
            payload: parsed as Prisma.InputJsonValue,
          })
          await tx.sasPayWebhookEvent.create({
            data: { providerTransactionId: data.id, eventType: event.data.event, payload: parsed as Prisma.InputJsonValue },
          })
          paymentApplied = true
          return
        }

        if (purpose === 'EVENT_CREATION_FEE') {
          const target = await tx.event.findUnique({
            where: { id: recordId },
            include: { ticketTypes: { where: { isActive: true } } },
          })
          if (!target || !['INITIATING', 'PENDING'].includes(target.creationFeeStatus) || receivedAmount !== 1000) return
          await tx.event.update({
            where: { id: target.id },
            data: succeeded
              ? { creationFeeStatus: 'PAID', creationFeeProviderTransactionId: data.id }
              : { creationFeeStatus: 'FAILED', creationFeeProviderTransactionId: data.id },
          })
          if (succeeded && target.coverUrl && !target.ticketTypes.some((ticket) => ticket.priceCents > 0)) {
            await tx.event.updateMany({ where: { id: target.id, status: 'DRAFT', creationFeeStatus: 'PAID' }, data: { status: 'PUBLISHED' } })
          } else if (succeeded && target.coverUrl && target.ticketTypes.some((ticket) => ticket.priceCents > 0)) {
            const paidLots = await tx.eventTicketLot.count({ where: { eventId: target.id, status: 'PAID' } })
            if (paidLots > 0) await tx.event.updateMany({ where: { id: target.id, status: 'DRAFT', creationFeeStatus: 'PAID' }, data: { status: 'PUBLISHED' } })
          }
          await recordPaymentLedger(tx, {
            transactionId: data.id,
            purpose: String(purpose),
            recordId,
            eventId,
            amount: receivedAmount,
            chargedAmount: optionalInteger(data.charged),
            netAmount: optionalInteger(data.net_amount),
            status: succeeded ? 'SUCCEEDED' : 'FAILED',
            payload: parsed as Prisma.InputJsonValue,
          })
          await tx.sasPayWebhookEvent.create({
            data: { providerTransactionId: data.id, eventType: event.data.event, payload: parsed as Prisma.InputJsonValue },
          })
          paymentApplied = true
          return
        }

        if (purpose === 'EVENT_TICKET_LOT') {
          const lot = await tx.eventTicketLot.findUnique({ where: { id: recordId } })
          if (!lot || !['INITIATING', 'PENDING'].includes(lot.status) || lot.purchaseAmount !== receivedAmount) return
          await tx.eventTicketLot.update({
            where: { id: lot.id },
            data: succeeded
              ? { status: 'PAID', remainingTickets: lot.totalTickets, providerTransactionId: data.id, paidAt: new Date() }
              : { status: 'FAILED', providerTransactionId: data.id },
          })
          if (succeeded) {
            const target = await tx.event.findUnique({
              where: { id: lot.eventId },
              include: { ticketTypes: { where: { isActive: true } } },
            })
            if (target?.creationFeeStatus === 'PAID' && target.coverUrl && target.ticketTypes.some((ticket) => ticket.priceCents > 0)) {
              const paidLots = await tx.eventTicketLot.count({ where: { eventId: target.id, status: 'PAID' } })
              if (paidLots > 0) await tx.event.updateMany({ where: { id: target.id, status: 'DRAFT', creationFeeStatus: 'PAID' }, data: { status: 'PUBLISHED' } })
            }
          }
          await recordPaymentLedger(tx, {
            transactionId: data.id,
            purpose: String(purpose),
            recordId,
            eventId,
            amount: receivedAmount,
            chargedAmount: optionalInteger(data.charged),
            netAmount: optionalInteger(data.net_amount),
            status: succeeded ? 'SUCCEEDED' : 'FAILED',
            payload: parsed as Prisma.InputJsonValue,
          })
          await tx.sasPayWebhookEvent.create({
            data: { providerTransactionId: data.id, eventType: event.data.event, payload: parsed as Prisma.InputJsonValue },
          })
          paymentApplied = true
          return
        }


        if (purpose === 'EVENT_STAND_SALE') {
          const booking = await tx.eventStandBooking.findUnique({ where: { id: recordId } })
          if (!booking || booking.paymentStatus !== 'PENDING' || booking.totalCents !== receivedAmount) return
          await tx.eventStandBooking.update({
            where: { id: booking.id },
            data: succeeded
              ? { paymentStatus: 'PAID', providerTransactionId: data.id }
              : { paymentStatus: 'FAILED', providerTransactionId: data.id },
          })
          if (!succeeded) {
            await tx.eventStandOffer.update({ where: { id: booking.standOfferId }, data: { soldCount: { decrement: booking.quantity } } })
          }
          await recordPaymentLedger(tx, {
            transactionId: data.id,
            purpose: String(purpose),
            recordId,
            eventId,
            amount: receivedAmount,
            chargedAmount: optionalInteger(data.charged),
            netAmount: optionalInteger(data.net_amount),
            status: succeeded ? 'SUCCEEDED' : 'FAILED',
            payload: parsed as Prisma.InputJsonValue,
          })
          await tx.sasPayWebhookEvent.create({
            data: { providerTransactionId: data.id, eventType: event.data.event, payload: parsed as Prisma.InputJsonValue },
          })
          paymentApplied = true
          return
        }

        const booking = await tx.eventBooking.findUnique({
          where: { id: recordId },
          include: { lotAllocations: true },
        })
        if (!booking || booking.paymentStatus !== 'PENDING' || booking.totalCents !== receivedAmount) return
        if (succeeded) {
          const tokens = Array.from({ length: booking.quantity }, ticketReference)
          await tx.eventBooking.update({
            where: { id: booking.id },
            data: { paymentStatus: 'PAID', providerTransactionId: data.id, tickets: { create: tokens.map((token) => ({ reference: token, qrTokenHash: qrDigest(token) })) } },
          })
          for (const allocation of booking.lotAllocations) {
            await tx.eventTicketLot.update({
              where: { id: allocation.lotId },
              data: { soldTickets: { increment: allocation.quantity } },
            })
          }
        } else {
          await tx.eventBooking.update({
            where: { id: booking.id },
            data: { paymentStatus: 'CANCELLED', providerTransactionId: data.id },
          })
          await tx.eventTicketType.update({
            where: { id: booking.ticketTypeId },
            data: { soldCount: { decrement: booking.quantity } },
          })
          for (const allocation of booking.lotAllocations) {
            await tx.eventTicketLot.update({
              where: { id: allocation.lotId },
              data: { remainingTickets: { increment: allocation.quantity } },
            })
          }
        }
        await recordPaymentLedger(tx, {
            transactionId: data.id,
            purpose: String(purpose),
            recordId,
            eventId,
            amount: receivedAmount,
            chargedAmount: optionalInteger(data.charged),
            netAmount: optionalInteger(data.net_amount),
            status: succeeded ? 'SUCCEEDED' : 'FAILED',
            payload: parsed as Prisma.InputJsonValue,
          })
        await tx.sasPayWebhookEvent.create({
          data: { providerTransactionId: data.id, eventType: event.data.event, payload: parsed as Prisma.InputJsonValue },
        })
        paymentApplied = true
      }, {
        // Un paiement peut recevoir plusieurs callbacks distincts en parallèle.
        // Serializable empêche deux transactions de valider le même enregistrement
        // (et de créer deux billets, deux notifications ou deux remboursements de stock).
        // En cas de conflit PostgreSQL, on renvoie 500 pour que SasPay réessaie.
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return reply.code(200).send({ ok: true, duplicate: true })
      }
      request.log.error({ err: error, providerTransactionId: data.id }, 'SasPay webhook processing failed')
      return reply.code(500).send({ ok: false })
    }
    for (const pending of orderNotifications) notify(pending.userId, pending.notification)
    try {
      if (succeeded && paymentApplied && purpose === 'STORE_ORDER_GROUP') {
        const group = await db.orderGroup.findUnique({
          where: { id: recordId },
          include: {
            client: { select: { email: true, firstName: true } },
            orders: {
              include: {
                items: true,
                store: { include: { owner: { select: { id: true, email: true, firstName: true } } } },
              },
            },
          },
        })
        if (group?.paymentStatus === 'PAID') {
          if (group.client?.email) {
            void sendPaymentReceiptEmail({
              to: group.client.email,
              firstName: group.client.firstName,
              amount: receivedAmount,
              transactionId: data.id,
              purpose: 'Commande en ligne',
              description: 'Commande ' + group.reference,
              chargedAmount: optionalInteger(data.charged),
            }).catch((error) => request.log.error({ err: error, orderGroupId: group.id }, 'Unable to send SasPay payment receipt'))
          }
          for (const order of group.orders) {
            void sendOrderEmail({
              to: order.store.owner.email,
              firstName: order.store.owner.firstName,
              storeName: order.store.name,
              orderNumber: order.orderNumber,
              totalCents: order.totalCents,
              clientName: order.snapshotClientName,
              items: order.items.map((item) => ({ title: item.snapshotTitle, quantity: item.quantity, lineTotalCents: item.lineTotalCents })),
            }).catch((error) => request.log.error({ err: error, orderId: order.id }, 'Unable to send paid order email'))
          }
        }
      }
      if (succeeded && paymentApplied && purpose === 'MERCHANT_SUBSCRIPTION') {
      const payment = await db.merchantSubscriptionPayment.findUnique({
        where: { id: recordId },
        include: { store: { include: { owner: { select: { email: true, firstName: true } } } } },
      })
      if (payment?.status === 'APPROVED' && payment.store.subscriptionExpiresAt) {
        void sendRenewalEmail({
          to: payment.store.owner.email,
          firstName: payment.store.owner.firstName,
          storeName: payment.store.name,
          amount: payment.amount,
          durationMonths: payment.durationMonths,
          expiresAt: payment.store.subscriptionExpiresAt,
        }).catch((error) => request.log.error({ err: error, paymentId: recordId }, 'Unable to send subscription renewal email'))
      }
    }
    if (succeeded && paymentApplied && purpose === 'EVENT_CREATION_FEE') {
      const event = await db.event.findUnique({ where: { id: recordId }, include: { createdBy: { select: { email: true, firstName: true } } } })
      if (event?.createdBy?.email) {
        void sendPaymentReceiptEmail({ to: event.createdBy.email, firstName: event.createdBy.firstName, amount: receivedAmount, transactionId: data.id, purpose: 'Frais de création d’événement', description: 'Création de l’événement « ' + event.title + ' »', chargedAmount: optionalInteger(data.charged) })
          .catch((error) => request.log.error({ err: error, eventId: event.id }, 'Unable to send SasPay payment receipt'))
      }
    }
    if (succeeded && paymentApplied && purpose === 'EVENT_TICKET_LOT') {
      const lot = await db.eventTicketLot.findUnique({ where: { id: recordId }, include: { event: { select: { title: true } }, representative: { select: { email: true, firstName: true } } } })
      if (lot?.representative?.email) {
        void sendPaymentReceiptEmail({ to: lot.representative.email, firstName: lot.representative.firstName, amount: receivedAmount, transactionId: data.id, purpose: 'Achat de lots de billets', description: lot.totalTickets + ' billets pour « ' + lot.event.title + ' »', chargedAmount: optionalInteger(data.charged) })
          .catch((error) => request.log.error({ err: error, lotId: lot.id }, 'Unable to send SasPay payment receipt'))
      }
    }
    if (succeeded && paymentApplied && purpose === 'EVENT_STAND_SALE') {
      const booking = await db.eventStandBooking.findUnique({ where: { id: recordId }, include: { event: { select: { title: true } }, standOffer: { select: { name: true } }, user: { select: { email: true, firstName: true } } } })
      if (booking?.user?.email) {
        void sendPaymentReceiptEmail({ to: booking.user.email, firstName: booking.user.firstName, amount: receivedAmount, transactionId: data.id, purpose: 'Réservation de stand', description: booking.standOffer.name + ' — événement « ' + booking.event.title + ' » (quantité : ' + booking.quantity + ')', chargedAmount: optionalInteger(data.charged) })
          .catch((error) => request.log.error({ err: error, bookingId: booking.id }, 'Unable to send SasPay payment receipt'))
      }
    }
    if (succeeded && paymentApplied && purpose === 'EVENT_TICKET_SALE') {
      const booking = await db.eventBooking.findUnique({
        where: { id: recordId },
        include: {
          event: { select: { title: true, startsAt: true, location: true } },
          ticketType: { select: { name: true } },
          user: { select: { email: true, firstName: true } },
        },
      })
      if (booking?.paymentStatus === 'PAID') {
        void sendTicketEmail({
          to: booking.user.email,
          firstName: booking.user.firstName,
          eventTitle: booking.event.title,
          eventStartsAt: booking.event.startsAt,
          location: booking.event.location,
          ticketType: booking.ticketType.name,
          quantity: booking.quantity,
          totalCents: booking.totalCents,
          bookingReference: booking.reference,
        }).catch((error) => request.log.error({ err: error, bookingId: recordId }, 'Unable to send ticket payment email'))
      }
    }
    } catch (error) {
      request.log.error({ err: error, providerTransactionId: data.id }, 'Payment committed but confirmation email lookup failed')
    }
    return reply.code(200).send({ ok: true })
  })
}
