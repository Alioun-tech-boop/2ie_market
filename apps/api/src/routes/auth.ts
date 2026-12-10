import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import type { DeliveryMode } from '@prisma/client'
import type { FastifyInstance, FastifyReply } from 'fastify'
import {
  generateReference,
  locationSchema,
  loginSchema,
  registerSchema,
  toE164,
  TWO_IE_ESTABLISHMENT_ID,
  updateProfileSchema,
  updateStoreSchema,
} from '@2ie/shared'
import { config } from '../config'
import { authenticate } from '../middlewares/authenticate'
import { authorize } from '../middlewares/authorize'
import { clearAuthCookies, setAuthCookies } from '../lib/cookies'
import { toSelfUser, type SelfUser } from '../lib/dto'
import { HttpError } from '../lib/errors'
import { escapeHtml } from '../lib/htmlEscape'
import { sendTransactionalEmail } from '../lib/email'
import { sendWelcomeEmail } from '../lib/transactionalEmails'
import { storeOptimizedImage } from '../lib/images'
import { hashPassword, verifyPassword } from '../lib/password'
import { prisma } from '../lib/prisma'
import { recordSecurityEvent } from '../lib/securityEvents'
import { uniqueSlug } from '../lib/slug'
import { readMultipart } from '../lib/multipart'
import {
  hashRefreshToken,
  newRefreshToken,
  REFRESH_TTL_MS,
  REFRESH_ABSOLUTE_TTL_MS,
  signAccessToken,
  verifyAccessToken,
} from '../lib/tokens'

const DEFAULT_DELIVERY_MODES: DeliveryMode[] = ['HAND_DELIVERY', 'MEETUP_POINT']
const AUTH_RATE_LIMIT = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }
const LOGIN_RATE_LIMIT = { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }

async function issueSession(reply: FastifyReply, userId: string) {
  const accessToken = signAccessToken(userId)
  const refreshToken = newRefreshToken()
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  })
  setAuthCookies(reply, accessToken, refreshToken)
}


async function sendEmailVerificationCode(user: { id: string; email: string; firstName: string }) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const codeHash = createHmac('sha256', config.jwtSecret).update(code).digest('hex')
  const challenge = await prisma.$transaction(async (tx) => {
    await tx.emailVerificationCode.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: new Date() },
    })
    return tx.emailVerificationCode.create({
      data: { userId: user.id, codeHash, expiresAt: new Date(Date.now() + 10 * 60 * 1000) },
    })
  })
  const safeFirstName = escapeHtml(user.firstName)
  try {
    await sendTransactionalEmail({
      to: user.email,
      subject: 'Confirmez votre adresse e-mail Studify',
      text: `Bonjour ${user.firstName}, votre code de vérification Studify est : ${code}. Il expire dans 10 minutes.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#14233b"><h2>Vérification de votre adresse e-mail</h2><p>Bonjour ${safeFirstName},</p><p>Utilisez ce code pour activer votre compte Studify :</p><p style="font-size:32px;font-weight:800;letter-spacing:8px;padding:16px 20px;background:#f1f5fb;border-radius:12px;text-align:center">${code}</p><p>Ce code expire dans <strong>10 minutes</strong> et ne peut être utilisé qu'une seule fois.</p><p style="color:#64748b;font-size:12px">Studify · Vérification du compte</p></div>`,
    })
  } catch (error) {
    await prisma.emailVerificationCode.update({ where: { id: challenge.id }, data: { consumedAt: new Date() } })
    throw error
  }
}

async function currentUserDto(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { location: true, establishment: true, store: { include: { location: true, establishment: true } } },
  })
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Compte introuvable.')
  return toSelfUser(user)
}

async function userFromAccess(reply: FastifyReply, token: string): Promise<SelfUser | null> {
  let userId: string
  try {
    userId = verifyAccessToken(token)
  } catch {
    return null
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { location: true, establishment: true, store: { include: { location: true, establishment: true } } },
  })
  if (!user || user.status !== 'ACTIVE' || !user.emailVerifiedAt) {
    clearAuthCookies(reply)
    return null
  }
  return toSelfUser(user)
}

async function rotateRefresh(reply: FastifyReply, token: string): Promise<SelfUser | null> {
  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(token) },
    include: { user: true },
  })

  const now = new Date()
  if (!record || record.revokedAt || record.expiresAt <= now || record.user.status !== 'ACTIVE' || !record.user.emailVerifiedAt) {
    clearAuthCookies(reply)
    return null
  }

  // Keep the refresh token stable during its lifetime. Rotating it on every
  // request caused concurrent tabs/session probes to invalidate one another:
  // one request won the rotation while another cleared the newly-issued cookies.
  // The token remains random, HTTP-only, stored only as a hash, and revocable.
  const absoluteExpiry = record.createdAt.getTime() + REFRESH_ABSOLUTE_TTL_MS
  const renewedExpiry = new Date(Math.min(now.getTime() + REFRESH_TTL_MS, absoluteExpiry))
  if (renewedExpiry <= now) {
    await prisma.refreshToken.updateMany({ where: { id: record.id, revokedAt: null }, data: { revokedAt: now } })
    clearAuthCookies(reply)
    return null
  }
  const renewed = await prisma.refreshToken.updateMany({
    where: { id: record.id, revokedAt: null, expiresAt: { gt: now } },
    data: { expiresAt: renewedExpiry },
  })

  if (renewed.count !== 1) {
    clearAuthCookies(reply)
    return null
  }

  setAuthCookies(reply, signAccessToken(record.userId), token)
  return currentUserDto(record.userId)
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/register', AUTH_RATE_LIMIT, async (request, reply) => {
    const data = registerSchema.parse(request.body)

    const existing = await prisma.user.findUnique({ where: { email: data.email } })
    if (existing) {
      throw new HttpError(409, 'EMAIL_EXISTS', 'Un compte existe déjà avec cette adresse e-mail.')
    }

    if (data.isStudent) {
      const establishment = await prisma.establishment.findFirst({ where: { id: data.establishmentId!, isActive: true }, select: { id: true } })
      if (!establishment) throw new HttpError(400, 'ESTABLISHMENT_INVALID', 'Cet établissement n’est pas disponible dans le catalogue.')
    }

    const phone = toE164(data.phone)!
    const locationData = data.establishmentId === TWO_IE_ESTABLISHMENT_ID
      ? {
          site: data.site!,
          buildingNumber: data.buildingNumber!,
          roomNumber: data.roomNumber!,
          floor: data.floor!,
          reference: generateReference(data.buildingNumber, data.roomNumber, data.floor),
        }
      : null

    const user = await prisma.user.create({
      data: {
        email: data.email,
        passwordHash: await hashPassword(data.password),
        role: data.role,
        firstName: data.firstName,
        lastName: data.lastName,
        phoneE164: phone,
        privacyAcceptedAt: new Date(),
        termsAcceptedAt: new Date(),
        managementAcceptedAt: new Date(),
        policyVersion: '2026-12-08',
        isStudent: data.isStudent,
        establishment: data.establishmentId ? { connect: { id: data.establishmentId } } : undefined,
        location: locationData ? { create: locationData } : undefined,
        store:
          data.role === 'MERCHANT'
            ? {
                create: {
                  name: data.storeName!,
                  slug: uniqueSlug(data.storeName!),
                  description: data.description!,
                  whatsappE164: phone,
                  establishment: data.establishmentId ? { connect: { id: data.establishmentId } } : undefined,
                  ...(locationData ? { location: { create: locationData } } : {}),
                  deliveryModes: DEFAULT_DELIVERY_MODES,
                  isActive: data.role !== 'MERCHANT',
                  approvalStatus: data.role === 'MERCHANT' ? 'PENDING' : 'APPROVED',
                },
              }
            : undefined,
      },
      include: { location: true, establishment: true, store: { include: { location: true, establishment: true } } },
    })

    try {
      await sendEmailVerificationCode({ id: user.id, email: user.email, firstName: user.firstName })
    } catch (error) {
      request.log.error({ err: error, userId: user.id }, 'Unable to send signup verification email')
      return reply.code(201).send({ ok: true, email: user.email, verificationEmailPending: true })
    }
    return reply.code(201).send({ ok: true, email: user.email })
  })


  app.post('/auth/email/verify', { config: { rateLimit: { max: 8, timeWindow: '15 minutes' } } }, async (request, reply) => {
    const body = request.body as { email?: unknown; code?: unknown }
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const code = typeof body?.code === 'string' ? body.code.trim() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) throw new HttpError(400, 'INVALID_EMAIL', 'Adresse e-mail invalide.')
    if (!/^\d{6}$/.test(code)) throw new HttpError(400, 'INVALID_VERIFICATION_CODE', 'Le code doit contenir 6 chiffres.')
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, emailVerifiedAt: true } })
    if (!user) throw new HttpError(400, 'VERIFICATION_CODE_INVALID', 'Code invalide ou expiré. Demandez un nouveau code.')
    if (user.emailVerifiedAt) throw new HttpError(409, 'EMAIL_ALREADY_VERIFIED', 'Cette adresse e-mail est déjà vérifiée.')
    const challenge = await prisma.emailVerificationCode.findFirst({
      where: { userId: user.id, consumedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: 5 } },
      orderBy: { createdAt: 'desc' },
    })
    if (!challenge) throw new HttpError(400, 'VERIFICATION_CODE_INVALID', 'Code invalide ou expiré. Demandez un nouveau code.')
    const submittedHash = createHmac('sha256', config.jwtSecret).update(code).digest()
    const storedHash = Buffer.from(challenge.codeHash, 'hex')
    const valid = storedHash.length === submittedHash.length && timingSafeEqual(storedHash, submittedHash)
    if (!valid) {
      const attempts = challenge.attempts + 1
      await prisma.emailVerificationCode.updateMany({
        where: { id: challenge.id, consumedAt: null, attempts: challenge.attempts },
        data: { attempts, ...(attempts >= 5 ? { consumedAt: new Date() } : {}) },
      })
      throw new HttpError(400, 'VERIFICATION_CODE_INVALID', 'Code invalide ou expiré. Vérifiez le code ou demandez-en un nouveau.')
    }
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.emailVerificationCode.updateMany({
        where: { id: challenge.id, consumedAt: null, attempts: challenge.attempts, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      })
      if (claimed.count !== 1) throw new HttpError(400, 'VERIFICATION_CODE_INVALID', 'Ce code a déjà été utilisé ou a expiré.')
      await tx.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } })
      await tx.emailVerificationCode.updateMany({ where: { userId: user.id, consumedAt: null }, data: { consumedAt: new Date() } })
    })
    await issueSession(reply, user.id)
    void prisma.user.findUnique({ where: { id: user.id }, select: { email: true, firstName: true, role: true } })
      .then((verifiedUser) => verifiedUser
        ? sendWelcomeEmail({ to: verifiedUser.email, firstName: verifiedUser.firstName, role: verifiedUser.role })
        : undefined)
      .catch((error) => request.log.error({ err: error, userId: user.id }, 'Unable to send welcome email'))
    return reply.send({ user: await currentUserDto(user.id) })
  })

  app.post('/auth/email/resend', { config: { rateLimit: { max: 3, timeWindow: '15 minutes' } } }, async (request, reply) => {
    const body = request.body as { email?: unknown }
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) throw new HttpError(400, 'INVALID_EMAIL', 'Adresse e-mail invalide.')
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, firstName: true, emailVerifiedAt: true } })
    if (user && !user.emailVerifiedAt) {
      try { await sendEmailVerificationCode(user) }
      catch (error) { request.log.error({ err: error, userId: user.id }, 'Unable to resend signup verification email') }
    }
    return reply.send({ ok: true, message: 'Si cette adresse correspond à un compte en attente, un nouveau code vient d’être envoyé.' })
  })

  app.post('/auth/login', LOGIN_RATE_LIMIT, async (request, reply) => {
    const data = loginSchema.parse(request.body)
    const user = await prisma.user.findUnique({ where: { email: data.email } })

    if (!user || !(await verifyPassword(user.passwordHash, data.password))) {
      await recordSecurityEvent(request, { eventType: 'AUTH_LOGIN_FAILED', email: data.email, details: { reason: 'INVALID_CREDENTIALS' } })
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Adresse e-mail ou mot de passe incorrect.')
    }
    if (!user.emailVerifiedAt) throw new HttpError(403, 'EMAIL_NOT_VERIFIED', 'Confirmez votre adresse e-mail avant de vous connecter.')
    if (user.status !== 'ACTIVE') {
      await recordSecurityEvent(request, { eventType: 'AUTH_LOGIN_SUSPENDED_ACCOUNT', actorId: user.id, email: data.email, riskScore: 90, severity: 'HIGH' })
      throw new HttpError(403, 'ACCOUNT_SUSPENDED', 'Ce compte est suspendu.')
    }

    await recordSecurityEvent(request, { eventType: 'AUTH_LOGIN_SUCCESS', actorId: user.id, email: data.email, riskScore: 0, severity: 'INFO' })
    await issueSession(reply, user.id)
    return { user: await currentUserDto(user.id) }
  })


  // Demande de réinitialisation : la réponse reste identique même si l'adresse
  // n'existe pas afin de ne pas permettre l'énumération des comptes.
  app.post('/auth/password/forgot', { config: { rateLimit: { max: 3, timeWindow: '15 minutes' } } }, async (request, reply) => {
    const body = request.body as { email?: unknown }
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      throw new HttpError(400, 'INVALID_EMAIL', 'Saisissez une adresse e-mail valide.')
    }

    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, firstName: true } })
    if (user) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
      const codeHash = createHmac('sha256', config.jwtSecret).update(code).digest('hex')
      const challenge = await prisma.$transaction(async (tx) => {
        await tx.passwordResetCode.updateMany({
          where: { userId: user.id, consumedAt: null },
          data: { consumedAt: new Date() },
        })
        return tx.passwordResetCode.create({
          data: { userId: user.id, codeHash, expiresAt: new Date(Date.now() + 10 * 60 * 1000) },
        })
      })

      try {
        const safeFirstName = escapeHtml(user.firstName)
        await sendTransactionalEmail({
          to: user.email,
          subject: 'Votre code de réinitialisation Studify',
          text: `Bonjour ${safeFirstName}, votre code de réinitialisation Studify est : ${code}. Il expire dans 10 minutes. Si vous n'avez pas demandé cette opération, ignorez cet e-mail.`,
          html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#14233b"><h2>Réinitialisation de votre mot de passe</h2><p>Bonjour ${safeFirstName},</p><p>Utilisez ce code pour définir un nouveau mot de passe :</p><p style="font-size:32px;font-weight:800;letter-spacing:8px;padding:16px 20px;background:#f1f5fb;border-radius:12px;text-align:center">${code}</p><p>Ce code expire dans <strong>10 minutes</strong> et ne peut être utilisé qu'une seule fois.</p><p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p><p style="color:#64748b;font-size:12px">Studify · Sécurisation de votre compte</p></div>`,
        })
      } catch (error) {
        await prisma.passwordResetCode.update({ where: { id: challenge.id }, data: { consumedAt: new Date() } })
        request.log.error({ err: error }, 'Unable to send password reset email')
      }
    }

    return reply.send({ ok: true, message: 'Si un compte correspond à cette adresse, un code de réinitialisation vient d’être envoyé.' })
  })

  app.post('/auth/password/reset', { config: { rateLimit: { max: 8, timeWindow: '15 minutes' } } }, async (request, reply) => {
    const body = request.body as { email?: unknown; code?: unknown; newPassword?: unknown }
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const code = typeof body?.code === 'string' ? body.code.trim() : ''
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : ''

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      throw new HttpError(400, 'INVALID_EMAIL', 'Adresse e-mail invalide.')
    }
    if (!/^\d{6}$/.test(code)) throw new HttpError(400, 'INVALID_RESET_CODE', 'Le code doit contenir 6 chiffres.')
    if (newPassword.length < 8 || newPassword.length > 128 || !/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      throw new HttpError(400, 'WEAK_PASSWORD', 'Le mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule et un chiffre.')
    }

    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } })
    const challenge = user ? await prisma.passwordResetCode.findFirst({
      where: { userId: user.id, consumedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: 5 } },
      orderBy: { createdAt: 'desc' },
    }) : null
    if (!user || !challenge) throw new HttpError(400, 'RESET_CODE_INVALID', 'Code invalide ou expiré. Demandez un nouveau code.')

    const submittedHash = createHmac('sha256', config.jwtSecret).update(code).digest()
    const storedHash = Buffer.from(challenge.codeHash, 'hex')
    const valid = storedHash.length === submittedHash.length && timingSafeEqual(storedHash, submittedHash)
    if (!valid) {
      const attempts = challenge.attempts + 1
      await prisma.passwordResetCode.updateMany({
        where: { id: challenge.id, consumedAt: null, attempts: challenge.attempts },
        data: { attempts, ...(attempts >= 5 ? { consumedAt: new Date() } : {}) },
      })
      throw new HttpError(400, 'RESET_CODE_INVALID', 'Code invalide ou expiré. Vérifiez le code ou demandez-en un nouveau.')
    }

    const passwordHash = await hashPassword(newPassword)
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetCode.updateMany({
        where: { id: challenge.id, consumedAt: null, attempts: challenge.attempts, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      })
      if (claimed.count !== 1) throw new HttpError(400, 'RESET_CODE_INVALID', 'Ce code a déjà été utilisé ou a expiré.')
      await tx.user.update({ where: { id: user.id }, data: { passwordHash } })
      await tx.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } })
      await tx.passwordResetCode.updateMany({
        where: { userId: user.id, consumedAt: null },
        data: { consumedAt: new Date() },
      })
    })

    return reply.send({ ok: true, message: 'Votre mot de passe a été modifié. Connectez-vous avec votre nouveau mot de passe.' })
  })

  app.post('/auth/refresh', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (request, reply) => {
    const token = request.cookies.refresh_token
    if (!token) throw new HttpError(401, 'NO_REFRESH_TOKEN', 'Session introuvable.')

    const user = await rotateRefresh(reply, token)
    if (!user) throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Session expirée.')
    return { user }
  })

  /** Sonde de session silencieuse : 200 avec `user: null` pour un visiteur. */
  app.get('/auth/session', async (request, reply) => {
    const accessToken = request.cookies.access_token
    if (accessToken) {
      const user = await userFromAccess(reply, accessToken)
      if (user) return { user }
    }

    const refreshToken = request.cookies.refresh_token
    if (refreshToken) return { user: await rotateRefresh(reply, refreshToken) }

    clearAuthCookies(reply)
    return { user: null }
  })

  app.post('/auth/logout', async (request, reply) => {
    const token = request.cookies.refresh_token
    if (token) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashRefreshToken(token) },
        data: { revokedAt: new Date() },
      })
    }
    clearAuthCookies(reply)
    return { ok: true }
  })

  app.get('/auth/me', { preHandler: authenticate }, async (request) => {
    return { user: toSelfUser(request.user!) }
  })

  app.patch('/me', { preHandler: authenticate }, async (request) => {
    const data = updateProfileSchema.parse(request.body)
    const update: {
      firstName?: string
      lastName?: string
      phoneE164?: string
      profilePhotoUrl?: string | null
    } = {}

    if (data.firstName) update.firstName = data.firstName
    if (data.lastName) update.lastName = data.lastName
    if (data.phone) update.phoneE164 = toE164(data.phone)!
    if (data.profilePhotoUrl !== undefined) update.profilePhotoUrl = data.profilePhotoUrl

    await prisma.user.update({ where: { id: request.user!.id }, data: update })
    return { user: await currentUserDto(request.user!.id) }
  })

  app.patch('/me/location', { preHandler: authenticate }, async (request) => {
    const data = locationSchema.parse(request.body)
    const reference = generateReference(data.buildingNumber, data.roomNumber, data.floor)
    const locationData = {
      site: data.site,
      buildingNumber: data.buildingNumber,
      roomNumber: data.roomNumber,
      floor: data.floor,
      reference,
    }

    const account = await prisma.user.findUnique({
      where: { id: request.user!.id },
      select: { locationId: true, establishmentId: true, store: { select: { id: true, locationId: true } } },
    })
    if (!account || account.establishmentId !== '2e1e0000-0000-4000-8000-000000000001') {
      throw new HttpError(403, 'LOCATION_NOT_APPLICABLE', 'La localisation de résidence est réservée aux étudiants de 2iE.')
    }

    await prisma.$transaction(async (tx) => {
      let locationId = account.locationId
      if (locationId) {
        await tx.location.update({ where: { id: locationId }, data: locationData })
      } else {
        const createdLocation = await tx.location.create({ data: locationData })
        locationId = createdLocation.id
        await tx.user.update({ where: { id: request.user!.id }, data: { location: { connect: { id: locationId } } } })
      }

      if (account.store) {
        if (account.store.locationId) {
          await tx.location.update({ where: { id: account.store.locationId }, data: locationData })
        } else {
          const storeLocation = await tx.location.create({ data: locationData })
          await tx.store.update({ where: { id: account.store.id }, data: { location: { connect: { id: storeLocation.id } } } })
        }
      }
    })

    return { user: await currentUserDto(request.user!.id) }
  })

  app.patch('/me/store', { preHandler: [authenticate, authorize('MERCHANT')] }, async (request) => {
    const store = await prisma.store.findUnique({ where: { ownerId: request.user!.id }, select: { approvalStatus: true } })
    if (!store || store.approvalStatus !== 'APPROVED') {
      throw new HttpError(403, 'MERCHANT_NOT_APPROVED', 'La boutique sera modifiable après validation administrative.')
    }
    const data = updateStoreSchema.parse(request.body)
    const update: {
      name?: string
      description?: string
      logoUrl?: string | null
      coverUrl?: string | null
      deliveryModes?: DeliveryMode[]
    } = {}

    if (data.name) update.name = data.name
    if (data.description) update.description = data.description
    if (data.logoUrl !== undefined) update.logoUrl = data.logoUrl
    if (data.deliveryModes) update.deliveryModes = data.deliveryModes

    await prisma.store.update({ where: { ownerId: request.user!.id }, data: update })
    return { user: await currentUserDto(request.user!.id) }
  })

  app.post('/me/photo', { preHandler: authenticate, config: { rateLimit: { max: 10, timeWindow: '1 hour', keyGenerator: (request) => request.cookies.refresh_token ? `session:${createHash('sha256').update(request.cookies.refresh_token).digest('hex')}` : request.ip } } }, async (request) => {
    const part = await request.file({ limits: { fileSize: config.maxPhotoBytes, files: 1 } })
    if (!part) throw new HttpError(400, 'MISSING_FILE', 'Aucune image reçue.')

    const fields = part.fields as Record<string, { value: string }> | undefined
    const kind = fields?.kind?.value ?? 'profile'
    if (!['profile', 'logo', 'cover'].includes(kind)) {
      throw new HttpError(400, 'INVALID_PHOTO_KIND', 'Type de photo invalide.')
    }
    if ((kind === 'logo' || kind === 'cover') && request.user!.role !== 'MERCHANT') {
      throw new HttpError(403, 'FORBIDDEN', 'Seul un commerçant peut modifier les visuels de sa boutique.')
    }

    const stored = await storeOptimizedImage(await part.toBuffer(), part.mimetype)

    if (kind === 'logo' || kind === 'cover') {
      const store = await prisma.store.findUnique({ where: { ownerId: request.user!.id }, select: { approvalStatus: true } })
      if (!store || store.approvalStatus !== 'APPROVED') {
        throw new HttpError(403, 'MERCHANT_NOT_APPROVED', 'Les visuels de la boutique seront modifiables après validation administrative.')
      }
      await prisma.store.update({ where: { ownerId: request.user!.id }, data: kind === 'logo' ? { logoUrl: stored.url } : { coverUrl: stored.url } })
    } else {
      await prisma.user.update({ where: { id: request.user!.id }, data: { profilePhotoUrl: stored.url } })
    }

    return { url: stored.url, user: await currentUserDto(request.user!.id) }
  })
}
