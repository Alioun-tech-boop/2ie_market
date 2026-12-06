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

  useEffect(() => {
    let active = true
    eventsApi.list().then(({ events }) => {
      if (!active) return
      setFeaturedEvents(events.filter((event) => event.status === 'PUBLISHED' && Boolean(event.coverUrl)))
      setFeaturedEventIndex(0)
    }).catch(() => { /* Section masquée si le service événementiel est indisponible. */ })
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
      {featuredEvent?.coverUrl && (
        <section className="container-premium py-4 sm:py-6">
          <div className="group relative isolate min-h-[190px] overflow-hidden rounded-[26px] bg-neutral-900 shadow-sm sm:min-h-[280px]">
            <img src={assetUrl(featuredEvent.coverUrl) ?? featuredEvent.coverUrl} alt={featuredEvent.title} className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/75 via-black/30 to-transparent" />
            <div className="flex min-h-[190px] max-w-xl flex-col items-start justify-end p-5 text-white sm:min-h-[280px] sm:p-8">
              
              <h2 className="mt-3 line-clamp-2 text-xl font-black sm:text-3xl">{featuredEvent.title}</h2>
              <Link to="/evenements/$id" params={{ id: featuredEvent.id }} className="mt-4 inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-black text-black transition hover:bg-neutral-100">Voir l’événement</Link>
              {featuredEvents.length > 1 && <div className="mt-4 flex gap-2">{featuredEvents.map((item,index)=><button key={item.id} type="button" aria-label={`Afficher l’événement ${index+1}`} onClick={()=>setFeaturedEventIndex(index)} className={index===featuredEventIndex?'h-2.5 w-7 rounded-full bg-white':'h-2.5 w-2.5 rounded-full bg-white/50'} />)}</div>}
            </div>
          </div>
        </section>
      )}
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
