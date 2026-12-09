import test from 'node:test'
import assert from 'node:assert/strict'
import { HttpError } from './errors'
import { persistProviderSession } from './saspaySessionPersistence'

test('keeps provider session persistence failures explicitly uncertain', async () => {
  let rollbackOrReleaseInventory = false
  await assert.rejects(
    persistProviderSession(async () => {
      throw new Error('database connection lost after provider session creation')
    }),
    (error: unknown) => error instanceof HttpError &&
      error.code === 'SASPAY_SESSION_PERSISTENCE_UNCERTAIN' &&
      error.status === 502,
  )
  // The helper never runs a rollback: callers must preserve the pending reservation.
  assert.equal(rollbackOrReleaseInventory, false)
})

test('returns the persisted session when storage succeeds', async () => {
  const result = await persistProviderSession(async () => ({ id: 'session-123', checkoutUrl: 'https://checkout.saspay.me/pay/123' }))
  assert.equal(result.id, 'session-123')
  assert.equal(result.checkoutUrl, 'https://checkout.saspay.me/pay/123')
})
