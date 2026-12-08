import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ImageOff } from 'lucide-react'
import { assetUrl } from '../../lib/auth'
import type { Listing } from '../../lib/market'
import { FavoriteButton } from './FavoriteButton'

const money = (amount: number) => new Intl.NumberFormat('fr-FR').format(amount / 100)

export function ListingCard({ listing, shape = 'square' }: { listing: Listing; shape?: 'square' | 'portrait' }) {
  const photo = assetUrl(listing.photos[0]?.thumbUrl ?? listing.photos[0]?.url)
  const [photoFailed, setPhotoFailed] = useState(false)
  const available = listing.availability === 'AVAILABLE'
  const isPromo = listing.originalPriceCents != null && listing.originalPriceCents > listing.priceCents

  return (
    <article className={`listing-card group relative min-w-0 self-start overflow-hidden rounded-2xl bg-slate-100 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-card lg:w-full ${shape === 'portrait' ? 'aspect-[4/5]' : 'aspect-square'}`}>
      <Link
        to="/annonce/$id"
        params={{ id: listing.id }}
        aria-label={`Voir ${listing.title}, ${money(listing.priceCents)} FCFA`}
        className="listing-card-link absolute inset-0 block focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand-500/40 lg:relative lg:flex lg:h-full lg:flex-col"
      >
        <span className="listing-card-photo absolute inset-0 block w-full overflow-hidden bg-neutral-100 lg:relative lg:inset-auto lg:aspect-[4/3] lg:flex-none">
          {photo && !photoFailed ? (
            <img
              src={photo}
              alt={listing.title}
              loading="lazy"
              decoding="async"
              onError={() => setPhotoFailed(true)}
              className="h-full w-full object-cover transition-transform duration-500 ease-premium group-hover:scale-105"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-neutral-100 text-neutral-400">
              <ImageOff className="h-9 w-9" aria-hidden="true" />
            </span>
          )}
          {isPromo && <span className="absolute left-3 top-3 rounded-full bg-black px-3 py-1.5 text-[10px] font-black uppercase tracking-wide text-white">Promo</span>}
          {listing.isFeatured && <span className="absolute bottom-3 left-3 rounded-full bg-white px-3 py-1.5 text-[10px] font-black text-black shadow-sm lg:bottom-auto lg:left-3 lg:top-12">À la une</span>}
          {!available && <span className="absolute bottom-3 right-3 rounded-full bg-black/80 px-3 py-1.5 text-[10px] font-bold text-white">Indisponible</span>}
        </span>

        {/* Mobile keeps the familiar image-overlay treatment. */}
        <span className="listing-card-mobile absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-3 pb-3 pt-16 sm:px-4 sm:pb-4 lg:hidden">
          <span className="line-clamp-2 block text-sm font-bold leading-snug text-white drop-shadow sm:text-base">{listing.title}</span>
          <span className="mt-1.5 flex flex-wrap items-baseline gap-2">
            {isPromo && <span className="text-xs font-bold text-red-300 line-through">{money(listing.originalPriceCents!)} F</span>}
            <span className={isPromo ? 'text-sm font-black text-emerald-300 drop-shadow sm:text-base' : 'text-sm font-extrabold text-white drop-shadow sm:text-base'}>{money(listing.priceCents)} FCFA</span>
          </span>
          {listing.store.establishment && <span className="mt-1 block text-[10px] font-semibold text-white/85">{listing.store.establishment.acronym ?? listing.store.establishment.name}</span>}
        </span>

        {/* Desktop moves all product information into a separate white area below the photo. */}
        <span className="listing-card-information hidden min-w-0 flex-1 flex-col px-4 pb-4 pt-3.5 lg:flex xl:px-5 xl:pb-5">
          <span className="listing-card-title line-clamp-2 text-sm font-black leading-snug text-black xl:text-base">{listing.title}</span>
          <span className="mt-2 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
            {isPromo && <span className="text-xs font-bold text-neutral-400 line-through">{money(listing.originalPriceCents!)} F</span>}
            <span className={isPromo ? 'text-base font-black text-emerald-700 xl:text-lg' : 'text-base font-black text-black xl:text-lg'}>{money(listing.priceCents)} FCFA</span>
          </span>
          {listing.store.establishment && <span className="mt-auto block pt-2 text-[11px] font-bold text-neutral-500">{listing.store.establishment.acronym ?? listing.store.establishment.name}</span>}
        </span>
      </Link>
      <FavoriteButton listing={listing} compact className="absolute right-2.5 top-2.5 z-10 border-0 shadow-md lg:right-3 lg:top-3" />
    </article>
  )
}
