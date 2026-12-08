import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Store } from 'lucide-react'
import { assetUrl } from '../../lib/auth'
import type { Listing } from '../../lib/market'

export function HomeDiscoverySection({
  listings,
}: {
  listings: Listing[]
}) {
  const stores = Array.from(
    new Map(listings.map((listing) => [listing.store.id, { ...listing.store }])).values(),
  ).slice(0, 24)
  const [failedStoreImages, setFailedStoreImages] = useState<string[]>([])

  if (!stores.length) return null

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
      {stores.map((store) => {
        const imageCandidates = [store.coverUrl, store.logoUrl].filter((url): url is string => Boolean(url?.trim()))
        const activeImage = imageCandidates.find((url) => !failedStoreImages.includes(store.id + '|' + url)) ?? null
        const imageSrc = activeImage ? (assetUrl(activeImage) ?? activeImage) : null
        return (
          <Link key={store.id} to="/boutique/$slug" params={{ slug: store.slug }}
            className="group flex min-w-0 flex-col items-center gap-2 rounded-2xl bg-white p-0 text-center transition hover:-translate-y-1 hover:shadow-md">
            <span className="relative aspect-square w-full overflow-hidden rounded-2xl bg-neutral-100">
              {imageSrc ? (
                <img src={imageSrc} alt={store.name} loading="lazy" decoding="async"
                  onError={() => activeImage && setFailedStoreImages((current) => current.includes(store.id + '|' + activeImage) ? current : [...current, store.id + '|' + activeImage])}
                  className="h-full w-full object-cover" />
              ) : <span className="flex h-full w-full items-center justify-center text-neutral-400"><Store className="h-8 w-8" aria-hidden="true" /></span>}
            </span>
            <span className="w-full truncate text-xs font-extrabold text-ink sm:text-sm">{store.name}</span>
          </Link>
        )
      })}
    </div>
  )
}
