import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ImageOff } from 'lucide-react'
import { assetUrl } from '../../lib/auth'
import type { Listing } from '../../lib/market'
import { FavoriteButton } from './FavoriteButton'

export function ListingCard({ listing, shape = 'square' }: { listing: Listing; shape?: 'square' | 'portrait' }) {
  const photo = assetUrl(listing.photos[0]?.thumbUrl ?? listing.photos[0]?.url)
  const [photoFailed, setPhotoFailed] = useState(false)
  const available = listing.availability === 'AVAILABLE'

  return (
    <article className={`group relative min-w-0 self-start overflow-hidden rounded-2xl bg-slate-100 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-card lg:w-full lg:max-w-[250px] ${shape === 'portrait' ? 'aspect-[4/5]' : 'aspect-square'}`}>
      <Link
        to="/annonce/$id"
        params={{ id: listing.id }}
        aria-label={`${listing.title}, ${new Intl.NumberFormat('fr-FR').format(listing.priceCents / 100)} FCFA`}
        className="absolute inset-0 block focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand-500/40"
      >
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
          <div className="flex h-full items-center justify-center text-slate-400">
            <ImageOff className="h-9 w-9" aria-hidden="true" />
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-3 pt-16 sm:px-4 sm:pb-4">
          <p className="line-clamp-2 text-sm font-bold leading-snug text-white drop-shadow sm:text-base">
            {listing.title}
          </p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
            {listing.originalPriceCents != null && listing.originalPriceCents > listing.priceCents && <span className="text-xs font-bold text-red-300 line-through">{new Intl.NumberFormat('fr-FR').format(listing.originalPriceCents / 100)} F</span>}
            <span className={listing.originalPriceCents != null && listing.originalPriceCents > listing.priceCents ? 'text-sm font-black text-emerald-300 drop-shadow sm:text-base' : 'text-sm font-extrabold text-white drop-shadow sm:text-base'}>{new Intl.NumberFormat('fr-FR').format(listing.priceCents / 100)} FCFA</span>
          </div>
          {listing.store.establishment && <p className="mt-1 text-[10px] font-semibold text-white/85">{listing.store.establishment.acronym ?? listing.store.establishment.name}</p>}
        </div>

        {listing.originalPriceCents != null && listing.originalPriceCents > listing.priceCents && <span className="absolute left-2.5 top-2.5 rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-black uppercase text-white shadow-sm">Promo</span>}
        {listing.isFeatured && (
          <span className="absolute left-2.5 top-11 rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-bold text-amber-950 shadow-sm">
            À la une
          </span>
        )}
        {!available && (
          <span className="absolute bottom-[5.8rem] left-2.5 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
            Indisponible
          </span>
        )}
      </Link>

      <FavoriteButton listing={listing} compact className="absolute right-2.5 top-2.5 z-10 border-0 shadow-md" />
    </article>
  )
}
