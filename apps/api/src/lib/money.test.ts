import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { formatCentsAsFcfa, formatFcfaAmount, formatSasPayAmount } from './money'

test('formats order and ticket amounts from stored centimes as FCFA', () => {
  assert.equal(formatCentsAsFcfa(125000), '1 250 FCFA')
  assert.equal(formatCentsAsFcfa(500), '5 FCFA')
  assert.equal(formatCentsAsFcfa(0), '0 FCFA')
})

test('keeps subscription amounts already expressed in whole FCFA', () => {
  assert.equal(formatFcfaAmount(500), '500 FCFA')
  assert.equal(formatFcfaAmount(5500), '5 500 FCFA')
})

test('formats SasPay amounts using the storage unit of each payment purpose', () => {
  assert.equal(formatSasPayAmount(125000, 'STORE_ORDER_GROUP'), '1 250 FCFA')
  assert.equal(formatSasPayAmount(1000, 'EVENT_TICKET_SALE'), '1 000 FCFA')
  assert.equal(formatSasPayAmount(125000, 'EVENT_STAND_SALE'), '1 250 FCFA')
  assert.equal(formatSasPayAmount(1000, 'EVENT_CREATION_FEE'), '1 000 FCFA')
  assert.equal(formatSasPayAmount(500, 'MERCHANT_SUBSCRIPTION'), '500 FCFA')
  assert.equal(formatSasPayAmount(100, 'EVENT_TICKET_LOT'), '100 FCFA')
})
