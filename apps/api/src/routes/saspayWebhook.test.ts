import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import Fastify from 'fastify'

process.env.JWT_SECRET ??= 'unit-test-jwt-secret-that-is-long-enough-123456789'
const { config } = await import('../config')
const { saspayWebhookRoutes } = await import('./saspayWebhook')

const secret = 'webhook-route-test-secret'
config.saspayWebhookSecret = secret

function makeHarness(options: { withStock?: boolean; transactionError?: Error } = {}) {
  const group: any = {
    id: 'order-group-1',
    reference: 'STU-TEST-001',
    paymentStatus: 'PENDING',
    totalCents: 2500,
    status: 'PENDING',
    orders: options.withStock ? [{
      id: 'order-1',
      status: 'PENDING',
      items: [{ listingId: 'listing-1', quantity: 2 }],
      store: { name: 'Test shop', ownerId: 'seller-1' },
      orderNumber: 'STU-TEST-001-01',
      totalCents: 2500,
      snapshotClientName: 'Buyer',
    }] : [],
  }
  const state = { ledgerWrites: 0, webhookWrites: 0, stockRestored: 0, orderCancelled: 0, transactionCalls: 0, isolation: '', receipts: 0 }
  let queue = Promise.resolve()
  const tx: any = {
    orderGroup: {
      findUnique: async () => group,
      update: async ({ data }: any) => Object.assign(group, data),
    },
    order: {
      updateMany: async () => { state.orderCancelled += 1; return { count: 1 } },
    },
    listing: {
      updateMany: async () => { state.stockRestored += 1; return { count: 1 } },
    },
    paymentLedgerEntry: { upsert: async () => { state.ledgerWrites += 1 } },
    sasPayWebhookEvent: { create: async () => { state.webhookWrites += 1 } },
  }
  const fakePrisma: any = {
    $transaction: async (callback: (tx: any) => Promise<unknown>, transactionOptions: any) => {
      const previous = queue
      let release!: () => void
      queue = new Promise<void>((resolve) => { release = resolve })
      await previous
      state.transactionCalls += 1
      state.isolation = transactionOptions?.isolationLevel
      try {
        if (options.transactionError) throw options.transactionError
        return await callback(tx)
      } finally {
        release()
      }
    },
    orderGroup: { findUnique: async () => ({ ...group, client: { email: 'buyer@example.com', firstName: 'Buyer' } }) },
  }
  return { group, state, fakePrisma }
}

function signedPayload(event = 'transaction.success', data: Record<string, unknown> = {}) {
  const payload = {
    event,
    data: {
      id: 'saspay-tx-001',
      status: event === 'transaction.success' ? 'SUCCESS' : 'FAILED',
      amount: '2500',
      currency: 'XOF',
      metadata: { purpose: 'STORE_ORDER_GROUP', record_id: 'order-group-1' },
      ...data,
    },
  }
  const raw = Buffer.from(JSON.stringify(payload))
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = createHmac('sha256', secret).update(timestamp).update('.').update(raw).digest('hex')
  return { raw, timestamp, signature }
}

async function makeApp(fakePrisma: any, onReceipt: () => void = () => undefined) {
  const app = Fastify({ logger: false })
  await saspayWebhookRoutes(app, {
    prisma: fakePrisma,
    publishNotification: () => undefined,
    sendNewOrderEmail: async () => undefined,
    sendSubscriptionRenewalEmail: async () => undefined,
    sendTicketPaymentEmail: async () => undefined,
    sendSasPayTransactionEmail: async () => { onReceipt() },
  })
  return app
}

async function postWebhook(app: ReturnType<typeof Fastify>, signed = signedPayload()) {
  return app.inject({
    method: 'POST',
    url: '/webhooks/saspay',
    headers: {
      'content-type': 'application/json',
      'x-webhook-timestamp': signed.timestamp,
      'x-webhook-signature': signed.signature,
    },
    payload: signed.raw,
  })
}

test('confirms a pending store order exactly once and uses Serializable isolation', async () => {
  const harness = makeHarness()
  const app = await makeApp(harness.fakePrisma)
  try {
    const response = await postWebhook(app)
    assert.equal(response.statusCode, 200)
    assert.equal(harness.group.paymentStatus, 'PAID')
    assert.equal(harness.group.providerTransactionId, 'saspay-tx-001')
    assert.equal(harness.state.ledgerWrites, 1)
    assert.equal(harness.state.webhookWrites, 1)
    assert.equal(harness.state.isolation, 'Serializable')
  } finally { await app.close() }
})

test('acknowledges a replay without duplicating ledger or webhook records', async () => {
  const harness = makeHarness()
  const app = await makeApp(harness.fakePrisma)
  try {
    const signed = signedPayload()
    const first = await postWebhook(app, signed)
    const replay = await postWebhook(app, signed)
    assert.equal(first.statusCode, 200)
    assert.equal(replay.statusCode, 200)
    assert.equal(harness.state.ledgerWrites, 1)
    assert.equal(harness.state.webhookWrites, 1)
  } finally { await app.close() }
})

test('sends one SasPay receipt to the buyer and never resends it on webhook replay', async () => {
  const harness = makeHarness()
  const app = await makeApp(harness.fakePrisma, () => { harness.state.receipts += 1 })
  try {
    const signed = signedPayload()
    const first = await postWebhook(app, signed)
    const replay = await postWebhook(app, signed)
    assert.equal(first.statusCode, 200)
    assert.equal(replay.statusCode, 200)
    assert.equal(harness.state.receipts, 1)
  } finally { await app.close() }
})

test('serializes concurrent callbacks so only one transaction mutates the order', async () => {
  const harness = makeHarness()
  const app = await makeApp(harness.fakePrisma)
  try {
    const signed = signedPayload()
    const responses = await Promise.all([
      postWebhook(app, signed),
      postWebhook(app, signed),
    ])
    assert.deepEqual(responses.map((response) => response.statusCode), [200, 200])
    assert.equal(harness.state.ledgerWrites, 1)
    assert.equal(harness.state.webhookWrites, 1)
    assert.equal(harness.group.paymentStatus, 'PAID')
  } finally { await app.close() }
})

test('does not mutate an order when the provider amount does not match', async () => {
  const harness = makeHarness()
  const app = await makeApp(harness.fakePrisma)
  try {
    const response = await postWebhook(app, signedPayload('transaction.success', { amount: '2499' }))
    assert.equal(response.statusCode, 200)
    assert.equal(harness.group.paymentStatus, 'PENDING')
    assert.equal(harness.state.ledgerWrites, 0)
    assert.equal(harness.state.webhookWrites, 0)
  } finally { await app.close() }
})

test('failed payment cancels the order and restores reserved stock once', async () => {
  const harness = makeHarness({ withStock: true })
  const app = await makeApp(harness.fakePrisma)
  try {
    const response = await postWebhook(app, signedPayload('transaction.failed', { status: 'FAILED' }))
    assert.equal(response.statusCode, 200)
    assert.equal(harness.group.paymentStatus, 'FAILED')
    assert.equal(harness.group.status, 'CANCELLED')
    assert.equal(harness.state.orderCancelled, 1)
    assert.equal(harness.state.stockRestored, 1)
    assert.equal(harness.state.ledgerWrites, 1)
    assert.equal(harness.state.webhookWrites, 1)
  } finally { await app.close() }
})

test('rejects an invalid signature before opening a database transaction', async () => {
  const harness = makeHarness()
  const app = await makeApp(harness.fakePrisma)
  try {
    const signed = signedPayload()
    const response = await postWebhook(app, { ...signed, signature: '0'.repeat(64) })
    assert.equal(response.statusCode, 403)
    assert.equal(harness.state.transactionCalls, 0)
  } finally { await app.close() }
})

test('returns retryable server error when the transaction fails', async () => {
  const harness = makeHarness({ transactionError: new Error('serialization conflict') })
  const app = await makeApp(harness.fakePrisma)
  try {
    const response = await postWebhook(app)
    assert.equal(response.statusCode, 500)
    assert.equal(harness.group.paymentStatus, 'PENDING')
    assert.equal(harness.state.ledgerWrites, 0)
    assert.equal(harness.state.webhookWrites, 0)
  } finally { await app.close() }
})
