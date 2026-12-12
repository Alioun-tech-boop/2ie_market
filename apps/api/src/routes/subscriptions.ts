import type { FastifyInstance } from 'fastify'
import { z } from 'zod/v3'
import { prisma } from '../lib/prisma'
import { HttpError } from '../lib/errors'
import { signedPrivateImageUrl } from '../lib/images'
import { authenticate } from '../middlewares/authenticate'
import { authorize } from '../middlewares/authorize'
import { publishNotification, toNotificationDto } from '../lib/notifications'
import { createSasPayCheckout } from '../lib/saspay'
import { config } from '../config'
import { sendSubscriptionRenewalEmail } from '../lib/transactionalEmails'

const idParam = z.object({ id: z.string().uuid() })
const MONTHLY_PRICE = 500
const ANNUAL_PRICE = 5500
const renewalSchema = z.object({ plan: z.enum(['MONTHLY', 'ANNUAL']).default('MONTHLY') }).strict()

function addSubscriptionDuration(from: Date, months: number): Date {
  const next = new Date(from)
  const day = next.getDate()
  next.setDate(1)
  next.setMonth(next.getMonth() + months)
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
  next.setDate(Math.min(day, lastDay))
  return next
}

export async function subscriptionRoutes(app: FastifyInstance) {
  const merchantGuard = { preHandler: [authenticate, authorize('MERCHANT')] }
  const adminGuard = { preHandler: [authenticate, authorize('ADMIN')] }

  app.get('/me/subscription', merchantGuard, async (request) => {
    const store = await prisma.store.findUnique({
      where: { ownerId: request.user!.id },
      select: { id: true, approvalStatus: true, subscriptionExpiresAt: true },
    })
    if (!store || store.approvalStatus !== 'APPROVED') {
      throw new HttpError(403, 'MERCHANT_NOT_APPROVED', 'Votre boutique doit être validée avant de gérer son abonnement.')
    }
    const pending = await prisma.merchantSubscriptionPayment.findFirst({
      where: { storeId: store.id, status: 'PENDING' },
      select: { id: true, submittedAt: true, checkoutUrl: true, amount: true, durationMonths: true },
      orderBy: { submittedAt: 'desc' },
    })
    return {
      amount: MONTHLY_PRICE,
      expiresAt: store.subscriptionExpiresAt?.toISOString() ?? null,
      pending: pending ? { submittedAt: pending.submittedAt.toISOString(), checkoutUrl: pending.checkoutUrl, amount: pending.amount, durationMonths: pending.durationMonths } : null,
      expired: !store.subscriptionExpiresAt || store.subscriptionExpiresAt <= new Date(),
    }
  })

  app.post('/me/subscription/renewal', merchantGuard, async (request, reply) => {
    const { plan } = renewalSchema.parse(request.body ?? {})
    const amount = plan === 'ANNUAL' ? ANNUAL_PRICE : MONTHLY_PRICE
    const durationMonths = plan === 'ANNUAL' ? 12 : 1
    const store = await prisma.store.findUnique({
      where: { ownerId: request.user!.id },
      include: { owner: { select: { firstName: true, lastName: true, email: true, phoneE164: true } } },
    })
    if (!store || store.approvalStatus !== 'APPROVED') {
      throw new HttpError(403, 'MERCHANT_NOT_APPROVED', 'Votre boutique doit être validée avant le renouvellement.')
    }
    const payment = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${store.id}, 0))) AS advisory_lock`
      const pending = await tx.merchantSubscriptionPayment.findFirst({
        where: { storeId: store.id, status: 'PENDING' },
        select: { id: true, submittedAt: true, checkoutUrl: true, amount: true, durationMonths: true },
        orderBy: { submittedAt: 'desc' },
      })
      if (pending) return { ...pending, reused: true }
      const created = await tx.merchantSubscriptionPayment.create({
        data: { storeId: store.id, amount, durationMonths },
        select: { id: true, submittedAt: true, checkoutUrl: true, amount: true, durationMonths: true },
      })
      return { ...created, reused: false }
    })
    if (payment.checkoutUrl) {
      return reply.code(200).send({ ok: true, reused: true, checkoutUrl: payment.checkoutUrl, submittedAt: payment.submittedAt.toISOString() })
    }
    if (payment.reused) {
      throw new HttpError(409, 'SUBSCRIPTION_CHECKOUT_UNCERTAIN', 'Une tentative précédente n’a pas encore été réconciliée. Évitez de créer un second paiement.')
    }
    let checkout: Awaited<ReturnType<typeof createSasPayCheckout>>
    try {
      checkout = await createSasPayCheckout({
        amount: payment.amount,
        description: `Renouvellement abonnement vendeur Studify (${durationMonths === 12 ? 'annuel' : 'mensuel'})`,
        customerName: `${store.owner.firstName} ${store.owner.lastName}`,
        customerEmail: store.owner.email,
        customerPhone: store.owner.phoneE164,
        returnUrl: `${config.frontendUrl}/profil?payment=subscription`,
        metadata: { purpose: 'MERCHANT_SUBSCRIPTION', record_id: payment.id },
      })
    } catch (error) {
      if (!(error instanceof HttpError && error.code === 'SASPAY_CHECKOUT_UNCERTAIN')) {
        await prisma.merchantSubscriptionPayment.updateMany({
          where: { id: payment.id, status: 'PENDING', saspaySessionId: null },
          data: { status: 'REJECTED', reviewNote: 'Création de la session SasPay impossible.', reviewedAt: new Date() },
        })
      }
      throw error
    }
    const updated = await prisma.merchantSubscriptionPayment.updateMany({
      where: { id: payment.id, status: 'PENDING', saspaySessionId: null },
      data: { saspaySessionId: checkout.sessionId, checkoutUrl: checkout.checkoutUrl },
    })
    if (updated.count !== 1) throw new HttpError(409, 'SUBSCRIPTION_CHECKOUT_RACE', 'La session de paiement a déjà été créée.')
    return reply.code(201).send({ ok: true, checkoutUrl: checkout.checkoutUrl, submittedAt: payment.submittedAt.toISOString() })
  })

  app.get('/admin/subscription-renewals', adminGuard, async () => {
    const payments = await prisma.merchantSubscriptionPayment.findMany({
      where: { status: 'PENDING', saspaySessionId: null },
      include: {
        store: {
          include: {
            owner: { select: { id: true, firstName: true, lastName: true, email: true, phoneE164: true, status: true } },
          },
        },
      },
      orderBy: { submittedAt: 'asc' },
    })
    const overdue = await prisma.store.findMany({
      where: { approvalStatus: 'APPROVED', subscriptionExpiresAt: { lte: new Date() } },
      include: { owner: { select: { id: true, firstName: true, lastName: true, email: true, phoneE164: true } } },
      orderBy: { subscriptionExpiresAt: 'asc' },
    })
    return {
      renewals: await Promise.all(payments.map(async (payment) => ({
        id: payment.id,
        amount: payment.amount,
        status: payment.status,
        submittedAt: payment.submittedAt.toISOString(),
        proofUrl: payment.proofPath ? await signedPrivateImageUrl(payment.proofPath) : null,
        store: {
          id: payment.store.id,
          name: payment.store.name,
          expiresAt: payment.store.subscriptionExpiresAt?.toISOString() ?? null,
          owner: payment.store.owner,
        },
      }))),
      overdue: overdue.map((store) => ({
        id: store.id,
        name: store.name,
        expiresAt: store.subscriptionExpiresAt!.toISOString(),
        owner: store.owner,
      })),
    }
  })

  app.patch('/admin/subscription-renewals/:id', { ...adminGuard, config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (request) => {
    const { id } = idParam.parse(request.params)
    const payload = z.object({
      decision: z.enum(['APPROVE', 'REJECT']),
      note: z.string().trim().max(500).optional().nullable(),
    }).strict().parse(request.body)
    if (payload.decision === 'REJECT' && !payload.note?.trim()) {
      throw new HttpError(400, 'REJECTION_NOTE_REQUIRED', 'Indiquez le motif du refus.')
    }
    const payment = await prisma.merchantSubscriptionPayment.findUnique({
      where: { id },
      include: { store: { include: { owner: true } } },
    })
    if (!payment) throw new HttpError(404, 'SUBSCRIPTION_PAYMENT_NOT_FOUND', 'Renouvellement introuvable.')
    if (payment.status !== 'PENDING' || payment.saspaySessionId) throw new HttpError(409, 'SUBSCRIPTION_PAYMENT_REVIEWED', 'Ce renouvellement est déjà traité ou géré par SasPay.')
    const approved = payload.decision === 'APPROVE'
    const now = new Date()
    const createdNotification = await prisma.$transaction(async (tx) => {
      // Un paiement ne peut être validé/refusé qu'une seule fois, même en cas
      // de clics concurrents de plusieurs administrateurs.
      const claimed = await tx.merchantSubscriptionPayment.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: approved ? 'APPROVED' : 'REJECTED', reviewNote: payload.note?.trim() || null, reviewedAt: now },
      })
      if (claimed.count !== 1) {
        throw new HttpError(409, 'SUBSCRIPTION_PAYMENT_REVIEWED', 'Ce renouvellement a déjà été traité.')
      }
      if (approved) {
        const currentStore = await tx.store.findUniqueOrThrow({
          where: { id: payment.storeId },
          select: { subscriptionExpiresAt: true, owner: { select: { status: true } } },
        })
        const base = currentStore.subscriptionExpiresAt && currentStore.subscriptionExpiresAt > now
          ? currentStore.subscriptionExpiresAt
          : now
        await tx.store.update({
          where: { id: payment.storeId },
          data: {
            subscriptionExpiresAt: addSubscriptionDuration(base, payment.durationMonths),
            lastSubscriptionReminderAt: null,
            isActive: currentStore.owner.status === 'ACTIVE',
          },
        })
      }
      const notification = await tx.notification.create({
        data: {
          userId: payment.store.ownerId,
          type: approved ? 'SUBSCRIPTION_PAYMENT_APPROVED' : 'SUBSCRIPTION_PAYMENT_REJECTED',
          payload: { storeId: payment.storeId, amount: payment.amount, note: payload.note?.trim() || '' },
        },
      })
      await tx.auditLog.create({
        data: {
          actorId: request.user!.id,
          action: approved ? 'MERCHANT_SUBSCRIPTION_APPROVED' : 'MERCHANT_SUBSCRIPTION_REJECTED',
          targetType: 'MerchantSubscriptionPayment',
          targetId: id,
          meta: { storeId: payment.storeId, amount: payment.amount, note: payload.note?.trim() || null },
        },
      })
      return notification
    })
    publishNotification(createdNotification.userId, toNotificationDto(createdNotification))
    if (approved) {
      void prisma.store.findUnique({ where: { id: payment.storeId }, select: { subscriptionExpiresAt: true } })
        .then((renewedStore) => renewedStore?.subscriptionExpiresAt
          ? sendSubscriptionRenewalEmail({
              to: payment.store.owner.email,
              firstName: payment.store.owner.firstName,
              storeName: payment.store.name,
              amount: payment.amount,
              durationMonths: payment.durationMonths,
              expiresAt: renewedStore.subscriptionExpiresAt,
            })
          : undefined)
        .catch((error) => request.log.error({ err: error, paymentId: id }, 'Unable to send subscription renewal email'))
    }
    return { ok: true, status: approved ? 'APPROVED' : 'REJECTED' }
  })
}
