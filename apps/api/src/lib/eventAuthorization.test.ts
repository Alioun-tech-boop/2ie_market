import assert from 'node:assert/strict'
import test from 'node:test'
import { canManageEvent } from './eventAuthorization'

test('establishment representative can manage events for their own establishment', () => {
  assert.equal(
    canManageEvent('rep-1', { id: 'school-1' }, { establishmentId: 'school-1', createdById: 'rep-2' }),
    true,
  )
})

test('establishment representative cannot manage another establishment event', () => {
  assert.equal(
    canManageEvent('rep-1', { id: 'school-1' }, { establishmentId: 'school-2', createdById: 'rep-1' }),
    false,
  )
})

test('independent representative can manage only their own independent event', () => {
  assert.equal(
    canManageEvent('rep-1', { id: null }, { establishmentId: null, createdById: 'rep-1' }),
    true,
  )
  assert.equal(
    canManageEvent('rep-1', { id: null }, { establishmentId: null, createdById: 'rep-2' }),
    false,
  )
})

test('independent representative cannot manage an establishment event', () => {
  assert.equal(
    canManageEvent('rep-1', { id: null }, { establishmentId: 'school-1', createdById: 'rep-1' }),
    false,
  )
})
