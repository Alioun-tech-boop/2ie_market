import { useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { CategoriesSection } from '../components/sections/CategoriesSection'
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
  const { status, user } = useAuth()
  const [query, setQuery] = useState('')
  const [site, setSite] = useState<SiteFilter>('ALL')
  const [categories, setCategories] = useState<PublicCategory[]>([])
  const [popular, setPopular] = useState<Listing[]>([])
  const [recent, setRecent] = useState<Listing[]>([])
  const [services, setServices] = useState<Listing[]>([])
  const [loading, setLoading] = useState(() => {
    try { return !window.localStorage.getItem('2ie-market-home-v1') } catch { return true }
  })

  useEffect(() => {
    if (status !== 'authenticated' || !user) return
    if (user.role === 'ADMIN') {
      void navigate({ to: '/admin', replace: true })
    } else if (user.role === 'MERCHANT' && user.store?.approvalStatus === 'APPROVED') {
      void navigate({ to: '/tableau-de-bord', search: { section: 'orders' }, replace: true })
    } else if (user.role === 'MERCHANT') {
      void navigate({ to: '/profil', replace: true })
    }
  }, [status, user, navigate])

  useEffect(() => {
    let active = true
    let cachedSnapshot: {
      categories?: PublicCategory[]; popular?: Listing[]; recent?: Listing[]; services?: Listing[]
    } = {}
    try {
      const cached = window.localStorage.getItem('2ie-market-home-v1')
      if (cached) {
        cachedSnapshot = JSON.parse(cached) as typeof cachedSnapshot
        if (cachedSnapshot.categories) setCategories(cachedSnapshot.categories)
        if (cachedSnapshot.popular) setPopular(cachedSnapshot.popular)
        if (cachedSnapshot.recent) setRecent(cachedSnapshot.recent)
        if (cachedSnapshot.services) setServices(cachedSnapshot.services)
        if (cachedSnapshot.categories || cachedSnapshot.popular || cachedSnapshot.recent || cachedSnapshot.services) setLoading(false)
      }
    } catch {
      try { window.localStorage.removeItem('2ie-market-home-v1') } catch { /* Stockage indisponible. */ }
    }
    ;(async () => {
      try {
        const [categoryResult, popularResult, recentResult, serviceResult] = await Promise.allSettled([
          marketApi.categories(),
          marketApi.search({ ...defaultSearchState, sort: 'popular', limit: 8 }),
          marketApi.search({ ...defaultSearchState, sort: 'recent', limit: 8 }),
          marketApi.search({ ...defaultSearchState, type: 'SERVICE', sort: 'popular', limit: 8 }),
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
          window.localStorage.setItem('2ie-market-home-v1', JSON.stringify(snapshot))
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
  }, [showToast])

  function goSearch(patch: Partial<SearchState> = {}) {
    void navigate({ to: '/recherche', search: { ...defaultSearchState, ...patch, page: 1 } })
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
      <section className="container-premium py-4">
        <Link to="/evenements" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-black">
          <div><p className="text-xs font-black uppercase tracking-[.16em] text-brand-600">Studify campus</p><h2 className="mt-1 text-lg font-black text-ink">Découvrez les événements de votre établissement</h2><p className="mt-1 text-sm text-ink-muted">Activités, rencontres et billets avec QR code individuel.</p></div>
          <span className="rounded-xl bg-black px-4 py-3 text-sm font-black text-white">Voir les événements</span>
        </Link>
      </section>
      <HomeDiscoverySection listings={[...popular, ...recent]} onSeeAll={() => goSearch({ sort: 'popular' })} />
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
