import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeClientNetwork, rateLimitIdentity } from './rateLimitKey'
import { signAccessToken } from './tokens'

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


test('refresh-session quota does not change when VPN IP changes', () => {
  const cookies = { access_token: 'invalid', refresh_token: 'same-session-token' }
  const first = rateLimitIdentity({ ip: '198.51.100.10', cookies })
  const second = rateLimitIdentity({ ip: '203.0.113.20', cookies })
  assert.equal(first, second)
  assert.match(first, /^session:[a-f0-9]{64}$/)
})

test('pre-authentication quota uses normalized hashed email', () => {
  const first = rateLimitIdentity({ ip: '198.51.100.10', body: { email: 'User@Example.com' } })
  const second = rateLimitIdentity({ ip: '203.0.113.20', body: { email: ' user@example.com ' } })
  assert.equal(first, second)
  assert.match(first, /^email:[a-f0-9]{64}$/)
  assert.equal(first.includes('user@example.com'), false)
})

test('scanner capability quota is hashed and independent from VPN IP', () => {
  const first = rateLimitIdentity({ ip: '198.51.100.10', params: { accessToken: 'scanner-secret' } })
  const second = rateLimitIdentity({ ip: '203.0.113.20', params: { accessToken: 'scanner-secret' } })
  assert.equal(first, second)
  assert.match(first, /^capability:[a-f0-9]{64}$/)
  assert.equal(first.includes('scanner-secret'), false)
})

test('verified account quota does not change when VPN IP changes', () => {
  const accessToken = signAccessToken('user-123')
  const first = rateLimitIdentity({ ip: '198.51.100.10', cookies: { access_token: accessToken } })
  const second = rateLimitIdentity({ ip: '203.0.113.20', cookies: { access_token: accessToken } })
  assert.equal(first, 'user:user-123')
  assert.equal(second, first)
})
