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

  const image = photo && !photoFailed ? (
    <img
      src={photo}
      alt={listing.title}
      loading="lazy"
      decoding="async"
      onError={() => setPhotoFailed(true)}
      className="h-full w-full object-cover transition-transform duration-500 ease-premium group-hover:scale-105"
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center bg-neutral-100 text-neutral-400">
      <ImageOff className="h-9 w-9" aria-hidden="true" />
    </div>
  )

  return (
    <article className={`listing-card group relative min-w-0 self-start overflow-hidden rounded-2xl bg-slate-100 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-card lg:w-full ${shape === 'portrait' ? 'aspect-[4/5]' : 'aspect-square'}`}>
      {/* Mobile presentation: information remains layered over the image, as before. */}
      <Link
        to="/annonce/$id"
        params={{ id: listing.id }}
        aria-label={`${listing.title}, ${money(listing.priceCents)} FCFA`}
        className="listing-card-mobile absolute inset-0 block focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand-500/40 lg:hidden"
      >
        {image}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-3 pt-16 sm:px-4 sm:pb-4">
          <p className="line-clamp-2 text-sm font-bold leading-snug text-white drop-shadow sm:text-base">{listing.title}</p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
            {isPromo && <span className="text-xs font-bold text-red-300 line-through">{money(listing.originalPriceCents!)} F</span>}
            <span className={isPromo ? 'text-sm font-black text-emerald-300 drop-shadow sm:text-base' : 'text-sm font-extrabold text-white drop-shadow sm:text-base'}>{money(listing.priceCents)} FCFA</span>
          </div>
          {listing.store.establishment && <p className="mt-1 text-[10px] font-semibold text-white/85">{listing.store.establishment.acronym ?? listing.store.establishment.name}</p>}
        </div>
        {isPromo && <span className="absolute left-2.5 top-2.5 rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-black uppercase text-white shadow-sm">Promo</span>}
        {listing.isFeatured && <span className="absolute left-2.5 top-11 rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-bold text-amber-950 shadow-sm">À la une</span>}
        {!available && <span className="absolute bottom-[5.8rem] left-2.5 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">Indisponible</span>}
      </Link>

      {/* Desktop presentation: clean product photography, then readable product details below. */}
      <Link
        to="/annonce/$id"
        params={{ id: listing.id }}
        aria-label={`Voir ${listing.title}, ${money(listing.priceCents)} FCFA`}
        className="listing-card-desktop hidden h-full min-w-0 flex-col focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-black/20 lg:flex"
      >
        <span className="listing-card-photo relative block w-full overflow-hidden bg-neutral-100">
          {image}
          {isPromo && <span className="absolute left-3 top-3 rounded-full bg-black px-3 py-1.5 text-[10px] font-black uppercase tracking-wide text-white">Promo</span>}
          {listing.isFeatured && <span className="absolute bottom-3 left-3 rounded-full bg-white px-3 py-1.5 text-[10px] font-black text-black shadow-sm">À la une</span>}
          {!available && <span className="absolute bottom-3 right-3 rounded-full bg-black/80 px-3 py-1.5 text-[10px] font-bold text-white">Indisponible</span>}
        </span>
        <span className="listing-card-information flex min-w-0 flex-1 flex-col px-4 pb-4 pt-3.5 xl:px-5 xl:pb-5">
          <span className="listing-card-title line-clamp-2 text-sm font-black leading-snug text-black xl:text-base">{listing.title}</span>
          <span className="mt-2 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
            {isPromo && <span className="text-xs font-bold text-neutral-400 line-through">{money(listing.originalPriceCents!)} F</span>}
            <span className={isPromo ? 'text-base font-black text-emerald-700 xl:text-lg' : 'text-base font-black text-black xl:text-lg'}>{money(listing.priceCents)} FCFA</span>
          </span>
          {listing.store.establishment && <span className="mt-auto pt-2 text-[11px] font-bold text-neutral-500">{listing.store.establishment.acronym ?? listing.store.establishment.name}</span>}
        </span>
      </Link>

      <FavoriteButton listing={listing} compact className="absolute right-2.5 top-2.5 z-10 border-0 shadow-md lg:right-3 lg:top-3" />
    </article>
  )
}
