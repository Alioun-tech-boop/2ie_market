import { createHmac, timingSafeEqual } from 'node:crypto'

/** Verifies SasPay's HMAC-SHA256 signature over `timestamp.rawBody`. */
export function verifySasPayWebhookSignature(
  rawBody: Buffer,
  signature: string,
  timestamp: string,
  secret: string,
  nowMs = Date.now(),
): boolean {
  if (!secret || !/^\\d{10,}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(signature)) return false
  const seconds = Number(timestamp)
  if (!Number.isSafeInteger(seconds) || Math.abs(Math.floor(nowMs / 1000) - seconds) > 300) return false
  const expected = createHmac('sha256', secret).update(timestamp).update('.').update(rawBody).digest()
  const supplied = Buffer.from(signature, 'hex')
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}
