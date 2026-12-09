import { searchListingsQuerySchema } from '@2ie/shared'
import type { Prisma } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod/v3'
import { authenticate } from '../middlewares/authenticate'
import { HttpError } from '../lib/errors'
import { listingCardInclude, toListingCard, toPublicListing, toPublicStore, toReviewDto } from '../lib/marketDto'
import { getPlatformSettings, toPlatformDto } from '../lib/platform'
import { prisma } from '../lib/prisma'
import { activityWeight, rankRecommendations } from '../lib/recommendations'

const listingInclude = {
  photos: true,
  category: true,
  store: { include: { location: true, establishment: true } },
} satisfies Prisma.ListingInclude

const slugParam = z.object({ slug: z.string().trim().min(1).max(160) })
const idParam = z.object({ id: z.string().uuid('Identifiant invalide.') })

const listQuery = z.object({
  type: z.enum(['PHYSICAL', 'SECOND_HAND', 'SERVICE']).optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(['recent', 'price-asc', 'price-desc']).default('recent'),
  establishmentId: z.string().uuid().optional(),
})

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional().nullable(),
}).strict()

const reportSchema = z
  .object({
    reason: z.enum(['INAPPROPRIATE', 'FRAUD', 'PROHIBITED', 'MISLEADING', 'OTHER']),
    details: z.string().trim().max(1000).optional(),
  })
  .strict()

async function findActiveStore(slug: string) {
  const store = await prisma.store.findUnique({
    where: {
      slug,
      isActive: true,
      approvalStatus: 'APPROVED',
      owner: { is: { status: 'ACTIVE' } },
    },
    include: { location: true, establishment: true },
  })
  if (!store) throw new HttpError(404, 'STORE_NOT_FOUND', 'Boutique introuvable.')
  return store
}

function nowDayKey(): string {
  return new Date().toISOString().slice(0, 10)
}

export async function catalogRoutes(app: FastifyInstance) {
  app.get('/establishments', async () => {
    const establishments = await prisma.establishment.findMany({
      where: { isActive: true },
      select: { id: true, name: true, acronym: true, type: true, sector: true, city: true },
      orderBy: [{ sector: 'asc' }, { name: 'asc' }],
    })
    return { establishments }
  })

  app.get('/platform', async () => {
    const settings = await getPlatformSettings()
    return { platform: toPlatformDto(settings) }
  })

  app.get('/categories', async () => {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        icon: true,
        position: true,
        _count: {
          select: {
            listings: { where: { status: 'PUBLISHED', store: { isActive: true, approvalStatus: 'APPROVED', owner: { is: { status: 'ACTIVE' } } } } },
          },
        },
      },
    })
    return {
      categories: categories.map(({ _count, ...category }) => ({
        ...category,
        count: _count.listings,
      })),
    }
  })

  app.get('/stores', async (request) => {
    const query = z.object({ establishmentId: z.string().uuid().optional() }).parse(request.query)
    const stores = await prisma.store.findMany({
      where: {
        isActive: true,
        approvalStatus: 'APPROVED',
        owner: { is: { status: 'ACTIVE' } },
        ...(query.establishmentId ? { establishmentId: query.establishmentId } : {}),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        coverUrl: true,
        location: { select: { site: true } },
        establishment: { select: { id: true, name: true, acronym: true } },
        _count: { select: { listings: { where: { status: 'PUBLISHED' } } } },
      },
      orderBy: [{ name: 'asc' }],
    })

    return {
      stores: stores.map(({ _count, ...store }) => ({
        ...store,
        site: store.location?.site ?? null,
        listingCount: _count.listings,
      })),
    }
  })

  app.get('/stores/:slug', async (request) => {
    const { slug } = slugParam.parse(request.params)
    const store = await findActiveStore(slug)
    const settings = await getPlatformSettings()

    const [products, services, aggregate] = await Promise.all([
      prisma.listing.count({
        where: { storeId: store.id, status: 'PUBLISHED', type: { in: ['PHYSICAL', 'SECOND_HAND'] } },
      }),
      prisma.listing.count({ where: { storeId: store.id, status: 'PUBLISHED', type: 'SERVICE' } }),
      settings.reviewsEnabled
        ? prisma.review.aggregate({ where: { storeId: store.id }, _avg: { rating: true }, _count: true })
        : Promise.resolve(null),
    ])

    return {
      store: toPublicStore(
        store,
        { products, services },
        {
          enabled: settings.reviewsEnabled,
          count: aggregate?._count ?? 0,
          average: aggregate?._avg.rating ? Math.round(aggregate._avg.rating * 10) / 10 : null,
        },
      ),
    }
  })

  app.get('/stores/:slug/listings', async (request) => {
    const { slug } = slugParam.parse(request.params)
    const { type, q, sort, establishmentId } = listQuery.parse(request.query)
    const store = await findActiveStore(slug)

    const orderBy: Prisma.ListingOrderByWithRelationInput[] =
      sort === 'price-asc'
        ? [{ isFeatured: 'desc' }, { priceCents: 'asc' }]
        : sort === 'price-desc'
          ? [{ isFeatured: 'desc' }, { priceCents: 'desc' }]
          : [{ isFeatured: 'desc' }, { publishedAt: 'desc' }]

    const listings = await prisma.listing.findMany({
      where: {
        storeId: store.id,
        status: 'PUBLISHED',
        AND: [
          ...(establishmentId ? [{ store: { establishmentId } }] : []),
          ...(q ? [{ title: { contains: q, mode: 'insensitive' as const } }] : []),
        ],
        ...(type ? { type } : {}),
      },
      include: listingInclude,
      orderBy,
      take: 60,
    })

    return { listings: listings.map(toPublicListing) }
  })

  app.get('/recommendations', { preHandler: [authenticate], config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (request) => {
    const query = z.object({
      establishmentId: z.union([z.literal('ALL'), z.string().uuid()]).optional(),
      limit: z.coerce.number().int().min(4).max(24).default(8),
    }).parse(request.query)
    const userId = request.user!.id
    const effectiveEstablishmentId =
      query.establishmentId === 'ALL' ? null : query.establishmentId ?? request.user!.establishmentId
    const now = new Date()
    const since = new Date(now.getTime() - 90 * 86_400_000)
    const [views, favorites, cartItems, completedOrders] = await Promise.all([
      prisma.listingView.findMany({
        where: { userId, createdAt: { gte: since } },
        select: { listingId: true, createdAt: true, listing: { select: { categoryId: true, type: true, storeId: true } } },
        orderBy: { createdAt: 'desc' },
        take: 250,
      }),
      prisma.favorite.findMany({
        where: { userId },
        select: { createdAt: true, listing: { select: { categoryId: true, type: true, storeId: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.cartItem.findMany({
        where: { userId },
        select: { updatedAt: true, listing: { select: { categoryId: true, type: true, storeId: true } } },
        orderBy: { updatedAt: 'desc' },
        take: 100,
      }),
      prisma.order.findMany({
        where: { clientId: userId, status: 'COMPLETED', createdAt: { gte: since } },
        select: {
          createdAt: true,
          items: {
            where: { listingId: { not: null } },
            select: { quantity: true, listing: { select: { categoryId: true, type: true, storeId: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ])

    const categories = new Map<string, number>()
    const types = new Map<string, number>()
    const stores = new Map<string, number>()
    const recentlyViewed = new Set(views.map((view) => view.listingId))
    const addSignal = (
      listing: { categoryId: string | null; type: string; storeId: string } | null,
      baseWeight: number,
      occurredAt: Date,
    ) => {
      if (!listing) return
      const weight = activityWeight(baseWeight, occurredAt, now)
      if (listing.categoryId) categories.set(listing.categoryId, (categories.get(listing.categoryId) ?? 0) + weight)
      types.set(listing.type, (types.get(listing.type) ?? 0) + weight)
      stores.set(listing.storeId, (stores.get(listing.storeId) ?? 0) + weight)
    }

    for (const view of views) addSignal(view.listing, 2, view.createdAt)
    for (const favorite of favorites) addSignal(favorite.listing, 7, favorite.createdAt)
    for (const item of cartItems) addSignal(item.listing, 5, item.updatedAt)
    for (const order of completedOrders) {
      for (const item of order.items) addSignal(item.listing, 9 + Math.log1p(item.quantity), order.createdAt)
    }

    const visibilityFilter: Prisma.ListingWhereInput = effectiveEstablishmentId
      ? {
          OR: [
            { visibility: 'ALL' },
            { visibility: 'ESTABLISHMENT', store: { establishmentId: effectiveEstablishmentId } },
          ],
        }
      : { visibility: 'ALL' }

    const candidates = await prisma.listing.findMany({
      where: {
        status: 'PUBLISHED',
        availability: 'AVAILABLE',
        AND: [
          visibilityFilter,
          { OR: [{ quantity: null }, { quantity: { gt: 0 } }] },
        ],
        store: {
          isActive: true,
          approvalStatus: 'APPROVED',
          ownerId: { not: userId },
          owner: { is: { status: 'ACTIVE' } },
        },
      },
      include: listingCardInclude,
      orderBy: [{ isFeatured: 'desc' }, { viewsCount: 'desc' }, { publishedAt: 'desc' }],
      take: 160,
    })

    const listings = rankRecommendations(
      candidates,
      { categories, types, stores, recentlyViewed },
      query.limit,
      now,
    )
    return { listings: listings.map(toListingCard), personalized: views.length + favorites.length + cartItems.length + completedOrders.length > 0 }
  })

  app.post('/listings/:id/view', { preHandler: [authenticate], config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (request) => {
    const { id } = idParam.parse(request.params)
    const userId = request.user!.id
    if (request.user!.role === 'ADMIN') return { ok: true }
    const establishmentId = request.user!.establishmentId
    const listing = await prisma.listing.findFirst({
      where: {
        id,
        status: 'PUBLISHED',
        OR: [
          { visibility: 'ALL' },
          ...(establishmentId ? [{ visibility: 'ESTABLISHMENT' as const, store: { establishmentId } }] : []),
        ],
        store: {
          isActive: true,
          approvalStatus: 'APPROVED',
          ownerId: { not: userId },
          owner: { is: { status: 'ACTIVE' } },
        },
      },
      select: { id: true },
    })
    if (!listing) return { ok: true }

    const retentionCutoff = new Date(Date.now() - 90 * 86_400_000)
    await prisma.listingView.deleteMany({ where: { userId, createdAt: { lt: retentionCutoff } } })
    const dayKey = nowDayKey()
    await prisma.listingView.upsert({
      where: { userId_listingId_dayKey: { userId, listingId: id, dayKey } },
      create: { userId, listingId: id, dayKey },
      update: {},
    })
    return { ok: true }
  })

  app.get('/listings', async (request) => {
    const { q, category, type, site, establishmentId, availability, promoOnly, minPriceCents, maxPriceCents, sort, page, limit } =
      searchListingsQuerySchema.parse(request.query)

    const priceCents: Prisma.IntFilter = {}
    if (minPriceCents !== undefined) priceCents.gte = minPriceCents
    if (maxPriceCents !== undefined) priceCents.lte = maxPriceCents

    const where: Prisma.ListingWhereInput = {
      status: 'PUBLISHED',
      AND: [
        ...(establishmentId ? [{ store: { establishmentId } }] : []),
        ...(q ? [{
          OR: [
            { title: { contains: q, mode: 'insensitive' as const } },
            { description: { contains: q, mode: 'insensitive' as const } },
            { store: { name: { contains: q, mode: 'insensitive' as const } } },
          ],
        }] : []),
      ],
      store: {
        isActive: true,
        approvalStatus: 'APPROVED',
        owner: { is: { status: 'ACTIVE' } },
        ...(site ? { location: { is: { site } } } : {}),
      },
      ...(category ? { category: { is: { slug: category } } } : {}),
      ...(type
        ? {
            type:
              type === 'PRODUCT'
                ? ({ in: ['PHYSICAL', 'SECOND_HAND'] } satisfies Prisma.EnumListingTypeFilter)
                : type,
          }
        : {}),
      ...(Object.keys(priceCents).length > 0 ? { priceCents } : {}),
      ...(availability ? { availability } : {}),
      ...(promoOnly ? { originalPriceCents: { not: null } } : {}),
    }

    const orderBy: Prisma.ListingOrderByWithRelationInput[] =
      sort === 'popular'
        ? [{ isFeatured: 'desc' }, { viewsCount: 'desc' }, { publishedAt: 'desc' }]
        : sort === 'price-asc'
          ? [{ isFeatured: 'desc' }, { priceCents: 'asc' }, { publishedAt: 'desc' }]
          : sort === 'price-desc'
            ? [{ isFeatured: 'desc' }, { priceCents: 'desc' }, { publishedAt: 'desc' }]
            : [{ isFeatured: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }]

    const [total, listings] = await prisma.$transaction([
      prisma.listing.count({ where }),
      prisma.listing.findMany({
        where,
        include: listingCardInclude,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ])

    return {
      listings: listings.map(toListingCard),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    }
  })

  app.get('/listings/:id', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (request) => {
    const { id } = idParam.parse(request.params)
    const query = z.object({ establishmentId: z.string().uuid().optional() }).parse(request.query)

    const listing = await prisma.listing.findFirst({
      where: {
        id,
        status: 'PUBLISHED',
        AND: query.establishmentId ? [{ store: { establishmentId: query.establishmentId } }] : [],
        store: { isActive: true, approvalStatus: 'APPROVED', owner: { is: { status: 'ACTIVE' } } },
      },
      include: listingInclude,
    })
    if (!listing) throw new HttpError(404, 'LISTING_NOT_FOUND', 'Annonce introuvable.')

    // Une requête GET publique ne doit pas produire une écriture en base à
    // chaque rafraîchissement automatisé. Les vues sont comptées par POST
    // /listings/:id/view, dédupliqué par utilisateur et par jour.
    return { listing: toPublicListing(listing) }
  })

  app.get('/listings/:id/reviews', async (request) => {
    const { id } = idParam.parse(request.params)
    const listing = await prisma.listing.findFirst({
      where: { id, status: 'PUBLISHED', store: { isActive: true, approvalStatus: 'APPROVED', owner: { is: { status: 'ACTIVE' } } } },
      select: { id: true },
    })
    if (!listing) throw new HttpError(404, 'LISTING_NOT_FOUND', 'Annonce introuvable.')
    const settings = await getPlatformSettings()
    if (!settings.reviewsEnabled) return { enabled: false, count: 0, average: null, reviews: [] }
    const [aggregate, reviews] = await Promise.all([
      prisma.listingReview.aggregate({ where: { listingId: id }, _avg: { rating: true }, _count: true }),
      prisma.listingReview.findMany({
        where: { listingId: id },
        include: { author: { select: { firstName: true, lastName: true, profilePhotoUrl: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ])
    return {
      enabled: true,
      count: aggregate._count,
      average: aggregate._avg.rating === null ? null : Math.round(aggregate._avg.rating * 10) / 10,
      reviews: reviews.map((review) => ({
        id: review.id,
        rating: review.rating,
        comment: review.comment,
        createdAt: review.createdAt.toISOString(),
        author: { firstName: review.author.firstName, lastName: review.author.lastName, profilePhotoUrl: review.author.profilePhotoUrl },
      })),
    }
  })

  app.post('/listings/:id/reviews', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = idParam.parse(request.params)
    const payload = reviewSchema.parse(request.body)
    const listing = await prisma.listing.findFirst({
      where: { id, status: 'PUBLISHED', store: { isActive: true, approvalStatus: 'APPROVED', owner: { is: { status: 'ACTIVE' } } } },
      select: { id: true, store: { select: { ownerId: true } } },
    })
    if (!listing) throw new HttpError(404, 'LISTING_NOT_FOUND', 'Annonce introuvable.')
    if (listing.store.ownerId === request.user!.id) {
      throw new HttpError(403, 'OWN_LISTING_REVIEW', 'Vous ne pouvez pas noter votre propre annonce.')
    }
    const settings = await getPlatformSettings()
    if (!settings.reviewsEnabled) throw new HttpError(403, 'REVIEWS_DISABLED', 'Les avis sont temporairement désactivés.')
    const review = await prisma.listingReview.upsert({
      where: { listingId_authorId: { listingId: id, authorId: request.user!.id } },
      create: { listingId: id, authorId: request.user!.id, rating: payload.rating, comment: payload.comment?.trim() || null },
      update: { rating: payload.rating, comment: payload.comment?.trim() || null },
      include: { author: { select: { firstName: true, lastName: true, profilePhotoUrl: true } } },
    })
    reply.code(201)
    return {
      review: {
        id: review.id,
        rating: review.rating,
        comment: review.comment,
        createdAt: review.createdAt.toISOString(),
        author: { firstName: review.author.firstName, lastName: review.author.lastName, profilePhotoUrl: review.author.profilePhotoUrl },
      },
    }
  })

  app.post('/listings/:id/reports', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = idParam.parse(request.params)
    const payload = reportSchema.parse(request.body)

    const listing = await prisma.listing.findFirst({
      where: { id, status: 'PUBLISHED', store: { isActive: true } },
      select: { id: true, store: { select: { ownerId: true } } },
    })
    if (!listing) throw new HttpError(404, 'LISTING_NOT_FOUND', 'Annonce introuvable.')
    if (listing.store.ownerId === request.user!.id) {
      throw new HttpError(400, 'OWN_LISTING_REPORT', 'Vous ne pouvez pas signaler votre propre annonce.')
    }

    const existing = await prisma.report.findFirst({
      where: { listingId: id, reporterId: request.user!.id, status: 'OPEN' },
      select: { id: true },
    })
    if (existing) {
      throw new HttpError(409, 'REPORT_ALREADY_OPEN', 'Vous avez déjà signalé cette annonce.')
    }

    const report = await prisma.report.create({
      data: {
        listingId: id,
        reporterId: request.user!.id,
        reason: payload.reason,
        details: payload.details ?? null,
      },
      select: { id: true },
    })

    reply.code(201)
    return { ok: true, reportId: report.id }
  })

  app.get('/stores/:slug/reviews', async (request) => {
    const { slug } = slugParam.parse(request.params)
    const store = await findActiveStore(slug)
    const settings = await getPlatformSettings()

    if (!settings.reviewsEnabled) {
      return { enabled: false, reviews: [], count: 0, average: null }
    }

    const [aggregate, reviews] = await Promise.all([
      prisma.review.aggregate({ where: { storeId: store.id }, _avg: { rating: true }, _count: true }),
      prisma.review.findMany({
        where: { storeId: store.id },
        include: { author: { select: { firstName: true, lastName: true, profilePhotoUrl: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ])

    return {
      enabled: true,
      count: aggregate._count,
      average: aggregate._avg.rating ? Math.round(aggregate._avg.rating * 10) / 10 : null,
      reviews: reviews.map(toReviewDto),
    }
  })
  app.post('/stores/:slug/reviews', { preHandler: [authenticate] }, async (request, reply) => {
    const { slug } = slugParam.parse(request.params)
    const payload = reviewSchema.parse(request.body)
    const store = await findActiveStore(slug)
    const authorId = request.user!.id
    if (store.ownerId === authorId) {
      throw new HttpError(403, 'OWN_STORE_REVIEW', 'Vous ne pouvez pas noter votre propre boutique.')
    }
    const settings = await getPlatformSettings()
    if (!settings.reviewsEnabled) {
      throw new HttpError(403, 'REVIEWS_DISABLED', 'Les avis sont temporairement désactivés.')
    }
    const completedOrder = await prisma.order.findFirst({
      where: { storeId: store.id, clientId: authorId, status: 'COMPLETED' },
      select: { id: true },
    })
    if (!completedOrder) {
      throw new HttpError(403, 'PURCHASE_REQUIRED', 'Vous pourrez laisser un avis après une commande terminée auprès de cette boutique.')
    }
    const review = await prisma.review.upsert({
      where: { storeId_authorId: { storeId: store.id, authorId } },
      create: { storeId: store.id, authorId, rating: payload.rating, comment: payload.comment?.trim() || null },
      update: { rating: payload.rating, comment: payload.comment?.trim() || null },
      include: { author: { select: { firstName: true, lastName: true, profilePhotoUrl: true } } },
    })
    reply.code(201)
    return { review: toReviewDto(review) }
  })
}
