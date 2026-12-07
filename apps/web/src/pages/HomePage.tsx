import { useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { CategoriesSection } from '../components/sections/CategoriesSection'
import { eventsApi, type StudifyEvent } from '../lib/events'
import { assetUrl } from '../lib/auth'
import { HomeDiscoverySection } from '../components/sections/HomeDiscoverySection'
import { HeroSection } from '../components/sections/HeroSection'
import { PopularProductsSection } from '../components/sections/PopularProductsSection'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../context/AuthContext'
import type { SiteFilter } from '../components/ui/SearchBar'
import {
  defaultSearchState,
  marketApi,
  type Listing,
  type PublicCategory,
  type SearchState,
} from '../lib/market'

export default function HomePage() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { status, user, activeSpace } = useAuth()
  const [query, setQuery] = useState('')
  const [site, setSite] = useState<SiteFilter>('ALL')
  const [manualEstablishmentId, setManualEstablishmentId] = useState<string | null>(null)
  const establishmentId = manualEstablishmentId ?? (status === 'authenticated' ? user?.establishment?.id ?? '' : '')
  const [categories, setCategories] = useState<PublicCategory[]>([])
  const [popular, setPopular] = useState<Listing[]>([])
  const [recent, setRecent] = useState<Listing[]>([])
  const [services, setServices] = useState<Listing[]>([])
  const [featuredEvents, setFeaturedEvents] = useState<StudifyEvent[]>([])
  const [featuredEventIndex, setFeaturedEventIndex] = useState(0)
  const featuredEvent = featuredEvents[featuredEventIndex] ?? null
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const onEstablishmentChange = (event: Event) => {
      const nextId = (event as CustomEvent<string>).detail
      setManualEstablishmentId(nextId && nextId !== 'ALL' ? nextId : '')
    }
    window.addEventListener('studify-establishment-change', onEstablishmentChange)
    return () => window.removeEventListener('studify-establishment-change', onEstablishmentChange)
  }, [])

  useEffect(() => {
    if (status !== 'authenticated' || !user) return
    if (user.role === 'ADMIN') {
      void navigate({ to: '/admin', replace: true })
    } else if (user.role === 'MERCHANT' && activeSpace === 'MERCHANT' && user.store?.approvalStatus === 'APPROVED') {
      void navigate({ to: '/tableau-de-bord', search: { section: 'orders' }, replace: true })
    } else if (user.role === 'MERCHANT' && activeSpace === 'MERCHANT') {
      void navigate({ to: '/profil', replace: true })
    }
  }, [status, user, activeSpace, navigate])

  useEffect(() => {
    if (status === 'loading') return
    let active = true
    setLoading(true)
    setPopular([])
    setRecent([])
    setServices([])
    const cacheKey = `studify-home-v2:${establishmentId || 'ALL'}`
    let cachedSnapshot: {
      categories?: PublicCategory[]; popular?: Listing[]; recent?: Listing[]; services?: Listing[]
    } = {}
    try {
      const cached = window.localStorage.getItem(cacheKey)
      if (cached) {
        cachedSnapshot = JSON.parse(cached) as typeof cachedSnapshot
        if (cachedSnapshot.categories) setCategories(cachedSnapshot.categories)
        if (cachedSnapshot.popular) setPopular(cachedSnapshot.popular)
        if (cachedSnapshot.recent) setRecent(cachedSnapshot.recent)
        if (cachedSnapshot.services) setServices(cachedSnapshot.services)
        if (cachedSnapshot.categories || cachedSnapshot.popular || cachedSnapshot.recent || cachedSnapshot.services) setLoading(false)
      }
    } catch {
      try { window.localStorage.removeItem('studify-home-v1') } catch { /* Stockage indisponible. */ }
    }
    ;(async () => {
      try {
        const [categoryResult, popularResult, recentResult, serviceResult] = await Promise.allSettled([
          marketApi.categories(),
          marketApi.search({ ...defaultSearchState, establishmentId, sort: 'popular', limit: 8 }),
          marketApi.search({ ...defaultSearchState, establishmentId, sort: 'recent', limit: 8 }),
          marketApi.search({ ...defaultSearchState, establishmentId, type: 'SERVICE', sort: 'popular', limit: 8 }),
        ])
        if (!active) return
        if (categoryResult.status === 'fulfilled') setCategories(categoryResult.value.categories)
        if (popularResult.status === 'fulfilled') setPopular(popularResult.value.listings)
        if (recentResult.status === 'fulfilled') setRecent(recentResult.value.listings)
        if (serviceResult.status === 'fulfilled') setServices(serviceResult.value.listings)

        try {
          const snapshot = {
            categories: categoryResult.status === 'fulfilled' ? categoryResult.value.categories : (cachedSnapshot.categories ?? categories),
            popular: popularResult.status === 'fulfilled' ? popularResult.value.listings : (cachedSnapshot.popular ?? popular),
            recent: recentResult.status === 'fulfilled' ? recentResult.value.listings : (cachedSnapshot.recent ?? recent),
            services: serviceResult.status === 'fulfilled' ? serviceResult.value.listings : (cachedSnapshot.services ?? services),
          }
          window.localStorage.setItem(cacheKey, JSON.stringify(snapshot))
        } catch { /* Le cache reste facultatif si le stockage est plein ou désactivé. */ }

        if ([categoryResult, popularResult, recentResult, serviceResult].some((result) => result.status === 'rejected')) {
          showToast({
            tone: 'info',
            title: 'Chargement partiel',
            description: 'Certaines annonces sont momentanément indisponibles.',
          })
        }
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [showToast, establishmentId, status])

  const [eventsError, setEventsError] = useState(false)
  useEffect(() => {
    let active = true
    eventsApi.list().then(({ events }) => {
      if (!active) return
      const upcoming = events
        .filter((event) => event.status === 'PUBLISHED' && Boolean(event.coverUrl) && new Date(event.startsAt).getTime() >= Date.now())
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
      setFeaturedEvents(upcoming)
      setFeaturedEventIndex(0)
      setEventsError(false)
    }).catch(() => {
      if (active) setEventsError(true)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (featuredEvents.length < 2) return
    const timer = window.setInterval(() => setFeaturedEventIndex((current) => (current + 1) % featuredEvents.length), 5000)
    return () => window.clearInterval(timer)
  }, [featuredEvents.length])

  function goSearch(patch: Partial<SearchState> = {}) {
    void navigate({ to: '/recherche', search: { ...defaultSearchState, establishmentId: establishmentId || '', ...patch, page: 1 } })
  }

  return (
    <main className="min-h-screen">
      <HeroSection
        query={query}
        onQueryChange={setQuery}
        site={site}
        onSiteChange={setSite}
        onSubmit={() => goSearch({ q: query, site })}
        onBrowse={() => goSearch()}
      />
      <section className="container-premium py-5 sm:py-7" aria-labelledby="home-events-title">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-brand-700">La vie étudiante</p>
            <h2 id="home-events-title" className="mt-1 text-xl font-black text-ink sm:text-2xl">Événements à venir</h2>
            <p className="mt-1 text-sm text-ink-muted">Découvrez les événements publiés sur Studify.</p>
          </div>
          <Link to="/evenements" className="shrink-0 rounded-xl px-3 py-2 text-xs font-extrabold text-brand-700 hover:bg-brand-50">Tout voir</Link>
        </div>
        {eventsError ? (
          <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Les événements ne peuvent pas être chargés pour le moment. Réessayez dans quelques instants.
          </div>
        ) : featuredEvents.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredEvents.slice(0, 6).map((event) => (
              <Link key={event.id} to="/evenements/$id" params={{ id: event.id }} className="group overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="aspect-[16/9] overflow-hidden bg-canvas">
                  <img src={assetUrl(event.coverUrl) ?? event.coverUrl ?? ''} alt={event.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                </div>
                <div className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-brand-700">{new Date(event.startsAt).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'})}</p>
                  <h3 className="mt-1 line-clamp-2 text-base font-black text-ink">{event.title}</h3>
                  <p className="mt-1 line-clamp-1 text-xs text-ink-muted">{event.location}</p>
                  <p className="mt-3 text-xs font-extrabold text-brand-700">Voir les détails →</p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-line bg-white px-5 py-8 text-center">
            <p className="text-sm font-bold text-ink">Aucun événement à venir pour le moment</p>
            <p className="mt-1 text-xs text-ink-muted">Les prochains événements publiés apparaîtront ici.</p>
          </div>
        )}
      </section>
      <HomeDiscoverySection listings={[...popular, ...recent]} onSeeAll={() => void navigate({ to: '/boutiques' })} />
      <CategoriesSection
        categories={categories}
        loading={loading}
        onSelect={(slug) => goSearch({ category: slug })}
      />
      <PopularProductsSection
        id="produits"
        eyebrow=""
        title="Annonces populaires"
        description=""
        listings={popular}
        loading={loading}
        onSeeAll={() => goSearch({ sort: 'popular' })}
      />
      <PopularProductsSection
        id="nouveautes"
        eyebrow=""
        title="Nouveautés"
        description=""
        listings={recent}
        loading={loading}
        onSeeAll={() => goSearch({ sort: 'recent' })}
      />
      <PopularProductsSection
        id="services"
        eyebrow=""
        title="Services"
        description=""
        listings={services}
        loading={loading}
        onSeeAll={() => goSearch({ type: 'SERVICE' })}
      />
    </main>
  )
}
