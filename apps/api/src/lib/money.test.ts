import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { formatCentsAsFcfa, formatFcfaAmount } from './money'

test('formats order and ticket amounts from stored centimes as FCFA', () => {
  assert.equal(formatCentsAsFcfa(125000), '1 250 FCFA')
  assert.equal(formatCentsAsFcfa(500), '5 FCFA')
  assert.equal(formatCentsAsFcfa(0), '0 FCFA')
})

test('keeps subscription amounts already expressed in whole FCFA', () => {
  assert.equal(formatFcfaAmount(500), '500 FCFA')
  assert.equal(formatFcfaAmount(5500), '5 500 FCFA')
})
