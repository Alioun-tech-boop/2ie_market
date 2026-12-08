export interface RecommendationCandidate {
  id: string
  categoryId: string | null
  type: string
  storeId: string
  publishedAt: Date | null
  viewsCount: number
  isFeatured: boolean
}

export interface RecommendationProfile {
  categories: Map<string, number>
  types: Map<string, number>
  stores: Map<string, number>
  recentlyViewed: Set<string>
}

function normalized(value: number, maximum: number): number {
  return maximum > 0 ? Math.min(1, value / maximum) : 0
}

/** Classe un petit lot de candidats avec diversification gloutonne déterministe. */
export function rankRecommendations<T extends RecommendationCandidate>(
  candidates: T[],
  profile: RecommendationProfile,
  limit: number,
  now = new Date(),
): T[] {
  if (limit <= 0 || candidates.length === 0) return []

  const maxCategory = Math.max(0, ...profile.categories.values())
  const maxType = Math.max(0, ...profile.types.values())
  const maxStore = Math.max(0, ...profile.stores.values())
  const score = (item: T) => {
    const ageDays = item.publishedAt
      ? Math.max(0, (now.getTime() - item.publishedAt.getTime()) / 86_400_000)
      : 90
    const freshness = Math.exp(-ageDays / 45)
    return (
      6 * normalized(item.categoryId ? (profile.categories.get(item.categoryId) ?? 0) : 0, maxCategory) +
      1.5 * normalized(profile.types.get(item.type) ?? 0, maxType) +
      2 * normalized(profile.stores.get(item.storeId) ?? 0, maxStore) +
      0.9 * freshness +
      0.12 * Math.log1p(Math.max(0, item.viewsCount)) +
      (item.isFeatured ? 0.25 : 0) -
      (profile.recentlyViewed.has(item.id) ? 1.25 : 0)
    )
  }

  const remaining = candidates.map((item) => ({ item, base: score(item) }))
  const selected: T[] = []
  const categoryCounts = new Map<string, number>()
  const storeCounts = new Map<string, number>()

  while (remaining.length > 0 && selected.length < limit) {
    let bestIndex = 0
    let bestScore = Number.NEGATIVE_INFINITY
    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index]!
      const categoryCount = candidate.item.categoryId
        ? categoryCounts.get(candidate.item.categoryId) ?? 0
        : 0
      const storeCount = storeCounts.get(candidate.item.storeId) ?? 0
      const diversityPenalty = categoryCount * 0.85 + storeCount * 0.55
      const adjusted = candidate.base - diversityPenalty
      if (
        adjusted > bestScore ||
        (adjusted === bestScore &&
          (candidate.item.publishedAt?.getTime() ?? 0) >
            (remaining[bestIndex]?.item.publishedAt?.getTime() ?? 0))
      ) {
        bestScore = adjusted
        bestIndex = index
      }
    }

    const [chosen] = remaining.splice(bestIndex, 1)
    if (!chosen) break
    selected.push(chosen.item)
    if (chosen.item.categoryId) {
      categoryCounts.set(chosen.item.categoryId, (categoryCounts.get(chosen.item.categoryId) ?? 0) + 1)
    }
    storeCounts.set(chosen.item.storeId, (storeCounts.get(chosen.item.storeId) ?? 0) + 1)
  }

  return selected
}

/** Décroissance exponentielle : poids divisé par deux tous les 21 jours. */
export function activityWeight(baseWeight: number, occurredAt: Date, now = new Date()): number {
  const ageDays = Math.max(0, (now.getTime() - occurredAt.getTime()) / 86_400_000)
  return baseWeight * Math.pow(0.5, ageDays / 21)
}
