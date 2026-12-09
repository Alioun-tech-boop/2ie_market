import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { verifySasPayWebhookSignature } from './saspayWebhookSecurity'

const secret = 'unit-test-webhook-secret'
const body = Buffer.from(JSON.stringify({ event: 'transaction.success', data: { id: 'tx-1' } }))
const now = 1_800_000_000_000
const timestamp = String(Math.floor(now / 1000))
const sign = (ts = timestamp, raw = body) => createHmac('sha256', secret).update(ts).update('.').update(raw).digest('hex')

test('accepts a valid SasPay HMAC signature', () => {
  assert.equal(verifySasPayWebhookSignature(body, sign(), timestamp, secret, now), true)
})

test('rejects a body altered after signing', () => {
  assert.equal(verifySasPayWebhookSignature(Buffer.from(body.toString() + ' '), sign(), timestamp, secret, now), false)
})

test('rejects a signature generated with another secret', () => {
  const wrong = createHmac('sha256', 'wrong-secret').update(timestamp).update('.').update(body).digest('hex')
  assert.equal(verifySasPayWebhookSignature(body, wrong, timestamp, secret, now), false)
})

test('rejects timestamps outside the five-minute replay window', () => {
  const stale = String(Number(timestamp) - 301)
  assert.equal(verifySasPayWebhookSignature(body, sign(stale), stale, secret, now), false)
})

test('rejects malformed timestamps, signatures, and missing secrets', () => {
  assert.equal(verifySasPayWebhookSignature(body, sign(), 'not-a-timestamp', secret, now), false)
  assert.equal(verifySasPayWebhookSignature(body, 'abc', timestamp, secret, now), false)
  assert.equal(verifySasPayWebhookSignature(body, sign(), timestamp, '', now), false)
})

test('accepts timestamps exactly on the five-minute boundary', () => {
  const boundary = String(Number(timestamp) - 300)
  assert.equal(verifySasPayWebhookSignature(body, sign(boundary), boundary, secret, now), true)
})
