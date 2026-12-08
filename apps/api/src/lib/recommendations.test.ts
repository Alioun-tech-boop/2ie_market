import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activityWeight, rankRecommendations, type RecommendationCandidate, type RecommendationProfile } from './recommendations'

const now = new Date('2026-12-08T00:00:00.000Z')
const candidate = (id: string, categoryId: string, storeId = id, viewsCount = 0): RecommendationCandidate => ({
  id, categoryId, storeId, type: 'PHYSICAL', publishedAt: now, viewsCount, isFeatured: false,
})
const emptyProfile = (): RecommendationProfile => ({
  categories: new Map(), types: new Map(), stores: new Map(), recentlyViewed: new Set(),
})

test('cold start returns fresh and popular candidates without requiring a profile', () => {
  const items = [candidate('a', 'cat-a', 'store-a', 1), candidate('b', 'cat-b', 'store-b', 20)]
  assert.deepEqual(rankRecommendations(items, emptyProfile(), 2, now).map((item) => item.id), ['b', 'a'])
})

test('category preference influences ranking', () => {
  const profile = emptyProfile()
  profile.categories.set('cat-favorite', 10)
  const items = [candidate('other', 'other'), candidate('preferred', 'cat-favorite')]
  assert.equal(rankRecommendations(items, profile, 1, now)[0]?.id, 'preferred')
})

test('ranking diversifies repeated categories and stores', () => {
  const profile = emptyProfile()
  profile.categories.set('cat-a', 10)
  profile.categories.set('cat-b', 9)
  const items = [
    candidate('a1', 'cat-a', 'store-a'),
    candidate('a2', 'cat-a', 'store-a'),
    candidate('b1', 'cat-b', 'store-b'),
  ]
  const ranked = rankRecommendations(items, profile, 3, now)
  assert.equal(ranked[0]?.id, 'a1')
  assert.equal(ranked[1]?.id, 'b1')
})

test('recently viewed listings receive a penalty', () => {
  const profile = emptyProfile()
  profile.recentlyViewed.add('seen')
  const items = [candidate('seen', 'cat-a', 'store-a', 100), candidate('fresh', 'cat-a', 'store-b')]
  assert.equal(rankRecommendations(items, profile, 1, now)[0]?.id, 'fresh')
})

test('activity weight decays with a 21-day half-life', () => {
  assert.equal(activityWeight(8, new Date(now.getTime() - 21 * 86_400_000), now), 4)
})
