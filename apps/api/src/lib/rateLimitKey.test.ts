import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeClientNetwork } from './rateLimitKey'

test('normalizes IPv4 addresses', () => {
  assert.equal(normalizeClientNetwork('192.0.2.10'), 'ipv4:192.0.2.10')
})

test('groups IPv6 addresses in the same /64', () => {
  assert.equal(normalizeClientNetwork('2001:db8:abcd:12::1'), 'ipv6:2001:db8:abcd:12::/64')
  assert.equal(normalizeClientNetwork('2001:db8:abcd:12:ffff::9'), 'ipv6:2001:db8:abcd:12::/64')
})

test('normalizes IPv4-mapped IPv6 addresses as IPv4', () => {
  assert.equal(normalizeClientNetwork('::ffff:192.0.2.10'), 'ipv4:192.0.2.10')
})

test('does not derive a network identity from malformed input', () => {
  assert.equal(normalizeClientNetwork('forged, 192.0.2.1'), 'unknown')
  assert.equal(normalizeClientNetwork(''), 'unknown')
})
