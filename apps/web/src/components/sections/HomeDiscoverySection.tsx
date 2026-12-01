import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, Store } from 'lucide-react'
import { assetUrl } from '../../lib/auth'
import type { Listing } from '../../lib/market'

export function HomeDiscoverySection({
  listings,
  onSeeAll,
}: {
  listings: Listing[]
  onSeeAll: () => void
}) {
  const stores = Array.from(
    new Map(listings.map((listing) => [listing.store.id, { ...listing.store }])).values(),
  ).slice(0, 12)
  const slides = Array.from(new Map(
    [...listings].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured)).map((listing) => [listing.id, listing]),
  ).values()).slice(0, 12)
  const [activeIndex, setActiveIndex] = useState(0)
  const [failedStoreImages, setFailedStoreImages] = useState<string[]>([])
  const spotlight = slides[activeIndex]
  const mediaUrl = spotlight?.photos[0]?.url ?? spotlight?.photos[0]?.thumbUrl ?? null
  const isVideo = Boolean(mediaUrl && /\.(mp4|webm|ogg)(?:[?#].*)?$/i.test(mediaUrl))
  const mediaSrc = mediaUrl ? (assetUrl(mediaUrl) ?? mediaUrl) : null

  useEffect(() => {
    if (slides.length < 2) return
    const timer = window.setInterval(() => setActiveIndex((index) => (index + 1) % slides.length), 6000)
    return () => window.clearInterval(timer)
  }, [slides.length])

  return (
    <section className="bg-white pb-5">
      <div className="container-premium space-y-7">
        {stores.length > 0 && (
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="mt-1 text-lg font-extrabold tracking-tight text-ink">Nos boutiques</h2>
              <button type="button" onClick={onSeeAll} className="text-xs font-bold text-ink-muted hover:text-black">
                Tout voir
              </button>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-none">
              {stores.map((store) => {
                const rawImage = store.coverUrl?.trim() || store.logoUrl?.trim() || null
                const imageSrc = rawImage ? assetUrl(rawImage) : null
                const showImage = Boolean(imageSrc && !failedStoreImages.includes(store.id))
                return (
                  <Link key={store.id} to="/boutique/$slug" params={{ slug: store.slug }}
                    className="group flex w-[76px] shrink-0 flex-col items-center gap-2 text-center">
                    <span className="relative h-[68px] w-[68px] overflow-hidden rounded-full bg-neutral-100 shadow-sm transition-transform group-hover:-translate-y-1">
                      <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-neutral-200 text-neutral-500">
                        {showImage ? (
                          <img
                            src={imageSrc!}
                            alt={`Visuel de ${store.name}`}
                            loading="lazy"
                            decoding="async"
                            onError={() => setFailedStoreImages((current) => current.includes(store.id) ? current : [...current, store.id])}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Store className="h-6 w-6" aria-hidden="true" />
                        )}
                      </span>
                    </span>
                    <span className="w-full truncate text-[11px] font-bold text-ink">{store.name}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        {spotlight && (
          <div className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <h2 className="text-lg font-extrabold tracking-tight text-ink">Sélection Studify</h2>
              {slides.length > 1 && (
                <div className="flex gap-2">
                  <button type="button" aria-label="Annonce précédente" onClick={() => setActiveIndex((i) => (i - 1 + slides.length) % slides.length)} className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 bg-white"><ArrowLeft className="h-4 w-4" /></button>
                  <button type="button" aria-label="Annonce suivante" onClick={() => setActiveIndex((i) => (i + 1) % slides.length)} className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 bg-white"><ArrowRight className="h-4 w-4" /></button>
                </div>
              )}
            </div>
            <Link to="/annonce/$id" params={{ id: spotlight.id }} className="group relative block min-h-[250px] overflow-hidden rounded-[26px] bg-neutral-900 shadow-sm sm:min-h-[330px]">
              {mediaSrc && (isVideo ? (
                <video key={mediaSrc} src={mediaSrc} className="absolute inset-0 h-full w-full object-cover opacity-80" autoPlay muted loop playsInline />
              ) : (
                <img key={mediaSrc} src={mediaSrc} alt={spotlight.title} className="absolute inset-0 h-full w-full object-cover opacity-80 transition-transform duration-700 group-hover:scale-[1.03]" />
              ))}
              <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/35 to-transparent" />
              <div className="relative flex min-h-[250px] max-w-xl flex-col items-start justify-end p-6 text-white sm:min-h-[330px] sm:p-8">
                <span className="rounded-full border border-white/35 bg-white/10 px-3 py-1 text-[9px] font-bold uppercase tracking-[0.2em] backdrop-blur">Sélection Studify</span>
                <h3 className="mt-4 line-clamp-2 text-2xl font-black tracking-tight sm:text-3xl">{spotlight.title}</h3>
                <p className="mt-2 text-lg font-extrabold">{new Intl.NumberFormat('fr-FR').format(spotlight.priceCents / 100)} FCFA</p>
                <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-black">Découvrir l’annonce <ArrowRight className="h-3.5 w-3.5" /></span>
              </div>
            </Link>
            {slides.length > 1 && <div className="flex justify-center gap-1.5">{slides.map((item, index) => <button key={item.id} type="button" aria-label={`Afficher l’annonce ${index + 1}`} onClick={() => setActiveIndex(index)} className={`h-1.5 rounded-full transition-all ${index === activeIndex ? 'w-6 bg-black' : 'w-1.5 bg-neutral-300'}`} />)}</div>}
          </div>
        )}
      </div>
    </section>
  )
}
