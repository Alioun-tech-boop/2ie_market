import test from 'node:test'
import assert from 'node:assert/strict'
import { httpsUrlSchema } from './securityValidation'

test('accepts HTTPS URLs without embedded credentials', () => {
  assert.equal(httpsUrlSchema.safeParse('https://cdn.example.com/event.webp').success, true)
})

test('rejects HTTP, javascript URLs, and URLs with embedded credentials', () => {
  for (const value of [
    'http://cdn.example.com/event.webp',
    'javascript:alert(1)',
    'https://user:password@cdn.example.com/event.webp',
  ]) {
    assert.equal(httpsUrlSchema.safeParse(value).success, false, value)
  }
})
