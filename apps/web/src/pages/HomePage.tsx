import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronDown, MapPin } from 'lucide-react'
import { Link, useNavigate } from '@tanstack/react-router'
import { CategoriesSection } from '../components/sections/CategoriesSection'
import { HomeDiscoverySection } from '../components/sections/HomeDiscoverySection'
import { HeroSection } from '../components/sections/HeroSection'
import { PopularProductsSection } from '../components/sections/PopularProductsSection'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../context/AuthContext'
import { eventsApi, type StudifyEvent } from '../lib/events'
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
  const [recent, setRecent] = useState<Listing[]>([])
  const [services, setServices] = useState<Listing[]>([])
  const [featured, setFeatured] = useState<Listing[]>([])
  const [promotions, setPromotions] = useState<Listing[]>([])
  const [homeEvents, setHomeEvents] = useState<StudifyEvent[]>([])
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeHomeSection, setActiveHomeSection] = useState('pour-vous')
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const homeSectionIds = ['pour-vous', 'a-la-une', 'boutiques', 'services', 'evenements', 'promos']

  function changeHomeSectionBySwipe(direction: 'next' | 'previous') {
    const currentIndex = homeSectionIds.indexOf(activeHomeSection)
    const nextIndex = Math.max(0, Math.min(homeSectionIds.length - 1, currentIndex + (direction === 'next' ? 1 : -1)))
    if (nextIndex === currentIndex) return
    const nextSection = homeSectionIds[nextIndex]
    setActiveHomeSection(nextSection)
    window.dispatchEvent(new CustomEvent('studify-home-section-change', { detail: nextSection }))
  }

  useEffect(() => {
    let active = true
    eventsApi.list().then(({ events }) => {
      if (active) setHomeEvents(events.filter((event) => event.status === 'PUBLISHED').slice(0, 6))
    }).catch(() => {
      if (active) setHomeEvents([])
    })
    return () => { active = false }
  }, [])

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
    setRecent([])
    setServices([])
    setFeatured([])
    setPromotions([])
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
        const [categoryResult, popularResult, recentResult, serviceResult, recommendationResult, featuredResult, promoResult] = await Promise.allSettled([
          marketApi.categories(),
          marketApi.search({ ...defaultSearchState, establishmentId, sort: 'popular', limit: 8 }),
          marketApi.search({ ...defaultSearchState, establishmentId, sort: 'recent', limit: 8 }),
          marketApi.search({ ...defaultSearchState, establishmentId, type: 'SERVICE', sort: 'popular', limit: 8 }),
          status === 'authenticated'
            ? marketApi.recommendations(recommendationEstablishmentId)
            : Promise.resolve(null),
          marketApi.search({ ...defaultSearchState, establishmentId, sort: 'popular', limit: 24 }),
          marketApi.search({ ...defaultSearchState, establishmentId, promoOnly: true, sort: 'recent', limit: 24 }),
        ])
        if (!active) return
        if (categoryResult.status === 'fulfilled') setCategories(categoryResult.value.categories)
        if (popularResult.status === 'fulfilled') setPopular(popularResult.value.listings)
        if (recentResult.status === 'fulfilled') setRecent(recentResult.value.listings)
        if (serviceResult.status === 'fulfilled') setServices(serviceResult.value.listings)
        if (featuredResult.status === 'fulfilled') setFeatured(featuredResult.value.listings.filter((listing) => listing.isFeatured))
        if (promoResult.status === 'fulfilled') setPromotions(promoResult.value.listings.filter((listing) => listing.originalPriceCents != null && listing.originalPriceCents > listing.priceCents))
        const fallbackRecommendations = popularResult.status === 'fulfilled' ? popularResult.value.listings : []
        if (recommendationResult.status === 'fulfilled' && recommendationResult.value) {
          const recommendationFeed = recommendationResult.value
          setForYou(recommendationFeed.listings.length > 0 ? recommendationFeed.listings : fallbackRecommendations)
        } else {
          setForYou(fallbackRecommendations)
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

        if ([categoryResult, popularResult, recentResult, serviceResult, recommendationResult, featuredResult, promoResult].some((result) => result.status === 'rejected')) {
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

  function goSearch(patch: Partial<SearchState> = {}) {
    void navigate({ to: '/recherche', search: { ...defaultSearchState, establishmentId: establishmentId || '', ...patch, page: 1 } })
  }

  return (
    <main
      className="min-w-0"
      onTouchStart={(event) => {
        const target = event.target
        if (target instanceof Element && target.closest('button, a, input, textarea, select, [role="button"], [data-no-home-swipe], .overflow-x-auto')) {
          touchStart.current = null
          return
        }
        const touch = event.touches[0]
        touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null
      }}
      onTouchEnd={(event) => {
        if (touchStart.current === null) return
        const touch = event.changedTouches[0]
        const deltaX = (touch?.clientX ?? touchStart.current.x) - touchStart.current.x
        const deltaY = (touch?.clientY ?? touchStart.current.y) - touchStart.current.y
        touchStart.current = null
        if (Math.abs(deltaX) < 65 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return
        changeHomeSectionBySwipe(deltaX < 0 ? 'next' : 'previous')
      }}
    >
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
          {homeEvents.length > 0 && (
            <section className="container-premium py-6" aria-labelledby="home-events-title">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div><p className="text-[11px] font-black uppercase tracking-[.16em] text-brand-600">La vie des campus</p><h2 id="home-events-title" className="mt-1 text-xl font-black text-ink sm:text-2xl">Événements à découvrir</h2></div>
                <Link to="/evenements" className="shrink-0 text-xs font-extrabold text-brand-700 hover:underline">Tout voir</Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {homeEvents.map((event) => {
                  const expanded = expandedEventId === event.id
                  return (
                    <article key={event.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5 transition hover:shadow-md">
                      <div className="relative aspect-[16/7] overflow-hidden bg-neutral-100">
                        {event.coverUrl ? <img src={event.coverUrl} alt={event.title} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.02]" /> : <div className="flex h-full items-center justify-center text-brand-300"><CalendarDays className="h-9 w-9" /></div>}
                        <span className="absolute bottom-2 left-2 rounded-full bg-black/75 px-3 py-1 text-[10px] font-extrabold text-white backdrop-blur">{event.establishment?.acronym ?? event.establishment?.name ?? 'Événement public'}</span>
                      </div>
                      <div className="p-4">
                        <h3 className="line-clamp-2 text-base font-black text-ink">{event.title}</h3>
                        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-ink-muted"><span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{new Date(event.startsAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span><span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{event.location}</span></div>
                        <button type="button" aria-expanded={expanded} onClick={() => setExpandedEventId(expanded ? null : event.id)} className="mt-3 flex w-full items-center justify-between rounded-xl bg-neutral-50 px-3 py-2.5 text-left text-xs font-extrabold text-ink transition hover:bg-neutral-100">
                          {expanded ? 'Réduire' : 'Afficher les détails'}<ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                        </button>
                        {expanded && <div className="mt-3 space-y-3"><p className="text-sm leading-relaxed text-ink-muted">{event.description}</p><Link to="/evenements/$id" params={{ id: event.id }} className="inline-flex w-full items-center justify-center rounded-xl bg-black px-4 py-3 text-xs font-black text-white transition hover:bg-neutral-800">Voir l’événement et la billetterie</Link></div>}
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          )}
          <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
          <PopularProductsSection id="pour-vous" eyebrow="" title="Pour vous" listings={forYou} loading={loading} />
        </>
      )}
      {activeHomeSection === 'a-la-une' && (
        <>
          <PopularProductsSection id="a-la-une-produits" eyebrow="" title="À la une" listings={featured} loading={loading} />
        </>
      )}
      {activeHomeSection === 'nouveautes' && (
        <>
          <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
          <PopularProductsSection id="nouveautes" eyebrow="" title="Nouveautés" listings={recent} loading={loading} />
        </>
      )}
      {activeHomeSection === 'promos' && (
        <PopularProductsSection id="promos" eyebrow="" title="Promos" listings={promotions} loading={loading} />
      )}
      {activeHomeSection === 'services' && (
        <>
          <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
          <PopularProductsSection id="services" eyebrow="" title="Services" listings={services} loading={loading} />
        </>
      )}
      {activeHomeSection === 'boutiques' && (
        <>
          <CategoriesSection categories={categories} loading={loading} onSelect={(slug) => goSearch({ category: slug })} />
          <section className="container-premium py-5">
            <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-black text-ink">Boutiques</h2><Link to="/boutiques" className="text-xs font-bold text-brand-700">Tout voir</Link></div>
            <HomeDiscoverySection listings={[...popular, ...recent]} />
          </section>
        </>
      )}
      {activeHomeSection === 'evenements' && (
        <section className="container-premium py-8" aria-labelledby="home-events-only-title">
          <div className="mx-auto max-w-xl rounded-3xl bg-white p-8 text-center shadow-sm">
            <h2 id="home-events-only-title" className="text-xl font-black text-ink">Événements Studify</h2>
            <p className="mt-2 text-sm text-ink-muted">Retrouvez au même endroit les événements publiés, leurs détails et leur billetterie.</p>
            <Link to="/evenements" className="mt-5 inline-flex rounded-xl bg-[#172554] px-5 py-3 text-sm font-bold text-white">Accéder aux événements</Link>
          </div>
        </section>
      )}

    </main>
  )
}
