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
  const [forYou, setForYou] = useState<Listing[]>([])
  const [forYouPersonalized, setForYouPersonalized] = useState(false)
  const [recent, setRecent] = useState<Listing[]>([])
  const [services, setServices] = useState<Listing[]>([])
  const [featuredEvents, setFeaturedEvents] = useState<StudifyEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [activeHomeSection, setActiveHomeSection] = useState('pour-vous')

  useEffect(() => {
    const onSectionChange = (event: Event) => setActiveHomeSection((event as CustomEvent<string>).detail)
    window.addEventListener('studify-home-section-change', onSectionChange)
    return () => window.removeEventListener('studify-home-section-change', onSectionChange)
  }, [])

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
    setForYou([])
    setForYouPersonalized(false)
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
        if (cachedSnapshot.popular) { setPopular(cachedSnapshot.popular); setForYou(cachedSnapshot.popular) }
        if (cachedSnapshot.recent) setRecent(cachedSnapshot.recent)
        if (cachedSnapshot.services) setServices(cachedSnapshot.services)
        if (cachedSnapshot.categories || cachedSnapshot.popular || cachedSnapshot.recent || cachedSnapshot.services) setLoading(false)
      }
    } catch {
      try { window.localStorage.removeItem('studify-home-v1') } catch { /* Stockage indisponible. */ }
    }
    ;(async () => {
      try {
        const recommendationEstablishmentId =
          manualEstablishmentId !== null
            ? (manualEstablishmentId || 'ALL')
            : (user?.establishment?.id ?? undefined)
        const [categoryResult, popularResult, recentResult, serviceResult, recommendationResult] = await Promise.allSettled([
          marketApi.categories(),
          marketApi.search({ ...defaultSearchState, establishmentId, sort: 'popular', limit: 8 }),
          marketApi.search({ ...defaultSearchState, establishmentId, sort: 'recent', limit: 8 }),
          marketApi.search({ ...defaultSearchState, establishmentId, type: 'SERVICE', sort: 'popular', limit: 8 }),
          status === 'authenticated'
            ? marketApi.recommendations(recommendationEstablishmentId)
            : Promise.resolve(null),
        ])
        if (!active) return
        if (categoryResult.status === 'fulfilled') setCategories(categoryResult.value.categories)
        if (popularResult.status === 'fulfilled') setPopular(popularResult.value.listings)
        if (recentResult.status === 'fulfilled') setRecent(recentResult.value.listings)
        if (serviceResult.status === 'fulfilled') setServices(serviceResult.value.listings)
        const fallbackRecommendations = popularResult.status === 'fulfilled' ? popularResult.value.listings : []
        if (recommendationResult.status === 'fulfilled' && recommendationResult.value) {
          const recommendationFeed = recommendationResult.value
          setForYou(recommendationFeed.listings.length > 0 ? recommendationFeed.listings : fallbackRecommendations)
          setForYouPersonalized(recommendationFeed.personalized && recommendationFeed.listings.length > 0)
        } else {
          setForYou(fallbackRecommendations)
          setForYouPersonalized(false)
        }

        try {
          const snapshot = {
            categories: categoryResult.status === 'fulfilled' ? categoryResult.value.categories : (cachedSnapshot.categories ?? categories),
            popular: popularResult.status === 'fulfilled' ? popularResult.value.listings : (cachedSnapshot.popular ?? popular),
            recent: recentResult.status === 'fulfilled' ? recentResult.value.listings : (cachedSnapshot.recent ?? recent),
            services: serviceResult.status === 'fulfilled' ? serviceResult.value.listings : (cachedSnapshot.services ?? services),
          }
          window.localStorage.setItem(cacheKey, JSON.stringify(snapshot))
        } catch { /* Le cache reste facultatif si le stockage est plein ou désactivé. */ }

        if ([categoryResult, popularResult, recentResult, serviceResult, recommendationResult].some((result) => result.status === 'rejected')) {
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
  }, [showToast, establishmentId, status, manualEstablishmentId, user?.id, user?.establishment?.id])

  const [eventsError, setEventsError] = useState(false)
  useEffect(() => {
    let active = true
    eventsApi.list().then(({ events }) => {
      if (!active) return
      const upcoming = events
        .filter((event) => event.status === 'PUBLISHED' && Boolean(event.coverUrl) && new Date(event.startsAt).getTime() >= Date.now())
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
      setFeaturedEvents(upcoming)
      setEventsError(false)
    }).catch(() => {
      if (active) setEventsError(true)
    })
    return () => { active = false }
  }, [])

  function goSearch(patch: Partial<SearchState> = {}) {
    void navigate({ to: '/recherche', search: { ...defaultSearchState, establishmentId: establishmentId || '', ...patch, page: 1 } })
  }

  return (
    <main className="min-w-0">
      <HeroSection
        query={query}
        onQueryChange={setQuery}
        site={site}
        onSiteChange={setSite}
        onSubmit={() => goSearch({ q: query, site })}
        onBrowse={() => goSearch()}
      />
      {activeHomeSection === 'pour-vous' && (
        <>
          <PopularProductsSection id="pour-vous" eyebrow="" title="Pour vous" listings={forYou} loading={loading} onSeeAll={() => goSearch({ sort: 'popular' })} />
          <section className="container-premium py-5" aria-labelledby="home-events-title">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="home-events-title" className="text-xl font-black text-ink">Événements</h2>
              <Link to="/evenements" className="text-xs font-bold text-brand-700">Tout voir</Link>
            </div>
            {eventsError ? <p role="status" className="text-sm text-ink-muted">Événements indisponibles.</p> : featuredEvents.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {featuredEvents.slice(0, 6).map((event) => (
                  <Link key={event.id} to="/evenements/$id" params={{ id: event.id }} className="group overflow-hidden rounded-2xl bg-white shadow-sm">
                    <div className="aspect-[16/9] overflow-hidden bg-canvas"><img src={assetUrl(event.coverUrl) ?? event.coverUrl ?? ''} alt={event.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /></div>
                    <div className="p-3"><p className="text-[11px] font-bold text-brand-700">{new Date(event.startsAt).toLocaleDateString('fr-FR',{day:'numeric',month:'long'})}</p><h3 className="mt-1 line-clamp-2 text-sm font-black text-ink">{event.title}</h3><p className="mt-1 line-clamp-1 text-xs text-ink-muted">{event.location}</p></div>
                  </Link>
                ))}
              </div>
            ) : <p className="text-sm text-ink-muted">Aucun événement à venir.</p>}
          </section>
          <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
        </>
      )}
      {activeHomeSection === 'a-la-une' && (
        <>
          <PopularProductsSection id="a-la-une-produits" eyebrow="" title="À la une" listings={popular} loading={loading} onSeeAll={() => goSearch({ sort: 'popular' })} />
          <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
        </>
      )}
      {activeHomeSection === 'nouveautes' && (
        <>
          <PopularProductsSection id="nouveautes" eyebrow="" title="Nouveautés" listings={recent} loading={loading} onSeeAll={() => goSearch({ sort: 'recent' })} />
          <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
        </>
      )}
      {activeHomeSection === 'exclusives' && (
        <>
          <PopularProductsSection id="exclusives" eyebrow="" title="Exclusives" listings={[...forYou, ...popular, ...recent].filter((item, index, all) => item.isFeatured && all.findIndex((candidate) => candidate.id === item.id) === index)} loading={loading} onSeeAll={() => goSearch({ sort: 'popular' })} />
          <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
        </>
      )}
      {activeHomeSection === 'services' && (
        <>
          <PopularProductsSection id="services" eyebrow="" title="Services" listings={services} loading={loading} onSeeAll={() => goSearch({ type: 'SERVICE' })} />
          <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
        </>
      )}
      {activeHomeSection === 'boutiques' && (
        <>
          <section className="container-premium py-5">
            <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-black text-ink">Boutiques</h2><Link to="/boutiques" className="text-xs font-bold text-brand-700">Tout voir</Link></div>
            <HomeDiscoverySection listings={[...popular, ...recent]} onSeeAll={() => void navigate({ to: '/boutiques' })} />
          </section>
          <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
        </>
      )}
      {activeHomeSection === 'evenements' && (
        <>
          <section className="container-premium py-5" aria-labelledby="home-events-only-title">
            <div className="mb-4 flex items-center justify-between"><h2 id="home-events-only-title" className="text-xl font-black text-ink">Événements</h2><Link to="/evenements" className="text-xs font-bold text-brand-700">Tout voir</Link></div>
            {eventsError ? <p role="status" className="text-sm text-ink-muted">Événements indisponibles.</p> : featuredEvents.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {featuredEvents.map((event) => <Link key={event.id} to="/evenements/$id" params={{ id: event.id }} className="group overflow-hidden rounded-2xl bg-white shadow-sm"><div className="aspect-[16/9] overflow-hidden bg-canvas"><img src={assetUrl(event.coverUrl) ?? event.coverUrl ?? ''} alt={event.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /></div><div className="p-3"><p className="text-[11px] font-bold text-brand-700">{new Date(event.startsAt).toLocaleDateString('fr-FR',{day:'numeric',month:'long'})}</p><h3 className="mt-1 line-clamp-2 text-sm font-black text-ink">{event.title}</h3><p className="mt-1 line-clamp-1 text-xs text-ink-muted">{event.location}</p></div></Link>)}
              </div>
            ) : <p className="text-sm text-ink-muted">Aucun événement à venir.</p>}
          </section>
          <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
        </>
      )}
    </main>
  )
}
