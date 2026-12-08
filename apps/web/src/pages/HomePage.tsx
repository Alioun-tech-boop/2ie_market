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
        <PopularProductsSection
          id="pour-vous"
          eyebrow=""
          title="Pour vous"
          description={forYouPersonalized
            ? 'Une sélection affinée selon vos consultations, favoris, paniers et achats.'
            : 'Une sélection des annonces récentes et appréciées sur Studify.'}
          listings={forYou}
          loading={loading}
          onSeeAll={() => goSearch({ sort: 'popular' })}
        />
      )}
      {activeHomeSection === 'a-la-une' && (
        <section className="pt-5">
          <HomeDiscoverySection listings={[...popular, ...recent]} onSeeAll={() => void navigate({ to: '/boutiques' })} />
          <PopularProductsSection id="a-la-une-produits" eyebrow="" title="À la une" description="Les annonces qui retiennent l’attention sur Studify." listings={popular} loading={loading} onSeeAll={() => goSearch({ sort: 'popular' })} />
        </section>
      )}
      {activeHomeSection === 'nouveautes' && (
        <PopularProductsSection id="nouveautes" eyebrow="" title="Nouveautés" description="Les dernières annonces publiées sur Studify." listings={recent} loading={loading} onSeeAll={() => goSearch({ sort: 'recent' })} />
      )}
      {activeHomeSection === 'exclusives' && (
        <PopularProductsSection id="exclusives" eyebrow="" title="Exclusives" description="Les annonces mises en avant et les sélections à découvrir." listings={[...forYou, ...popular, ...recent].filter((item, index, all) => item.isFeatured && all.findIndex((candidate) => candidate.id === item.id) === index)} loading={loading} onSeeAll={() => goSearch({ sort: 'popular' })} />
      )}
      {activeHomeSection === 'services' && (
        <PopularProductsSection id="services" eyebrow="" title="Services" description="Les compétences et prestations proposées par la communauté." listings={services} loading={loading} onSeeAll={() => goSearch({ type: 'SERVICE' })} />
      )}
      {activeHomeSection === 'boutiques' && (
        <section className="pt-5">
          <HomeDiscoverySection listings={[...popular, ...recent]} onSeeAll={() => void navigate({ to: '/boutiques' })} />
        </section>
      )}
      {activeHomeSection === 'evenements' && (
        <section className="container-premium py-5 sm:py-7" aria-labelledby="home-events-title">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 id="home-events-title" className="text-xl font-black text-ink sm:text-2xl">Événements</h2>
            <Link to="/evenements" className="shrink-0 rounded-xl px-3 py-2 text-xs font-extrabold text-brand-700 hover:bg-brand-50">Tout voir</Link>
          </div>
          {eventsError ? (
            <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Les événements ne peuvent pas être chargés pour le moment. Réessayez dans quelques instants.</div>
          ) : featuredEvents.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featuredEvents.slice(0, 6).map((event) => (
                <Link key={event.id} to="/evenements/$id" params={{ id: event.id }} className="group overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="aspect-[16/9] overflow-hidden bg-canvas"><img src={assetUrl(event.coverUrl) ?? event.coverUrl ?? ''} alt={event.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /></div>
                  <div className="p-4"><p className="text-[11px] font-bold uppercase tracking-wide text-brand-700">{new Date(event.startsAt).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'})}</p><h3 className="mt-1 line-clamp-2 text-base font-black text-ink">{event.title}</h3><p className="mt-1 line-clamp-1 text-xs text-ink-muted">{event.location}</p></div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-line bg-white px-5 py-8 text-center"><p className="text-sm font-bold text-ink">Aucun événement à venir</p></div>
          )}
        </section>
      )}
      {activeHomeSection === 'categories' && (
        <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
      )}
    </main>
  )
}
