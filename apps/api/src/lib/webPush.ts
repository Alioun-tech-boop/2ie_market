import {
  createCipheriv,
  createECDH,
  createPrivateKey,
  createSign,
  createHmac,
  randomBytes,
} from 'node:crypto'
import { config } from '../config'
import { prisma } from './prisma'
import type { NotificationDto } from './notifications'

type StoredSubscription = {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

function decodeBase64Url(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
}

function encodeBase64Url(value: Buffer): string {
  return value.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function hmac(key: Buffer, value: Buffer): Buffer {
  return createHmac('sha256', key).update(value).digest()
}

function hkdfExpand(prk: Buffer, info: Buffer, length: number): Buffer {
  let previous: Buffer<ArrayBufferLike> = Buffer.alloc(0)
  let output: Buffer<ArrayBufferLike> = Buffer.alloc(0)
  let counter = 1
  while (output.length < length) {
    previous = hmac(prk, Buffer.concat([previous, info, Buffer.from([counter])]))
    output = Buffer.concat([output, previous])
    counter += 1
  }
  return output.subarray(0, length)
}

function vapidToken(endpoint: string): string {
  const publicBytes = decodeBase64Url(config.webPushPublicKey)
  if (publicBytes.length !== 65 || publicBytes[0] !== 4) throw new Error('WEB_PUSH_PUBLIC_KEY must be an uncompressed P-256 public key')
  const x = encodeBase64Url(publicBytes.subarray(1, 33))
  const y = encodeBase64Url(publicBytes.subarray(33, 65))
  const privateKey = createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', x, y, d: config.webPushPrivateKey },
    format: 'jwk',
  })
  const audience = new URL(endpoint).origin
  const header = encodeBase64Url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const payload = encodeBase64Url(Buffer.from(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: config.webPushSubject,
  })))
  const unsigned = `${header}.${payload}`
  const signer = createSign('SHA256')
  signer.update(unsigned)
  signer.end()
  const signature = signer.sign({ key: privateKey, dsaEncoding: 'ieee-p1363' })
  return `${unsigned}.${encodeBase64Url(signature)}`
}

function encryptPayload(subscription: StoredSubscription, payload: Buffer): Buffer {
  const userPublicKey = decodeBase64Url(subscription.p256dh)
  const authSecret = decodeBase64Url(subscription.auth)
  if (userPublicKey.length !== 65 || authSecret.length !== 16) throw new Error('Invalid Web Push subscription keys')

  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const serverPublicKey = ecdh.getPublicKey()
  const sharedSecret = ecdh.computeSecret(userPublicKey)

  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info\0', 'utf8'),
    userPublicKey,
    serverPublicKey,
  ])
  const keyPrk = hmac(authSecret, sharedSecret)
  const inputKeyMaterial = hkdfExpand(keyPrk, keyInfo, 32)

  const salt = randomBytes(16)
  const contentPrk = hmac(salt, inputKeyMaterial)
  const contentKey = hkdfExpand(contentPrk, Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16)
  const nonce = hkdfExpand(contentPrk, Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12)

  // RFC 8188 final-record delimiter.
  const plaintext = Buffer.concat([payload, Buffer.from([2])])
  const cipher = createCipheriv('aes-128-gcm', contentKey, nonce)
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()])

  const recordSize = Buffer.alloc(4)
  recordSize.writeUInt32BE(4096, 0)
  return Buffer.concat([salt, recordSize, Buffer.from([serverPublicKey.length]), serverPublicKey, ciphertext])
}

async function sendOne(subscription: StoredSubscription, notification: NotificationDto): Promise<boolean> {
  const endpoint = new URL(subscription.endpoint)
  const token = vapidToken(subscription.endpoint)
  const body = encryptPayload(subscription, Buffer.from(JSON.stringify({
    title: notification.title,
    body: notification.message,
    href: notification.href,
    tag: `studify-${notification.id}`,
  })))
  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${token}, k=${config.webPushPublicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'normal',
    },
    body,
  })
  if (response.status === 404 || response.status === 410) return false
  if (!response.ok) throw new Error(`Push service returned HTTP ${response.status} for ${endpoint.host}`)
  return true
}

export async function sendPushToUser(userId: string, notification: NotificationDto): Promise<void> {
  if (!config.webPushPublicKey || !config.webPushPrivateKey || !config.webPushSubject) return
  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  })
  await Promise.all(subscriptions.map(async (subscription) => {
    try {
      const active = await sendOne(subscription, notification)
      if (!active) await prisma.pushSubscription.deleteMany({ where: { id: subscription.id } })
    } catch (error) {
      // Une panne temporaire d'un fournisseur Push ne doit pas interrompre la commande.
      console.warn('[web-push] delivery failed:', error instanceof Error ? error.message : 'unknown error')
    }
  }))
}
