import test from 'node:test'
import assert from 'node:assert/strict'

process.env.JWT_SECRET ??= 'unit-test-jwt-secret-that-is-long-enough-123456789'
const { config } = await import('../config')
const { createSasPayCheckout } = await import('./saspay')

const originalFetch = globalThis.fetch
const originalKey = config.saspayApiKey
const originalBase = config.saspayBaseUrl
const input = {
  amount: 1250,
  description: 'Studify test payment',
  customerName: 'Test Buyer',
  customerEmail: 'buyer@example.test',
  customerPhone: '+22670000000',
  returnUrl: 'https://studify-bf.netlify.app/commandes',
  metadata: { purpose: 'STORE_ORDER_GROUP', record_id: 'order-group-test' },
}

function setupFetch(handler: typeof fetch) {
  globalThis.fetch = handler
}

test('refuses checkout when the SasPay API key is absent', async () => {
  config.saspayApiKey = ''
  await assert.rejects(createSasPayCheckout(input), (error: any) => error.code === 'SASPAY_NOT_CONFIGURED')
})

test('rejects non-SasPay or non-HTTPS API endpoints before making a request', async () => {
  config.saspayApiKey = 'test-key'
  config.saspayBaseUrl = 'http://attacker.example'
  let called = false
  setupFetch((async () => { called = true; return new Response('{}') }) as typeof fetch)
  await assert.rejects(createSasPayCheckout(input), (error: any) => error.code === 'SASPAY_ENDPOINT_INVALID')
  assert.equal(called, false)
})

test('sends a server-calculated XOF checkout and accepts a valid SasPay response', async () => {
  config.saspayApiKey = 'test-key'
  config.saspayBaseUrl = 'https://sandbox-api.saspay.me'
  let capturedUrl = ''
  let capturedInit: RequestInit | undefined
  setupFetch((async (url, init) => {
    capturedUrl = String(url)
    capturedInit = init
    return new Response(JSON.stringify({ success: true, data: { id: 'session-123', checkout_url: 'https://checkout.saspay.me/pay/session-123' } }), { status: 201 })
  }) as typeof fetch)
  const result = await createSasPayCheckout(input)
  assert.deepEqual(result, { sessionId: 'session-123', checkoutUrl: 'https://checkout.saspay.me/pay/session-123' })
  assert.equal(capturedUrl, 'https://sandbox-api.saspay.me/api/v1/checkout-sessions/')
  assert.equal((capturedInit?.headers as Record<string, string>).Authorization, 'Bearer test-key')
  const payload = JSON.parse(String(capturedInit?.body))
  assert.equal(payload.amount, '1250.00')
  assert.equal(payload.currency, 'XOF')
  assert.equal(payload.country, 'BF')
  assert.deepEqual(payload.metadata, input.metadata)
})

test('rejects provider errors and malformed success responses', async () => {
  config.saspayApiKey = 'test-key'
  config.saspayBaseUrl = 'https://sandbox-api.saspay.me'
  setupFetch((async () => new Response(JSON.stringify({ success: false, error: { message: 'Rejected by provider' } }), { status: 400 })) as typeof fetch)
  await assert.rejects(createSasPayCheckout(input), (error: any) => error.code === 'SASPAY_CHECKOUT_FAILED')
  setupFetch((async () => new Response('{invalid json', { status: 200 })) as typeof fetch)
  await assert.rejects(createSasPayCheckout(input), (error: any) => error.code === 'SASPAY_CHECKOUT_UNCERTAIN')
  setupFetch((async () => new Response(JSON.stringify({ error: { message: 'Temporary provider failure' } }), { status: 503 })) as typeof fetch)
  await assert.rejects(createSasPayCheckout(input), (error: any) => error.code === 'SASPAY_CHECKOUT_UNCERTAIN')
})

test('rejects checkout URLs outside the trusted SasPay domain', async () => {
  config.saspayApiKey = 'test-key'
  config.saspayBaseUrl = 'https://sandbox-api.saspay.me'
  setupFetch((async () => new Response(JSON.stringify({ success: true, data: { id: 'session-123', checkout_url: 'https://evil.example/pay' } }), { status: 200 })) as typeof fetch)
  await assert.rejects(createSasPayCheckout(input), (error: any) => error.code === 'SASPAY_CHECKOUT_UNCERTAIN')
})

test('does not retry an uncertain network failure that could have created a session', async () => {
  config.saspayApiKey = 'test-key'
  config.saspayBaseUrl = 'https://sandbox-api.saspay.me'
  let calls = 0
  setupFetch((async () => { calls += 1; throw new Error('socket timeout') }) as typeof fetch)
  await assert.rejects(createSasPayCheckout(input), (error: any) => error.code === 'SASPAY_CHECKOUT_UNCERTAIN')
  assert.equal(calls, 1)
})

test('restores process globals after the suite', () => {
  globalThis.fetch = originalFetch
  config.saspayApiKey = originalKey
  config.saspayBaseUrl = originalBase
  assert.equal(typeof globalThis.fetch, 'function')
})
