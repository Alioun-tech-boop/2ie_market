import { Link } from '@tanstack/react-router'
import { ArrowRight, MapPin, Store } from 'lucide-react'
import { assetUrl } from '../../lib/auth'
import type { Listing, StoreSummary } from '../../lib/market'

function imageFor(listing: Listing) {
  return assetUrl(listing.photos[0]?.url ?? listing.photos[0]?.thumbUrl)
}

export function HomeDiscoverySection({
  listings,
  onSeeAll,
}: {
  listings: Listing[]
  onSeeAll: () => void
}) {
  const stores = Array.from(
    new Map(listings.map((listing) => [listing.store.id, {
      ...listing.store,
      cover: imageFor(listing),
    }])).values(),
  ).slice(0, 12)
  const spotlight = listings.find((listing) => listing.isFeatured) ?? listings[0]
  const more = listings.filter((listing) => listing.id !== spotlight?.id).slice(0, 2)

  return (
    <section className="bg-white pb-5">
      <div className="container-premium space-y-7">
        {stores.length > 0 && (
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">À découvrir</p>
                <h2 className="mt-1 text-lg font-extrabold tracking-tight text-ink">Nos boutiques</h2>
              </div>
              <button type="button" onClick={onSeeAll} className="text-xs font-bold text-ink-muted hover:text-black">
                Tout voir
              </button>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-none">
              {stores.map((store) => (
                <Link key={store.id} to="/boutique/$slug" params={{ slug: store.slug }}
                  className="group flex w-[76px] shrink-0 flex-col items-center gap-2 text-center">
                  <span className="relative h-[68px] w-[68px] overflow-hidden rounded-full border border-black/10 bg-neutral-100 p-[3px] shadow-sm transition-transform group-hover:-translate-y-1">
                    <span className="block h-full w-full overflow-hidden rounded-full bg-neutral-200">
                      {store.logoUrl || store.cover ? (
                        <img src={assetUrl(store.logoUrl) ?? store.cover ?? ''} alt="" loading="lazy"
                          className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-neutral-500"><Store className="h-6 w-6" /></span>
                      )}
                    </span>
                  </span>
                  <span className="w-full truncate text-[11px] font-bold text-ink">{store.name}</span>
                  <span className="flex items-center gap-1 text-[9px] text-ink-soft"><MapPin className="h-2.5 w-2.5" />{store.site === 'KAMBOINSIN' ? 'Kamboinsin' : 'Ouaga'}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {spotlight && (
          <div className="grid gap-3 md:grid-cols-[1.45fr_0.85fr]">
            <Link to="/annonce/$id" params={{ id: spotlight.id }}
              className="group relative min-h-[230px] overflow-hidden rounded-[26px] bg-neutral-900 shadow-sm sm:min-h-[290px]">
              {imageFor(spotlight) && <img src={imageFor(spotlight)!} alt={spotlight.title}
                className="absolute inset-0 h-full w-full object-cover opacity-75 transition-transform duration-700 group-hover:scale-[1.04]" />}
              <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/35 to-transparent" />
              <div className="relative flex min-h-[230px] max-w-xl flex-col items-start justify-end p-6 text-white sm:min-h-[290px] sm:p-8">
                <span className="rounded-full border border-white/35 bg-white/10 px-3 py-1 text-[9px] font-bold uppercase tracking-[0.2em] backdrop-blur">
                  {spotlight.isFeatured ? 'Sélection 2iE Market' : 'À découvrir'}
                </span>
                <h3 className="mt-4 line-clamp-2 text-2xl font-black tracking-tight sm:text-3xl">{spotlight.title}</h3>
                <p className="mt-2 text-lg font-extrabold">{new Intl.NumberFormat('fr-FR').format(spotlight.priceCents / 100)} FCFA</p>
                <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-black">
                  Découvrir l’annonce <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-1">
              {more.map((listing) => (
                <Link key={listing.id} to="/annonce/$id" params={{ id: listing.id }}
                  className="group relative min-h-[150px] overflow-hidden rounded-[22px] bg-neutral-100 sm:min-h-[138px]">
                  {imageFor(listing) && <img src={imageFor(listing)!} alt={listing.title}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3 text-white sm:p-4">
                    <p className="line-clamp-2 text-xs font-extrabold sm:text-sm">{listing.title}</p>
                    <p className="mt-1 text-xs font-bold">{new Intl.NumberFormat('fr-FR').format(listing.priceCents / 100)} FCFA</p>
                  </div>
                </Link>
              ))}
              {more.length === 0 && (
                <button type="button" onClick={onSeeAll} className="flex min-h-[140px] items-center justify-center rounded-[22px] border border-dashed border-neutral-300 text-sm font-bold text-neutral-600">
                  Voir toutes les annonces <ArrowRight className="ml-2 h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
