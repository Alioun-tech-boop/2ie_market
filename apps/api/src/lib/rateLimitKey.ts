import { createHash } from 'node:crypto'
import ipaddr from 'ipaddr.js'
import { verifyAccessToken } from './tokens'

/**
 * Normalise l'adresse réseau observée par le socket HTTP.
 * N'accepte volontairement aucun en-tête fourni par le client.
 */
export function normalizeClientNetwork(ip: string): string {
  if (ipaddr.IPv6.isValid(ip)) {
    const address = ipaddr.IPv6.parse(ip)
    if (address.isIPv4MappedAddress()) {
      return `ipv4:${address.toIPv4Address().toString()}`
    }
    const prefix64 = address.parts.slice(0, 4).map((part) => part.toString(16)).join(':')
    return `ipv6:${prefix64}::/64`
  }
  if (ipaddr.IPv4.isValid(ip)) {
    return `ipv4:${ipaddr.IPv4.parse(ip).toString()}`
  }
  return 'unknown'
}

type RateLimitRequest = {
  cookies?: { access_token?: string; refresh_token?: string }
  ip: string
  body?: unknown
}

/**
 * Prefer a verified account identity over network address. VPN/IP rotation
 * therefore does not reset an authenticated user's quota. For unauthenticated
 * auth flows, use a one-way hash of the submitted email; IP remains a secondary
 * fallback for anonymous requests without a stable identifier.
 */
export function rateLimitIdentity(request: RateLimitRequest): string {
  const accessToken = request.cookies?.access_token
  if (accessToken) {
    try {
      return `user:${verifyAccessToken(accessToken)}`
    } catch {
      // Expired or invalid access tokens fall through to the refresh/session key.
    }
  }

  const refreshToken = request.cookies?.refresh_token
  if (refreshToken) {
    return `session:${createHash('sha256').update(refreshToken).digest('hex')}`
  }

  const body = request.body
  if (body && typeof body === 'object' && 'email' in body && typeof (body as {email?: unknown}).email === 'string') {
    const email = (body as {email: string}).email.trim().toLowerCase()
    if (email.length > 0 && email.length <= 160) {
      return `email:${createHash('sha256').update(email).digest('hex')}`
    }
  }

  return `network:${normalizeClientNetwork(request.ip)}`
}
