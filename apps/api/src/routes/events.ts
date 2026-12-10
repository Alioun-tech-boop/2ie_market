import { createHash, randomBytes } from 'node:crypto'
import { hash as hashPassword, verify as verifyPassword } from '@node-rs/argon2'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod/v3'
import { authenticate } from '../middlewares/authenticate'
import { authorize } from '../middlewares/authorize'
import { HttpError } from '../lib/errors'
import { prisma } from '../lib/prisma'
import { verifyAccessToken } from '../lib/tokens'
import { createSasPayCheckout } from '../lib/saspay'
import { persistProviderSession } from '../lib/saspaySessionPersistence'
import { httpsUrlSchema } from '../lib/securityValidation'
import { config } from '../config'
import { storeOptimizedImage } from '../lib/images'
import { canManageEvent } from '../lib/eventAuthorization'

const idSchema = z.object({ id: z.string().uuid() })
const eventIdSchema = z.object({ eventId: z.string().uuid() })
const eventInput = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(10).max(10000),
  location: z.string().trim().min(2).max(240),
  coverUrl: httpsUrlSchema,
  payoutProvider: z.enum(['ORANGE_MONEY', 'MOOV_MONEY']),
  payoutPhone: z.string().trim().transform((value) => value.replace(/[ ().-]/g, '')).refine((value) => /^(?:[+]226)?[0-9]{8}$/.test(value), 'Saisissez un numéro burkinabè valide de 8 chiffres, avec ou sans indicatif +226.').transform((value) => `+226${value.replace(/^[+]226/, '')}`),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime().optional().nullable(),
  visibility: z.enum(['PUBLIC', 'ESTABLISHMENT']).default('ESTABLISHMENT'),
  status: z.enum(['DRAFT', 'PUBLISHED']).default('DRAFT'),
  standOffers: z.array(z.object({ name: z.string().trim().min(2).max(100), description: z.string().trim().max(500).optional().nullable(), priceCents: z.number().int().min(1).max(100000000), quota: z.number().int().min(1).max(10000) }).strict()).max(20).default([]),
  ticketTypes: z.array(z.object({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(500).optional().nullable(),
    priceCents: z.number().int().min(0).max(100000000).default(0),
    quota: z.number().int().min(1).max(100000).default(100),
  }).strict()).min(1).max(10),
}).strict()
const bookingInput = z.object({
  ticketTypeId: z.string().uuid(),
  quantity: z.number().int().min(1).max(10),
}).strict()
const scanInput = z.object({ token: z.string().min(4).max(256) }).strict()
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const sessionRateLimit = (max: number, timeWindow: string) => ({
  config: {
    rateLimit: {
      max,
      timeWindow,
      keyGenerator: (request: { cookies: { refresh_token?: string }; ip: string }) =>
        request.cookies.refresh_token ? 'session:' + digest(request.cookies.refresh_token) : request.ip,
    },
  },
})
const shortRef = (prefix: string) => `${prefix}-${randomBytes(8).toString('hex').toUpperCase()}`
// Ne jamais exposer les identifiants de session ou de transaction du prestataire
// dans les réponses de consultation publique des événements.
function toPublicEvent<T extends { creationFeeSasPaySessionId?: string | null; creationFeeProviderTransactionId?: string | null; createdById?: string }>(event: T) {
  const {
    creationFeeSasPaySessionId: _sessionId,
    creationFeeProviderTransactionId: _providerTransactionId,
    createdById: _creatorId,
    ...safeEvent
  } = event
  return safeEvent
}

const eventInclude = {
  establishment: { select: { id: true, name: true, acronym: true } },
  ticketTypes: { where: { isActive: true }, orderBy: { priceCents: 'asc' as const } },
  standOffers: { where: { isActive: true }, orderBy: { priceCents: 'asc' as const } },
  _count: { select: { bookings: true } },
}

async function optionalUserId(request: Parameters<typeof authenticate>[0]) {
  const token = request.cookies.access_token
  if (!token) return null
  try { return verifyAccessToken(token) } catch { return null }
}

async function canViewEvent(event: { visibility: 'PUBLIC' | 'ESTABLISHMENT'; establishmentId: string | null }, userId: string | null) {
  if (event.visibility === 'PUBLIC') return true
  if (!userId || !event.establishmentId) return false
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { establishmentId: true, status: true } })
  return user?.status === 'ACTIVE' && user.establishmentId === event.establishmentId
}

async function representativeFor(userId: string) {
  const establishment = await prisma.establishment.findFirst({
    where: { representativeUserId: userId, isActive: true, users: { some: { id: userId, status: 'ACTIVE' } } },
    select: { id: true, name: true },
  })
  if (establishment) return establishment
  const independent = await prisma.user.findFirst({
    where: { id: userId, status: 'ACTIVE', isStudent: false, establishmentId: null, isGlobalEventRepresentative: true },
    select: { id: true },
  })
  return independent ? { id: null, name: 'Représentant indépendant' } : null
}

export async function eventRoutes(app: FastifyInstance) {
  app.get('/me/event-representation', { preHandler: authenticate }, async (request) => {
    const establishment = await representativeFor(request.user!.id)
    return { establishment }
  })

  // Public events are visible to everyone; school-only events require membership.
  app.get('/events', async (request) => {
    const userId = await optionalUserId(request)
    const user = userId ? await prisma.user.findUnique({ where: { id: userId }, select: { establishmentId: true, status: true } }) : null
    const events = await prisma.event.findMany({
      where: {
        status: 'PUBLISHED',
        startsAt: { gte: new Date() },
        AND: [{
          OR: [
            { endsAt: null },
            { endsAt: { gte: new Date() } },
          ],
        }],
        coverUrl: { not: null },
        OR: [
          { visibility: 'PUBLIC' },
          ...(user?.status === 'ACTIVE' && user.establishmentId ? [{ visibility: 'ESTABLISHMENT' as const, establishmentId: user.establishmentId }] : []),
        ],
      },
      include: eventInclude,
      orderBy: { startsAt: 'asc' },
      take: 100,
    })
    return { events: events.map(toPublicEvent) }
  })

  app.get('/events/:id', async (request) => {
    const { id } = idSchema.parse(request.params)
    const event = await prisma.event.findUnique({ where: { id }, include: eventInclude })
    if (!event || event.status === 'CANCELLED') throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    if (event.status !== 'PUBLISHED') {
      const userId = await optionalUserId(request)
      const rep = userId ? await representativeFor(userId) : null
      if (!userId || !canManageEvent(userId, rep, event)) throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    } else if (!(await canViewEvent(event, await optionalUserId(request)))) {
      throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    }
    return { event: toPublicEvent(event) }
  })

  app.post('/events/poster', { preHandler: authenticate, ...sessionRateLimit(8, '1 hour') }, async (request, reply) => {
    const establishment = await representativeFor(request.user!.id)
    if (!establishment) throw new HttpError(403, 'EVENT_REPRESENTATIVE_REQUIRED', 'Seul le représentant désigné de votre établissement peut gérer les événements.')
    const file = await request.file()
    if (!file || file.fieldname !== 'poster') throw new HttpError(400, 'EVENT_POSTER_REQUIRED', 'Sélectionnez une affiche.')
    const image = await storeOptimizedImage(await file.toBuffer(), file.mimetype)
    return reply.code(201).send({ coverUrl: image.url, width: image.width, height: image.height })
  })

  app.post('/events', { preHandler: authenticate, ...sessionRateLimit(5, '1 hour') }, async (request, reply) => {
    const payload = eventInput.parse(request.body)
    const establishment = await representativeFor(request.user!.id)
    if (!establishment) throw new HttpError(403, 'EVENT_REPRESENTATIVE_REQUIRED', 'Seul le représentant désigné de votre établissement peut gérer les événements.')
    const startsAt = new Date(payload.startsAt)
    if (startsAt <= new Date()) {
      throw new HttpError(400, 'EVENT_START_MUST_BE_FUTURE', 'La date de début doit être ultérieure à maintenant.')
    }
    if (payload.endsAt && new Date(payload.endsAt) <= startsAt) {
      throw new HttpError(400, 'INVALID_EVENT_DATES', 'La date de fin doit être postérieure à la date de début.')
    }
    const slug = `${payload.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 150)}-${randomBytes(3).toString('hex')}`
    const event = await prisma.event.create({
      data: {
        establishmentId: establishment.id,
        createdById: request.user!.id,
        title: payload.title,
        slug,
        description: payload.description,
        location: payload.location,
        coverUrl: payload.coverUrl,
        payoutAccount: { create: { provider: payload.payoutProvider, phone: payload.payoutPhone } },
        startsAt: new Date(payload.startsAt),
        endsAt: payload.endsAt ? new Date(payload.endsAt) : null,
        visibility: establishment.id ? payload.visibility : 'PUBLIC',
        status: 'DRAFT',
        creationFeeStatus: 'INITIATING',
        ticketTypes: { create: payload.ticketTypes },
        standOffers: { create: payload.standOffers },
      },
      include: eventInclude,
    })
    const buyer = await prisma.user.findUniqueOrThrow({
      where: { id: request.user!.id },
      select: { firstName: true, lastName: true, email: true, phoneE164: true },
    })
    let providerSessionCreated = false
    try {
      const checkout = await createSasPayCheckout({
        amount: 1000,
        description: `Studify — Frais de création de l’événement ${event.title}`,
        customerName: `${buyer.firstName} ${buyer.lastName}`,
        customerEmail: buyer.email,
        customerPhone: buyer.phoneE164,
        returnUrl: `${config.frontendUrl}/evenements/${event.id}?payment=event-creation`,
        metadata: { purpose: 'EVENT_CREATION_FEE', record_id: event.id, event_id: event.id },
      })
      providerSessionCreated = true
      // Le webhook peut arriver avant la fin de cette requête HTTP. Ne jamais
      // écraser un paiement déjà confirmé par un retour tardif de création de session.
      await persistProviderSession(() => prisma.event.updateMany({
        where: { id: event.id, creationFeeStatus: 'INITIATING' },
        data: { creationFeeStatus: 'PENDING', creationFeeSasPaySessionId: checkout.sessionId },
      }))
      const updated = await prisma.event.findUniqueOrThrow({ where: { id: event.id }, include: eventInclude })
      return reply.code(201).send({ event: updated, checkoutUrl: checkout.checkoutUrl, creationFee: 1000 })
    } catch (error) {
      if (!providerSessionCreated && !(error instanceof HttpError && error.code === 'SASPAY_CHECKOUT_UNCERTAIN')) {
        await prisma.event.updateMany({ where: { id: event.id, creationFeeStatus: 'INITIATING' }, data: { creationFeeStatus: 'FAILED' } })
      }
      throw error
    }
  })

  app.post('/events/:id/creation-fee/checkout', { preHandler: authenticate, ...sessionRateLimit(3, '1 hour') }, async (request, reply) => {
    const { id } = idSchema.parse(request.params)
    const rep = await representativeFor(request.user!.id)
    const event = await prisma.event.findUnique({ where: { id }, select: { id: true, title: true, establishmentId: true, createdById: true, status: true, creationFeeStatus: true } })
    if (!event || !canManageEvent(request.user!.id, rep, event)) throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    if (event.status !== 'DRAFT' || event.creationFeeStatus === 'PAID') throw new HttpError(409, 'EVENT_CREATION_FEE_NOT_REQUIRED', 'Les frais de création sont déjà réglés ou l’événement est publié.')
    const started = await prisma.event.updateMany({
      where: { id, creationFeeStatus: { in: ['FAILED', 'UNPAID'] } },
      data: { creationFeeStatus: 'INITIATING', creationFeeSasPaySessionId: null, creationFeeProviderTransactionId: null },
    })
    if (started.count !== 1) throw new HttpError(409, 'EVENT_CREATION_PAYMENT_PENDING', 'Un paiement est déjà en cours ou doit être réconcilié. Ne relancez pas le paiement.')
    const buyer = await prisma.user.findUniqueOrThrow({ where: { id: request.user!.id }, select: { firstName: true, lastName: true, email: true, phoneE164: true } })
    let providerSessionCreated = false
    try {
      const checkout = await createSasPayCheckout({
        amount: 1000,
        description: `Studify — Frais de création de l’événement ${event.title}`,
        customerName: `${buyer.firstName} ${buyer.lastName}`,
        customerEmail: buyer.email,
        customerPhone: buyer.phoneE164,
        returnUrl: `${config.frontendUrl}/evenements/${event.id}?payment=event-creation`,
        metadata: { purpose: 'EVENT_CREATION_FEE', record_id: event.id, event_id: event.id },
      })
      providerSessionCreated = true
      await persistProviderSession(() => prisma.event.updateMany({
        where: { id, creationFeeStatus: 'INITIATING' },
        data: { creationFeeStatus: 'PENDING', creationFeeSasPaySessionId: checkout.sessionId },
      }))
      return reply.code(201).send({ checkoutUrl: checkout.checkoutUrl, creationFee: 1000 })
    } catch (error) {
      if (!providerSessionCreated && !(error instanceof HttpError && error.code === 'SASPAY_CHECKOUT_UNCERTAIN')) {
        await prisma.event.updateMany({ where: { id, creationFeeStatus: 'INITIATING' }, data: { creationFeeStatus: 'FAILED' } })
      }
      throw error
    }
  })

  app.patch('/events/:id', { preHandler: authenticate }, async (request) => {
    const { id } = idSchema.parse(request.params)
    const payload = eventInput.partial().omit({ ticketTypes: true, status: true }).strict().parse(request.body)
    const existing = await prisma.event.findUnique({
      where: { id },
      select: { establishmentId: true, createdById: true, startsAt: true, endsAt: true, payoutAccount: { select: { provider: true, phone: true } } },
    })
    const rep = await representativeFor(request.user!.id)
    if (!existing || !canManageEvent(request.user!.id, rep, existing)) throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    const nextStartsAt = payload.startsAt ? new Date(payload.startsAt) : existing.startsAt
    const nextEndsAt = payload.endsAt !== undefined ? (payload.endsAt ? new Date(payload.endsAt) : null) : existing.endsAt
    if (payload.startsAt !== undefined && nextStartsAt <= new Date()) {
      throw new HttpError(400, 'EVENT_START_MUST_BE_FUTURE', 'La date de début doit être ultérieure à maintenant.')
    }
    if (nextEndsAt && nextEndsAt <= nextStartsAt) {
      throw new HttpError(400, 'INVALID_EVENT_DATES', 'La date de fin doit être postérieure à la date de début.')
    }
    const { standOffers, payoutProvider, payoutPhone, ...eventFields } = payload
    const updatedEvent = await prisma.$transaction(async (tx) => {
      const updated = await tx.event.update({
        where: { id },
        data: {
          ...eventFields,
          ...(rep?.id === null ? { visibility: 'PUBLIC' as const } : {}),
          ...(standOffers !== undefined ? {
            standOffers: {
              updateMany: { where: { isActive: true }, data: { isActive: false } },
              create: standOffers,
            },
          } : {}),
          ...(eventFields.startsAt ? { startsAt: new Date(eventFields.startsAt) } : {}),
          ...(eventFields.endsAt !== undefined ? { endsAt: eventFields.endsAt ? new Date(eventFields.endsAt) : null } : {}),
        },
        include: eventInclude,
      })
      if (payoutProvider !== undefined || payoutPhone !== undefined) {
        const current = existing.payoutAccount
        const provider = payoutProvider ?? current?.provider
        const phone = payoutPhone ?? current?.phone
        if (!provider || !phone) {
          throw new HttpError(400, 'EVENT_PAYOUT_ACCOUNT_INCOMPLETE', 'Renseignez le moyen de réception et le numéro de paiement.')
        }
        await tx.eventPayoutAccount.upsert({
          where: { eventId: id },
          create: { eventId: id, provider, phone },
          update: { provider, phone },
        })
        await tx.auditLog.create({
          data: {
            actorId: request.user!.id,
            action: 'EVENT_PAYOUT_ACCOUNT_UPDATED',
            targetType: 'Event',
            targetId: id,
            meta: { provider, phoneLast4: phone.slice(-4) },
          },
        })
      }
      return updated
    })
    return { event: updatedEvent }
  })

  app.get('/events/:id/ticket-stock', { preHandler: authenticate }, async (request) => {
    const { id } = idSchema.parse(request.params)
    const rep = await representativeFor(request.user!.id)
    const event = await prisma.event.findUnique({ where: { id }, select: { id: true, establishmentId: true, createdById: true } })
    if (!event || !canManageEvent(request.user!.id, rep, event)) throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    const [lots, totals] = await Promise.all([
      prisma.eventTicketLot.findMany({
        where: { eventId: id, representativeUserId: request.user!.id },
        select: { id: true, lotCount: true, totalTickets: true, remainingTickets: true, soldTickets: true, purchaseAmount: true, status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.eventTicketLot.aggregate({
        where: { eventId: id, representativeUserId: request.user!.id, status: 'PAID' },
        _sum: { totalTickets: true, remainingTickets: true, soldTickets: true },
      }),
    ])
    return {
      pricePerLot: 100,
      ticketsPerLot: 200,
      totals: {
        purchased: totals._sum.totalTickets ?? 0,
        available: totals._sum.remainingTickets ?? 0,
        sold: totals._sum.soldTickets ?? 0,
      },
      lots,
    }
  })

  app.post('/events/:eventId/ticket-lots/checkout', { preHandler: authenticate, ...sessionRateLimit(5, '1 hour') }, async (request, reply) => {
    const { eventId } = eventIdSchema.parse(request.params)
    const payload = z.object({ lotCount: z.number().int().min(1).max(500) }).strict().parse(request.body)
    const rep = await representativeFor(request.user!.id)
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, title: true, establishmentId: true, createdById: true, startsAt: true },
    })
    if (!event || !canManageEvent(request.user!.id, rep, event)) throw new HttpError(403, 'EVENT_REPRESENTATIVE_REQUIRED', 'Seul le représentant de l’établissement peut acheter des lots.')
    if (event.startsAt <= new Date()) throw new HttpError(409, 'EVENT_ALREADY_STARTED', 'La vente de tickets est fermée.')
    const lot = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${eventId}, 0))`
      const pending = await tx.eventTicketLot.findFirst({
        where: { eventId, representativeUserId: request.user!.id, status: { in: ['INITIATING', 'PENDING'] } },
        orderBy: { createdAt: 'desc' },
      })
      if (pending) return { lot: pending, reused: true }
      const created = await tx.eventTicketLot.create({
        data: {
          eventId,
          representativeUserId: request.user!.id,
          lotCount: payload.lotCount,
          totalTickets: payload.lotCount * 200,
          purchaseAmount: payload.lotCount * 100,
          status: 'INITIATING',
        },
      })
      return { lot: created, reused: false }
    })
    if (lot.lot.status === 'PENDING' && lot.lot.checkoutUrl) {
      return reply.code(200).send({ ok: true, reused: true, checkoutUrl: lot.lot.checkoutUrl, lot: { id: lot.lot.id, lotCount: lot.lot.lotCount, totalTickets: lot.lot.totalTickets, purchaseAmount: lot.lot.purchaseAmount } })
    }
    if (lot.reused) throw new HttpError(409, 'TICKET_LOT_CHECKOUT_UNCERTAIN', 'Un achat de lots est déjà en cours ou doit être réconcilié. Ne relancez pas le paiement.')
    const buyer = await prisma.user.findUniqueOrThrow({
      where: { id: request.user!.id },
      select: { firstName: true, lastName: true, email: true, phoneE164: true },
    })
    let checkout: Awaited<ReturnType<typeof createSasPayCheckout>>
    try {
      checkout = await createSasPayCheckout({
        amount: lot.lot.purchaseAmount,
        description: `Studify — ${lot.lot.totalTickets} tickets pour ${event.title}`,
        customerName: `${buyer.firstName} ${buyer.lastName}`,
        customerEmail: buyer.email,
        customerPhone: buyer.phoneE164,
        returnUrl: `${config.frontendUrl}/evenements/${eventId}?payment=ticket-lots`,
        metadata: { purpose: 'EVENT_TICKET_LOT', record_id: lot.lot.id, event_id: eventId },
      })
    } catch (error) {
      if (!(error instanceof HttpError && error.code === 'SASPAY_CHECKOUT_UNCERTAIN')) {
        await prisma.eventTicketLot.updateMany({ where: { id: lot.lot.id, status: 'INITIATING' }, data: { status: 'FAILED' } })
      }
      throw error
    }
    const persisted = await persistProviderSession(() => prisma.eventTicketLot.updateMany({
      where: { id: lot.lot.id, status: 'INITIATING' },
      data: { status: 'PENDING', saspaySessionId: checkout.sessionId, checkoutUrl: checkout.checkoutUrl },
    }))
    if (persisted.count !== 1) {
      const latest = await prisma.eventTicketLot.findUnique({ where: { id: lot.lot.id }, select: { status: true } })
      if (latest?.status !== 'PAID') throw new HttpError(409, 'TICKET_LOT_STATE_CHANGED', 'Le statut de cet achat a changé. Actualisez la page.')
    }
    return reply.code(201).send({
      ok: true,
      checkoutUrl: checkout.checkoutUrl,
      lot: { id: lot.lot.id, lotCount: lot.lot.lotCount, totalTickets: lot.lot.totalTickets, purchaseAmount: lot.lot.purchaseAmount },
    })
  })


  app.post('/events/:eventId/stands/:offerId/checkout', { preHandler: authenticate, ...sessionRateLimit(5, '1 hour') }, async (request, reply) => {
    const params = z.object({ eventId: z.string().uuid(), offerId: z.string().uuid() }).parse(request.params)
    const payload = z.object({ quantity: z.number().int().min(1).max(10) }).strict().parse(request.body)
    const offer = await prisma.eventStandOffer.findUnique({
      where: { id: params.offerId },
      include: { event: { select: { id: true, title: true, status: true, startsAt: true, visibility: true, establishmentId: true } } },
    })
    if (!offer || offer.eventId !== params.eventId || !offer.isActive || offer.event.status !== 'PUBLISHED') throw new HttpError(404, 'EVENT_STAND_NOT_FOUND', 'Offre de stand introuvable.')
    if (!(await canViewEvent(offer.event, request.user!.id))) throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    if (offer.event.startsAt <= new Date()) throw new HttpError(409, 'EVENT_ALREADY_STARTED', 'La réservation des stands est fermée.')
    const buyer = await prisma.user.findUniqueOrThrow({ where: { id: request.user!.id }, select: { firstName: true, lastName: true, email: true, phoneE164: true } })
    const reservation = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${offer.id + ':' + request.user!.id}, 0))`
      const pending = await tx.eventStandBooking.findFirst({
        where: { standOfferId: offer.id, userId: request.user!.id, paymentStatus: 'PENDING' },
        orderBy: { createdAt: 'desc' },
      })
      if (pending) {
        if (pending.checkoutUrl) return { booking: pending, reused: true }
        throw new HttpError(409, 'STAND_PAYMENT_PENDING', 'Une réservation de stand est déjà en cours de paiement. Vérifiez vos réservations avant de recommencer.')
      }
      const capacity = await tx.eventStandOffer.updateMany({
        where: { id: offer.id, isActive: true, soldCount: { lte: offer.quota - payload.quantity } },
        data: { soldCount: { increment: payload.quantity } },
      })
      if (capacity.count !== 1) throw new HttpError(409, 'EVENT_STAND_QUOTA_EXCEEDED', 'Il ne reste pas assez de stands.')
      const created = await tx.eventStandBooking.create({
        data: { reference: shortRef('STD'), eventId: offer.eventId, standOfferId: offer.id, userId: request.user!.id, quantity: payload.quantity, totalCents: offer.priceCents * payload.quantity },
      })
      return { booking: created, reused: false }
    })
    const booking = reservation.booking
    if (reservation.reused) {
      return reply.code(200).send({ booking: { id: booking.id, reference: booking.reference, quantity: booking.quantity, totalCents: booking.totalCents }, checkoutUrl: booking.checkoutUrl })
    }
    let providerSessionCreated = false
    try {
      const checkout = await createSasPayCheckout({
        amount: booking.totalCents, description: `Studify — ${payload.quantity} stand(s) pour ${offer.event.title}`,
        customerName: `${buyer.firstName} ${buyer.lastName}`, customerEmail: buyer.email, customerPhone: buyer.phoneE164,
        returnUrl: `${config.frontendUrl}/evenements/${params.eventId}?payment=stand`,
        metadata: { purpose: 'EVENT_STAND_SALE', record_id: booking.id, event_id: params.eventId },
      })
      providerSessionCreated = true
      const saved = await persistProviderSession(() => prisma.eventStandBooking.update({ where: { id: booking.id }, data: { saspaySessionId: checkout.sessionId, checkoutUrl: checkout.checkoutUrl } }))
      return reply.code(201).send({ booking: { id: saved.id, reference: saved.reference, quantity: saved.quantity, totalCents: saved.totalCents }, checkoutUrl: checkout.checkoutUrl })
    } catch (error) {
      if (!providerSessionCreated && !(error instanceof HttpError && error.code === 'SASPAY_CHECKOUT_UNCERTAIN')) {
        await prisma.$transaction(async (tx) => {
          const failed = await tx.eventStandBooking.updateMany({ where: { id: booking.id, paymentStatus: 'PENDING' }, data: { paymentStatus: 'FAILED' } })
          if (failed.count === 1) await tx.eventStandOffer.update({ where: { id: offer.id }, data: { soldCount: { decrement: booking.quantity } } })
        })
      }
      throw error
    }
  })

  app.post('/events/:eventId/bookings', { preHandler: authenticate, ...sessionRateLimit(10, '1 hour') }, async (request, reply) => {
    const { eventId } = eventIdSchema.parse(request.params)
    const payload = bookingInput.parse(request.body)
    const type = await prisma.eventTicketType.findUnique({
      where: { id: payload.ticketTypeId },
      include: { event: { select: { id: true, title: true, status: true, visibility: true, establishmentId: true, startsAt: true } } },
    })
    if (!type || type.eventId !== eventId || !type.isActive || type.event.status !== 'PUBLISHED') {
      throw new HttpError(404, 'TICKET_TYPE_NOT_FOUND', 'Catégorie de billet introuvable.')
    }
    if (!(await canViewEvent(type.event, request.user!.id))) throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    if (type.event.startsAt <= new Date()) throw new HttpError(409, 'EVENT_ALREADY_STARTED', 'La réservation est fermée.')

    if (type.priceCents === 0) {
      const tokens = Array.from({ length: payload.quantity }, () => randomBytes(16).toString('hex').toUpperCase())
      const booking = await prisma.$transaction(async (tx) => {
        const capacity = await tx.eventTicketType.updateMany({
          where: { id: type.id, isActive: true, soldCount: { lte: type.quota - payload.quantity } },
          data: { soldCount: { increment: payload.quantity } },
        })
        if (capacity.count !== 1) throw new HttpError(409, 'TICKET_QUOTA_EXCEEDED', 'Le nombre de billets disponibles est insuffisant.')
        return tx.eventBooking.create({
          data: {
            reference: shortRef('STU'),
            eventId,
            ticketTypeId: type.id,
            userId: request.user!.id,
            quantity: payload.quantity,
            unitPriceCents: 0,
            totalCents: 0,
            paymentStatus: 'FREE_CONFIRMED',
            tickets: { create: tokens.map((token) => ({ reference: token, qrTokenHash: digest(token) })) },
          },
          include: { tickets: true, event: { select: { title: true, startsAt: true, location: true } }, ticketType: { select: { name: true } } },
        })
      })
      return reply.code(201).send({
        booking: {
          id: booking.id,
          reference: booking.reference,
          paymentStatus: booking.paymentStatus,
          quantity: booking.quantity,
          qrPayload: `studify-booking:${booking.reference}`,
          tickets: booking.tickets.map((ticket, index) => ({
            id: ticket.id, reference: ticket.reference, status: ticket.status,
            qrToken: tokens[index], qrPayload: `studify-ticket:${tokens[index]}`,
            issuedAt: ticket.issuedAt.toISOString(),
          })),
          event: booking.event,
          ticketType: booking.ticketType,
        },
      })
    }

    const buyer = await prisma.user.findUniqueOrThrow({
      where: { id: request.user!.id },
      select: { firstName: true, lastName: true, email: true, phoneE164: true },
    })
    const reservation = await prisma.$transaction(async (tx) => {
      // Sérialise les réservations d'un même utilisateur pour une catégorie.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${type.id + ':' + request.user!.id}, 0))`
      const existing = await tx.eventBooking.findFirst({
        where: { userId: request.user!.id, ticketTypeId: type.id, paymentStatus: 'PENDING' },
        orderBy: { createdAt: 'desc' },
      })
      if (existing) {
        if (existing.checkoutUrl) return { booking: existing, reused: true }
        throw new HttpError(409, 'TICKET_PAYMENT_PENDING', 'Un paiement de billet est déjà en cours. Vérifiez vos réservations avant de recommencer.')
      }
      const capacity = await tx.eventTicketType.updateMany({
        where: { id: type.id, isActive: true, soldCount: { lte: type.quota - payload.quantity } },
        data: { soldCount: { increment: payload.quantity } },
      })
      if (capacity.count !== 1) throw new HttpError(409, 'TICKET_QUOTA_EXCEEDED', 'Le nombre de billets disponibles est insuffisant.')

      const lots = await tx.$queryRaw<Array<{ id: string; remaining_tickets: number }>>`
        SELECT id, remaining_tickets
        FROM event_ticket_lots
        WHERE event_id = ${eventId}::uuid
          AND status = 'PAID'::"EventTicketLotStatus"
          AND remaining_tickets > 0
        ORDER BY created_at ASC
        FOR UPDATE
      `
      const available = lots.reduce((sum, item) => sum + item.remaining_tickets, 0)
      if (available < payload.quantity) throw new HttpError(409, 'TICKET_STOCK_INSUFFICIENT', 'Le représentant doit acheter des lots de tickets avant cette vente.')

      const created = await tx.eventBooking.create({
        data: {
          reference: shortRef('STU'),
          eventId,
          ticketTypeId: type.id,
          userId: request.user!.id,
          quantity: payload.quantity,
          unitPriceCents: type.priceCents,
          totalCents: type.priceCents * payload.quantity,
          paymentStatus: 'PENDING',
        },
      })
      let toAllocate = payload.quantity
      for (const lot of lots) {
        if (toAllocate === 0) break
        const quantity = Math.min(toAllocate, lot.remaining_tickets)
        const updated = await tx.eventTicketLot.updateMany({
          where: { id: lot.id, status: 'PAID', remainingTickets: { gte: quantity } },
          data: { remainingTickets: { decrement: quantity } },
        })
        if (updated.count !== 1) throw new HttpError(409, 'TICKET_STOCK_CHANGED', 'Le stock de tickets vient de changer. Réessayez.')
        await tx.eventTicketLotAllocation.create({ data: { lotId: lot.id, bookingId: created.id, quantity } })
        toAllocate -= quantity
      }
      return { booking: created, reused: false }
    })
    const booking = reservation.booking
    if (reservation.reused && booking.checkoutUrl) {
      return reply.code(200).send({ booking: { id: booking.id, reference: booking.reference, paymentStatus: booking.paymentStatus, tickets: [] }, checkoutUrl: booking.checkoutUrl })
    }

    let providerSessionCreated = false
    try {
      const checkout = await createSasPayCheckout({
        amount: booking.totalCents,
        description: `Studify — ${payload.quantity} billet(s) pour ${type.event.title}`,
        customerName: `${buyer.firstName} ${buyer.lastName}`,
        customerEmail: buyer.email,
        customerPhone: buyer.phoneE164,
        returnUrl: `${config.frontendUrl}/evenements/${eventId}?payment=tickets`,
        metadata: { purpose: 'EVENT_TICKET_SALE', record_id: booking.id, event_id: eventId },
      })
      providerSessionCreated = true
      await persistProviderSession(() => prisma.eventBooking.update({
        where: { id: booking.id },
        data: { saspaySessionId: checkout.sessionId, checkoutUrl: checkout.checkoutUrl },
      }))
      return reply.code(201).send({
        booking: { id: booking.id, reference: booking.reference, paymentStatus: booking.paymentStatus, tickets: [] },
        checkoutUrl: checkout.checkoutUrl,
      })
    } catch (error) {
      if (!providerSessionCreated && !(error instanceof HttpError && error.code === 'SASPAY_CHECKOUT_UNCERTAIN')) {
        await prisma.$transaction(async (tx) => {
          const cancelled = await tx.eventBooking.updateMany({ where: { id: booking.id, paymentStatus: 'PENDING' }, data: { paymentStatus: 'CANCELLED' } })
          if (cancelled.count !== 1) return
          await tx.eventTicketType.update({ where: { id: type.id }, data: { soldCount: { decrement: payload.quantity } } })
          const allocations = await tx.eventTicketLotAllocation.findMany({ where: { bookingId: booking.id } })
          for (const allocation of allocations) {
            await tx.eventTicketLot.update({ where: { id: allocation.lotId }, data: { remainingTickets: { increment: allocation.quantity } } })
          }
        })
      }
      throw error
    }
  })

  app.get('/me/event-stands', { preHandler: authenticate }, async (request) => {
    const bookings = await prisma.eventStandBooking.findMany({
      where: { userId: request.user!.id },
      include: {
        event: { select: { id: true, title: true, coverUrl: true, startsAt: true, location: true, establishment: { select: { name: true, acronym: true } } } },
        standOffer: { select: { name: true, description: true, priceCents: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return { bookings }
  })

  app.get('/me/event-tickets', { preHandler: authenticate }, async (request) => {
    const bookings = await prisma.eventBooking.findMany({
      where: { userId: request.user!.id },
      include: {
        event: { select: { id: true, title: true, description: true, coverUrl: true, startsAt: true, endsAt: true, location: true, status: true, establishment: { select: { name: true, acronym: true } } } },
        ticketType: { select: { name: true, priceCents: true } },
        tickets: { select: { id: true, reference: true, status: true, issuedAt: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return { bookings: bookings.map((booking) => ({ ...booking, tickets: booking.tickets.map((ticket) => ({ ...ticket, qrPayload: `studify-ticket:${ticket.reference}` })) })) }
  })

  app.get('/events/:id/scanner-access', { preHandler: authenticate }, async (request) => {
    const { id } = idSchema.parse(request.params)
    const rep = await representativeFor(request.user!.id)
    const event = await prisma.event.findUnique({ where: { id }, select: { id: true, establishmentId: true, createdById: true } })
    if (!event || !canManageEvent(request.user!.id, rep, event)) throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    const paidLots = await prisma.eventTicketLot.count({ where: { eventId: id, representativeUserId: request.user!.id, status: 'PAID' } })
    const access = await prisma.eventScannerAccess.findUnique({ where: { eventId_representativeUserId: { eventId: id, representativeUserId: request.user!.id } }, select: { id: true, expiresAt: true, revokedAt: true } })
    return { eligible: paidLots > 0, active: Boolean(access && !access.revokedAt && access.expiresAt > new Date()), expiresAt: access?.expiresAt ?? null }
  })

  app.post('/events/:id/scanner-access/regenerate', { preHandler: authenticate, ...sessionRateLimit(5, '1 hour') }, async (request) => {
    const { id } = idSchema.parse(request.params)
    const rep = await representativeFor(request.user!.id)
    const event = await prisma.event.findUnique({ where: { id }, select: { id: true, title: true, establishmentId: true, createdById: true, startsAt: true, endsAt: true } })
    if (!event || !canManageEvent(request.user!.id, rep, event)) throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    const paidLots = await prisma.eventTicketLot.count({ where: { eventId: id, representativeUserId: request.user!.id, status: 'PAID' } })
    if (!paidLots) throw new HttpError(403, 'TICKET_LOT_PAYMENT_REQUIRED', 'Achetez au moins un lot de tickets avant de créer l’accès des collaborateurs.')
    const accessToken = randomBytes(32).toString('hex')
    const password = randomBytes(10).toString('hex').toUpperCase()
    const passwordHash = await hashPassword(password)
    const expiresAt = event.endsAt
      ? new Date(event.endsAt.getTime() + 12 * 60 * 60 * 1000)
      : new Date(event.startsAt.getTime() + 36 * 60 * 60 * 1000)
    await prisma.eventScannerAccess.upsert({
      where: { eventId_representativeUserId: { eventId: id, representativeUserId: request.user!.id } },
      create: { eventId: id, representativeUserId: request.user!.id, tokenHash: digest(accessToken), passwordHash, expiresAt },
      update: { tokenHash: digest(accessToken), passwordHash, expiresAt, revokedAt: null },
    })
    return { url: `${config.frontendUrl}/evenements/scanner/${accessToken}`, password, expiresAt, eventTitle: event.title }
  })

  app.delete('/events/:id/scanner-access', { preHandler: authenticate }, async (request) => {
    const { id } = idSchema.parse(request.params)
    const rep = await representativeFor(request.user!.id)
    const event = await prisma.event.findUnique({ where: { id }, select: { establishmentId: true, createdById: true } })
    if (!event || !canManageEvent(request.user!.id, rep, event)) throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    await prisma.eventScannerAccess.updateMany({
      where: { eventId: id, representativeUserId: request.user!.id, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    return { ok: true }
  })

  app.post('/events/scanner/:accessToken/scan', { config: { rateLimit: { max: 12, timeWindow: '1 minute' } } }, async (request) => {
    const params = z.object({ accessToken: z.string().length(64) }).parse(request.params)
    const payload = z.object({
      token: z.string().min(4).max(256),
      password: z.string().min(8).max(64),
      scannerLabel: z.string().trim().min(2).max(80).optional(),
    }).strict().parse(request.body)
    const access = await prisma.eventScannerAccess.findUnique({
      where: { tokenHash: digest(params.accessToken) },
      include: { event: { select: { id: true, title: true, establishmentId: true, startsAt: true, location: true } } },
    })
    if (!access || access.revokedAt || access.expiresAt <= new Date() || !(await verifyPassword(access.passwordHash, payload.password))) {
      throw new HttpError(401, 'SCANNER_ACCESS_INVALID', 'Lien ou mot de passe incorrect, expiré ou révoqué.')
    }
    const token = payload.token.replace(/^studify-booking:/i, '')
    const booking = await prisma.eventBooking.findUnique({
      where: { reference: token },
      include: {
        event: { select: { id: true, title: true, establishmentId: true, startsAt: true, location: true } },
        ticketType: { select: { name: true } },
        user: { select: { firstName: true, lastName: true } },
        tickets: { select: { id: true, reference: true, status: true, qrTokenHash: true } },
      },
    })
    if (!booking || booking.event.id !== access.eventId || booking.paymentStatus !== 'PAID' && booking.paymentStatus !== 'FREE_CONFIRMED') {
      await prisma.eventTicketScanLog.create({
        data: { eventId: access.eventId, scannerAccessId: access.id, scannerLabel: payload.scannerLabel ?? null, result: 'INVALID', tokenHash: digest(token) },
      })
      return { valid: false, result: 'INVALID', message: 'Réservation introuvable, non payée ou liée à un autre événement.' }
    }
    const invalidTickets = booking.tickets.filter((ticket) => ticket.status !== 'VALID')
    if (invalidTickets.length || booking.tickets.length !== booking.quantity) {
      return { valid: false, result: 'REVOKED', message: 'Certains billets de cette réservation sont annulés ou indisponibles.' }
    }
    // Verrou transactionnel par réservation : évite deux validations simultanées.
    const scanResult = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${booking.id}, 0))`
      const alreadyScanned = await tx.eventTicketScanLog.count({
        where: { eventId: access.eventId, ticketId: { in: booking.tickets.map((ticket) => ticket.id) }, result: { in: ['VALID', 'REPEATED'] } },
      })
      if (alreadyScanned) {
        await tx.eventTicketScanLog.create({
          data: { eventId: access.eventId, scannerAccessId: access.id, scannerLabel: payload.scannerLabel ?? null, result: 'REPEATED', tokenHash: digest(token) },
        })
        return 'REPEATED' as const
      }
      for (const ticket of booking.tickets) {
        await tx.eventTicketScanLog.create({
          data: { ticketId: ticket.id, eventId: access.eventId, scannerAccessId: access.id, scannerLabel: payload.scannerLabel ?? null, result: 'VALID', tokenHash: ticket.qrTokenHash },
        })
      }
      return 'VALID' as const
    })
    if (scanResult === 'REPEATED') {
      return {
        valid: true, result: 'REPEATED', message: 'Réservation déjà contrôlée. Aucun billet supplémentaire ne doit être accepté.',
        ticket: { reference: booking.reference, status: 'VALID', quantity: booking.quantity, event: booking.event, category: booking.ticketType.name, attendee: `${booking.user.firstName} ${booking.user.lastName}` },
      }
    }
    return {
      valid: true, result: 'VALID', message: `Réservation validée : ${booking.quantity} billet(s) acceptés en une seule fois.`,
      ticket: { reference: booking.reference, status: 'VALID', quantity: booking.quantity, event: booking.event, category: booking.ticketType.name, attendee: `${booking.user.firstName} ${booking.user.lastName}` },
    }
  })

  app.post('/events/tickets/scan', { preHandler: [authenticate], config: { rateLimit: { max: 120, timeWindow: '1 minute', keyGenerator: (request) => request.cookies.refresh_token ? `session:${digest(request.cookies.refresh_token)}` : request.ip } } }, async (request) => {
    const { token: suppliedToken } = scanInput.parse(request.body)
    const token = suppliedToken.replace(/^studify-booking:/i, '')
    const booking = await prisma.eventBooking.findUnique({
      where: { reference: token },
      include: {
        event: { select: { id: true, title: true, establishmentId: true, createdById: true, startsAt: true, location: true } },
        ticketType: { select: { name: true } },
        user: { select: { firstName: true, lastName: true } },
        tickets: { select: { id: true, reference: true, status: true, qrTokenHash: true } },
      },
    })
    // Une référence inconnue ne révèle aucun événement : ne pas écrire de ligne
    // de journal pour chaque valeur arbitraire envoyée par un compte connecté.
    if (!booking) {
      return { valid: false, result: 'INVALID', message: 'Réservation introuvable ou non payée.' }
    }
    // Toujours vérifier le périmètre du contrôleur avant toute écriture, y
    // compris les journaux d'échec. Cela évite un DoS par références étrangères.
    const rep = await representativeFor(request.user!.id)
    if (request.user!.role !== 'ADMIN' && !canManageEvent(request.user!.id, rep, booking.event)) {
      throw new HttpError(403, 'TICKET_SCAN_FORBIDDEN', 'Vous ne pouvez pas contrôler les billets de cet établissement.')
    }
    if (booking.paymentStatus !== 'PAID' && booking.paymentStatus !== 'FREE_CONFIRMED') {
      await prisma.eventTicketScanLog.create({ data: { eventId: booking.event.id, scannerId: request.user!.id, result: 'INVALID', tokenHash: digest(token) } })
      return { valid: false, result: 'INVALID', message: 'Réservation introuvable ou non payée.' }
    }
    if (booking.tickets.length !== booking.quantity || booking.tickets.some((ticket) => ticket.status !== 'VALID')) {
      return { valid: false, result: 'REVOKED', message: 'Certains billets de cette réservation sont annulés ou indisponibles.' }
    }
    // Verrou transactionnel par réservation : évite les doubles validations.
    const scanResult = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${booking.id}, 0))`
      const alreadyScanned = await tx.eventTicketScanLog.count({
        where: { eventId: booking.event.id, ticketId: { in: booking.tickets.map((ticket) => ticket.id) }, result: { in: ['VALID', 'REPEATED'] } },
      })
      if (alreadyScanned) {
        await tx.eventTicketScanLog.create({ data: { eventId: booking.event.id, scannerId: request.user!.id, result: 'REPEATED', tokenHash: digest(token) } })
        return 'REPEATED' as const
      }
      for (const ticket of booking.tickets) {
        await tx.eventTicketScanLog.create({ data: { ticketId: ticket.id, eventId: booking.event.id, scannerId: request.user!.id, result: 'VALID', tokenHash: ticket.qrTokenHash } })
      }
      return 'VALID' as const
    })
    if (scanResult === 'REPEATED') {
      return { valid: true, result: 'REPEATED', message: 'Réservation déjà contrôlée. Aucun billet supplémentaire ne doit être accepté.', ticket: { reference: booking.reference, status: 'VALID', quantity: booking.quantity, event: booking.event, category: booking.ticketType.name, attendee: `${booking.user.firstName} ${booking.user.lastName}` } }
    }
    return { valid: true, result: 'VALID', message: `Réservation validée : ${booking.quantity} billet(s) acceptés en une seule fois.`, ticket: { reference: booking.reference, status: 'VALID', quantity: booking.quantity, event: booking.event, category: booking.ticketType.name, attendee: `${booking.user.firstName} ${booking.user.lastName}` } }
  })

  app.get('/admin/global-event-representatives', { preHandler: [authenticate, authorize('ADMIN')] }, async () => {
    const [users, current] = await Promise.all([
      prisma.user.findMany({
        where: { status: 'ACTIVE', isStudent: false, establishmentId: null, representedEstablishment: { is: null } },
        select: { id: true, firstName: true, lastName: true, email: true, role: true, isGlobalEventRepresentative: true },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      }),
      prisma.user.findFirst({
        where: { isGlobalEventRepresentative: true },
        select: { id: true, firstName: true, lastName: true, email: true },
      }),
    ])
    return { users, current }
  })

  app.patch('/admin/global-event-representatives', { preHandler: [authenticate, authorize('ADMIN')], ...sessionRateLimit(20, '1 hour') }, async (request) => {
    const payload = z.object({ userId: z.string().uuid().nullable() }).strict().parse(request.body)
    let selected = null
    await prisma.$transaction(async (tx) => {
      await tx.user.updateMany({ where: { isGlobalEventRepresentative: true }, data: { isGlobalEventRepresentative: false } })
      if (payload.userId) {
        const candidate = await tx.user.findFirst({
          where: { id: payload.userId, status: 'ACTIVE', isStudent: false, establishmentId: null, representedEstablishment: { is: null } },
          select: { id: true, firstName: true, lastName: true, email: true },
        })
        if (!candidate) throw new HttpError(400, 'GLOBAL_REPRESENTATIVE_INVALID', 'Choisissez un compte actif qui ne représente pas déjà un établissement.')
        selected = await tx.user.update({
          where: { id: candidate.id },
          data: { isGlobalEventRepresentative: true },
          select: { id: true, firstName: true, lastName: true, email: true },
        })
        await tx.auditLog.create({
          data: {
            actorId: request.user!.id,
            action: 'GLOBAL_EVENT_REPRESENTATIVE_ASSIGNED',
            targetType: 'User',
            targetId: candidate.id,
            meta: { scope: 'PUBLIC_EVENTS' },
          },
        })
      } else {
        await tx.auditLog.create({
          data: {
            actorId: request.user!.id,
            action: 'GLOBAL_EVENT_REPRESENTATIVE_REVOKED',
            targetType: 'User',
            meta: { scope: 'PUBLIC_EVENTS' },
          },
        })
      }
    })
    return { current: selected }
  })

  app.get('/admin/establishments/:id/representative-candidates', { preHandler: [authenticate, authorize('ADMIN')] }, async (request) => {
    const { id } = idSchema.parse(request.params)
    const establishment = await prisma.establishment.findUnique({ where: { id }, select: { id: true } })
    if (!establishment) throw new HttpError(404, 'ESTABLISHMENT_NOT_FOUND', 'Établissement introuvable.')
    const [users, current] = await Promise.all([
      prisma.user.findMany({
        where: { establishmentId: id, status: 'ACTIVE' },
        select: { id: true, firstName: true, lastName: true, email: true, role: true },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      }),
      prisma.establishment.findUnique({
        where: { id },
        select: { id: true, name: true, representativeUser: { select: { id: true, firstName: true, lastName: true, email: true } } },
      }),
    ])
    return { establishment: current, users }
  })

  app.patch('/admin/establishments/:id/representative', { preHandler: [authenticate, authorize('ADMIN')] }, async (request) => {
    const { id } = idSchema.parse(request.params)
    const payload = z.object({ userId: z.string().uuid().nullable() }).strict().parse(request.body)
    const establishment = await prisma.establishment.findUnique({ where: { id }, select: { id: true } })
    if (!establishment) throw new HttpError(404, 'ESTABLISHMENT_NOT_FOUND', 'Établissement introuvable.')
    if (payload.userId) {
      const candidate = await prisma.user.findFirst({
        where: { id: payload.userId, establishmentId: id, status: 'ACTIVE' },
        select: { id: true },
      })
      if (!candidate) throw new HttpError(400, 'REPRESENTATIVE_MUST_BELONG_TO_SCHOOL', 'Le représentant doit être un utilisateur actif de cet établissement.')
    }
    if (payload.userId) {
      await prisma.user.update({ where: { id: payload.userId }, data: { isGlobalEventRepresentative: false } })
    }
    const updated = await prisma.establishment.update({
      where: { id },
      data: { representativeUserId: payload.userId },
      select: { id: true, name: true, representativeUser: { select: { id: true, firstName: true, lastName: true, email: true } } },
    })
    return { establishment: updated }
  })

  app.get('/events/:id/scan-history', { preHandler: authenticate }, async (request) => {
    const { id } = idSchema.parse(request.params)
    const rep = await representativeFor(request.user!.id)
    const event = await prisma.event.findUnique({ where: { id }, select: { establishmentId: true, createdById: true } })
    if (!event || (request.user!.role !== 'ADMIN' && !canManageEvent(request.user!.id, rep, event))) {
      throw new HttpError(404, 'EVENT_NOT_FOUND', 'Événement introuvable.')
    }
    const scans = await prisma.eventTicketScanLog.findMany({
      where: { eventId: id },
      orderBy: { scannedAt: 'desc' },
      take: 500,
      include: { scanner: { select: { firstName: true, lastName: true } }, ticket: { select: { reference: true, status: true } } },
    })
    return { scans }
  })
}
