import { createHash } from 'node:crypto'
import type { FastifyRequest } from 'fastify'
import { prisma } from './prisma'

type SecuritySeverity = 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

function sha256(value: string | null | undefined): string | null {
  if (!value) return null
  return createHash('sha256').update(value).digest('hex')
}

export async function recordSecurityEvent(
  request: FastifyRequest,
  input: {
    eventType: string
    actorId?: string | null
    email?: string | null
    riskScore?: number
    severity?: SecuritySeverity
    details?: Record<string, string | number | boolean | null>
  },
): Promise<void> {
  try {
    const ipHash = sha256(request.ip)
    const emailHash = sha256(input.email?.trim().toLowerCase())
    const userAgent = request.headers['user-agent']?.slice(0, 300) ?? null
    let riskScore = Math.max(0, Math.min(100, input.riskScore ?? 0))
    let severity: SecuritySeverity = input.severity ?? 'INFO'

    if (input.eventType === 'AUTH_LOGIN_FAILED' && ipHash && emailHash) {
      const since = new Date(Date.now() - 15 * 60 * 1000)
      const recentFailures = await prisma.securityEvent.count({
        where: { eventType: 'AUTH_LOGIN_FAILED', ipHash, emailHash, createdAt: { gte: since } },
      })
      if (recentFailures >= 9) { riskScore = 95; severity = 'CRITICAL' }
      else if (recentFailures >= 4) { riskScore = 80; severity = 'HIGH' }
      else { riskScore = 25; severity = 'LOW' }
    }

    await prisma.securityEvent.create({
      data: {
        actorId: input.actorId ?? null,
        eventType: input.eventType,
        severity,
        riskScore,
        ipHash,
        emailHash,
        userAgent,
        details: input.details ?? undefined,
      },
    })
  } catch (error) {
    // Security telemetry must never make authentication or a user action unavailable.
    request.log.warn({ err: error, eventType: input.eventType }, 'Could not persist security event')
  }
}
