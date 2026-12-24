import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarDays, MapPin, Search, Store } from 'lucide-react'
import { MarketplaceToolbar } from '../components/layout/MarketplaceToolbar'
import { ListingCard } from '../components/market/ListingCard'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { useAuth } from '../context/AuthContext'
import { assetUrl } from '../lib/auth'
import { AVAILABILITY_FILTERS, SEARCH_SORT_FILTERS, SEARCH_TYPE_FILTERS, SITE_FILTERS, defaultSearchState, marketApi, type Establishment, type Listing, type PublicCategory, type SearchResponse, type SearchState, type StoreDirectoryItem } from '../lib/market'
import { eventsApi, type StudifyEvent } from '../lib/events'

type SearchTab = 'ALL' | 'LISTINGS' | 'STORES' | 'EVENTS'
const tabs: Array<{ id: SearchTab; label: string }> = [
  { id: 'ALL', label: 'Tout' },
  { id: 'LISTINGS', label: 'Annonces' },
  { id: 'STORES', label: 'Boutiques' },
  { id: 'EVENTS', label: 'Événements' },
]
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr')

export default function GlobalSearchPage() {
  const search = useSearch({ from: '/recherche' })
  const navigate = useNavigate()
  const { status, user } = useAuth()
  const [queryInput, setQueryInput] = useState(search.q ?? '')
  const [activeTab, setActiveTab] = useState<SearchTab>('ALL')
  const [listings, setListings] = useState<Listing[]>([])
  const [pagination, setPagination] = useState<SearchResponse['pagination'] | null>(null)
  const [categories, setCategories] = useState<PublicCategory[]>([])
  const [establishments, setEstablishments] = useState<Establishment[]>([])
  const [minPriceInput, setMinPriceInput] = useState(search.minPriceCents === undefined ? '' : String(search.minPriceCents / 100))
  const [maxPriceInput, setMaxPriceInput] = useState(search.maxPriceCents === undefined ? '' : String(search.maxPriceCents / 100))
  const [stores, setStores] = useState<StoreDirectoryItem[]>([])
  const [events, setEvents] = useState<StudifyEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const q = (search.q ?? '').trim()
  const category = search.category ?? ''
  const effectiveEstablishmentId = search.establishmentId === 'ALL' ? undefined : search.establishmentId || (status === 'authenticated' ? user?.establishment?.id : undefined)
  const updateSearch = (patch: Partial<SearchState>) => { void navigate({ to: '/recherche', search: { ...search, ...patch, page: patch.page ?? 1 } }) }
  const applyPriceRange = () => {
    const min = minPriceInput.trim() === '' ? undefined : Number(minPriceInput)
    const max = maxPriceInput.trim() === '' ? undefined : Number(maxPriceInput)
    if ((min !== undefined && (!Number.isFinite(min) || min < 0)) || (max !== undefined && (!Number.isFinite(max) || max < 0)) || (min !== undefined && max !== undefined && min > max)) { setError('Vérifiez la fourchette de prix : les montants doivent être positifs et le minimum inférieur au maximum.'); return }
    setError('')
    updateSearch({ minPriceCents: min === undefined ? undefined : Math.round(min * 100), maxPriceCents: max === undefined ? undefined : Math.round(max * 100) })
  }
  useEffect(() => setQueryInput(q), [q])

  useEffect(() => {
    marketApi.categories().then(({ categories: result }) => setCategories(result)).catch(() => setCategories([]))
    marketApi.establishments().then(({ establishments: result }) => setEstablishments(result)).catch(() => setEstablishments([]))
  }, [])

  useEffect(() => {
    setMinPriceInput(search.minPriceCents === undefined ? '' : String(search.minPriceCents / 100))
    setMaxPriceInput(search.maxPriceCents === undefined ? '' : String(search.maxPriceCents / 100))
  }, [search.minPriceCents, search.maxPriceCents])

  useEffect(() => {
    if (category) setActiveTab('LISTINGS')
  }, [category])

  // Apply the search while the user types, with a short debounce to avoid
  // firing a network request for every keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nextQuery = queryInput.trim()
      if (nextQuery === q) return
      setActiveTab('ALL')
      void navigate({ to: '/recherche', search: { ...search, q: nextQuery, page: 1 } })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [queryInput, q, navigate, search])

  useEffect(() => {
    if (status === 'loading') return
    let active = true
    setLoading(true)
    setError('')
    Promise.allSettled([
      marketApi.search({ ...defaultSearchState, q, category, type: search.type, site: search.site, establishmentId: effectiveEstablishmentId, availability: search.availability, promoOnly: search.promoOnly, minPriceCents: search.minPriceCents, maxPriceCents: search.maxPriceCents, sort: search.sort, page: search.page, limit: defaultSearchState.limit }),
      marketApi.stores(effectiveEstablishmentId),
      eventsApi.list(),
    ]).then(([listingResult, storeResult, eventResult]) => {
      if (!active) return
      if (listingResult.status === 'fulfilled') { setListings(listingResult.value.listings); setPagination(listingResult.value.pagination) }
      else { setListings([]); setPagination(null) }
      if (storeResult.status === 'fulfilled') setStores(storeResult.value.stores)
      else setStores([])
      if (eventResult.status === 'fulfilled') setEvents(eventResult.value.events)
      else setEvents([])
      if ([listingResult, storeResult, eventResult].every((result) => result.status === 'rejected')) {
        setError('La recherche est momentanément indisponible. Vérifiez votre connexion puis réessayez.')
      }
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [q, category, search.type, search.site, search.availability, search.promoOnly, search.minPriceCents, search.maxPriceCents, search.sort, search.page, effectiveEstablishmentId, status, user?.establishment?.id])

  const matchingStores = useMemo(() => {
    const needle = normalize(q)
    return stores.filter((store) => !needle || normalize([
      store.name, store.slug, store.establishment?.name ?? '', store.establishment?.acronym ?? '',
    ].join(' ')).includes(needle))
  }, [stores, q])
  const matchingEvents = useMemo(() => {
    const needle = normalize(q)
    return events.filter((event) => !needle || normalize([
      event.title, event.description, event.location, event.establishment?.name ?? '', event.establishment?.acronym ?? '',
    ].join(' ')).includes(needle))
  }, [events, q])

  function submit(event?: FormEvent) {
    event?.preventDefault()
    const nextQuery = queryInput.trim()
    setQueryInput(nextQuery)
    setActiveTab('ALL')
    void navigate({ to: '/recherche', search: { ...search, q: nextQuery, page: 1 } })
  }

  const visibleTabs = category ? tabs.filter((tab) => tab.id === 'LISTINGS') : tabs
  const counts: Record<SearchTab, number> = {
    ALL: category ? (pagination?.total ?? listings.length) : (pagination?.total ?? listings.length) + matchingStores.length + matchingEvents.length,
    LISTINGS: pagination?.total ?? listings.length,
    STORES: matchingStores.length,
    EVENTS: matchingEvents.length,
  }
  const showListings = activeTab === 'ALL' || activeTab === 'LISTINGS'
  const showStores = !category && (activeTab === 'ALL' || activeTab === 'STORES')
  const showEvents = !category && (activeTab === 'ALL' || activeTab === 'EVENTS')

  return <main className="global-search-page min-w-0 bg-canvas pb-16">
    <div className="sticky top-0 z-[60] w-full bg-white">
      <MarketplaceToolbar value={queryInput} onChange={setQueryInput} onSubmit={() => submit()} showHomeSections={false} />
    </div>
    <div className="container-premium pt-5 lg:pt-7">
      <form onSubmit={submit} role="search" className="mb-5 flex h-12 items-center gap-2 rounded-2xl border border-neutral-200 bg-white px-3 shadow-sm">
        <Search className="h-5 w-5 shrink-0 text-neutral-500" />
        <input value={queryInput} onChange={(event) => setQueryInput(event.target.value)} placeholder="Une annonce, une boutique, un événement…" aria-label="Rechercher dans tout Studify" className="h-full min-w-0 flex-1 bg-transparent text-sm font-medium text-ink outline-none placeholder:text-neutral-400" />
        <button type="submit" className="rounded-xl bg-black px-4 py-2 text-xs font-black text-white transition hover:bg-neutral-800">Rechercher</button>
      </form>
      <nav aria-label="Filtrer par catégorie" className="scrollbar-none mb-4 flex gap-2 overflow-x-auto pb-1">
        <button type="button" onClick={() => { setActiveTab('ALL'); void navigate({ to: '/recherche', search: { ...search, category: '', page: 1 } }) }} aria-pressed={!category} className={!category ? 'shrink-0 rounded-full bg-black px-4 py-2 text-xs font-black text-white' : 'shrink-0 rounded-full border border-line bg-white px-4 py-2 text-xs font-bold text-neutral-600'}>
          Toutes les catégories
        </button>
        {categories.map((item) => <button key={item.id} type="button" onClick={() => { setActiveTab('LISTINGS'); void navigate({ to: '/recherche', search: { ...search, category: item.slug, page: 1 } }) }} aria-pressed={category === item.slug} className={category === item.slug ? 'shrink-0 rounded-full bg-black px-4 py-2 text-xs font-black text-white' : 'shrink-0 rounded-full border border-line bg-white px-4 py-2 text-xs font-bold text-neutral-600'}>{item.name}<span className={category === item.slug ? 'ml-2 rounded-full bg-white/20 px-2 py-0.5' : 'ml-2 rounded-full bg-neutral-100 px-2 py-0.5'}>{item.count}</span></button>)}
      </nav>

      <section aria-label="Filtres des annonces" className="mb-5 rounded-2xl border border-line bg-white p-3 shadow-sm sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black text-ink">Affiner les annonces</h2>
          <button type="button" onClick={() => { setMinPriceInput(''); setMaxPriceInput(''); updateSearch({ ...defaultSearchState, q, category, establishmentId: search.establishmentId }) }} className="text-xs font-bold text-brand-800">Réinitialiser les filtres</button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <label className="min-w-0 text-xs font-bold text-ink-muted">Type
            <select value={search.type} onChange={(event) => updateSearch({ type: event.target.value as SearchState['type'] })} className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-2 text-sm text-ink">
              {SEARCH_TYPE_FILTERS.map((value) => <option key={value} value={value}>{({ ALL: 'Tous', PRODUCT: 'Produits', PHYSICAL: 'Neuf', SECOND_HAND: 'Seconde main', SERVICE: 'Services' } as Record<string, string>)[value]}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-xs font-bold text-ink-muted">Site
            <select value={search.site} onChange={(event) => updateSearch({ site: event.target.value as SearchState['site'] })} className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-2 text-sm text-ink">
              {SITE_FILTERS.map((value) => <option key={value} value={value}>{value === 'ALL' ? 'Tous les sites' : value === 'OUAGA' ? 'Ouagadougou' : 'Kamboinsin'}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-xs font-bold text-ink-muted">Établissement
            <select value={search.establishmentId || user?.establishment?.id || 'ALL'} onChange={(event) => updateSearch({ establishmentId: event.target.value })} className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-2 text-sm text-ink">
              {user?.establishment?.id && <option value={user.establishment.id}>Mon établissement</option>}
              <option value="ALL">Tous les établissements</option>
              {establishments.filter((item) => item.id !== user?.establishment?.id).map((item) => <option key={item.id} value={item.id}>{item.acronym || item.name}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-xs font-bold text-ink-muted">Disponibilité
            <select value={search.availability} onChange={(event) => updateSearch({ availability: event.target.value as SearchState['availability'] })} className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-2 text-sm text-ink">
              {AVAILABILITY_FILTERS.map((value) => <option key={value} value={value}>{({ ALL: 'Toutes', AVAILABLE: 'Disponible', OUT_OF_STOCK: 'Épuisé', PAUSED: 'En pause' } as Record<string, string>)[value]}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-xs font-bold text-ink-muted">Trier par
            <select value={search.sort} onChange={(event) => updateSearch({ sort: event.target.value as SearchState['sort'] })} className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-2 text-sm text-ink">
              {SEARCH_SORT_FILTERS.map((value) => <option key={value} value={value}>{({ recent: 'Plus récentes', popular: 'Popularité', 'price-asc': 'Prix croissant', 'price-desc': 'Prix décroissant' } as Record<string, string>)[value]}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 self-end rounded-xl border border-line px-3 py-2.5 text-xs font-bold text-ink">
            <input type="checkbox" checked={Boolean(search.promoOnly)} onChange={(event) => updateSearch({ promoOnly: event.target.checked })} className="h-4 w-4 accent-blue-700" /> Promotions
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="min-w-[7rem] flex-1 text-xs font-bold text-ink-muted">Prix minimum (FCFA)
            <input inputMode="decimal" type="number" min="0" value={minPriceInput} onChange={(event) => setMinPriceInput(event.target.value)} className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink" placeholder="0" />
          </label>
          <label className="min-w-[7rem] flex-1 text-xs font-bold text-ink-muted">Prix maximum (FCFA)
            <input inputMode="decimal" type="number" min="0" value={maxPriceInput} onChange={(event) => setMaxPriceInput(event.target.value)} className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink" placeholder="Sans limite" />
          </label>
          <button type="button" onClick={applyPriceRange} className="h-10 rounded-xl bg-brand-800 px-4 text-xs font-black text-white">Appliquer le prix</button>
        </div>
      </section>

      <nav aria-label="Types de résultats" className="scrollbar-none mb-6 flex gap-2 overflow-x-auto border-b border-line pb-3">
        {visibleTabs.map((tab) => <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} aria-pressed={activeTab === tab.id} className={activeTab === tab.id ? 'shrink-0 rounded-full bg-black px-4 py-2 text-xs font-black text-white' : 'shrink-0 rounded-full bg-white px-4 py-2 text-xs font-bold text-neutral-600 hover:bg-neutral-100'}>{tab.label}<span className={activeTab === tab.id ? 'ml-2 rounded-full bg-white/20 px-2 py-0.5' : 'ml-2 rounded-full bg-neutral-100 px-2 py-0.5'}>{counts[tab.id]}</span></button>)}
      </nav>
      {loading ? <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="h-64 rounded-2xl" />)}</div> : error ? <EmptyState title="Recherche impossible" description={error} /> : counts.ALL === 0 ? <EmptyState title="Aucun résultat" description="Aucune annonce, boutique ou événement ne correspond à votre recherche. Essayez d'autres mots-clés." /> : <div className="space-y-9">
        {showListings && <section aria-label="Annonces">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-black text-ink">Annonces <span className="ml-1 text-sm font-bold text-neutral-400">{listings.length}</span></h2>{activeTab === 'ALL' && listings.length > 0 && <button type="button" onClick={() => setActiveTab('LISTINGS')} className="text-xs font-bold text-brand-800">Tout voir</button>}</div>
          {listings.length ? <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}</div> : <p className="rounded-2xl bg-white p-5 text-sm text-neutral-500">Aucune annonce correspondante.</p>}
        </section>}
        {showStores && <section aria-label="Boutiques">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-black text-ink">Boutiques <span className="ml-1 text-sm font-bold text-neutral-400">{matchingStores.length}</span></h2>{activeTab === 'ALL' && matchingStores.length > 0 && <button type="button" onClick={() => setActiveTab('STORES')} className="text-xs font-bold text-brand-800">Tout voir</button>}</div>
          {matchingStores.length ? <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{matchingStores.map((store) => <Link key={store.id} to="/boutique/$slug" params={{ slug: store.slug }} className="group min-w-0 overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-card"><div className="flex aspect-[1.2/1] items-center justify-center overflow-hidden bg-neutral-100">{store.coverUrl || store.logoUrl ? <img src={assetUrl(store.coverUrl ?? store.logoUrl) ?? ''} alt={'Visuel de ' + store.name} loading="lazy" className="h-full w-full object-cover" /> : <Store className="h-10 w-10 text-neutral-400" />}</div><div className="p-3"><h3 className="line-clamp-1 text-sm font-black text-ink">{store.name}</h3><p className="mt-1 line-clamp-1 text-xs text-ink-muted">{store.establishment?.acronym || store.establishment?.name || 'Studify'}</p><p className="mt-2 text-[11px] font-bold text-brand-800">{store.listingCount} annonce(s)</p></div></Link>)}</div> : <p className="rounded-2xl bg-white p-5 text-sm text-neutral-500">Aucune boutique correspondante.</p>}
        </section>}
        {showEvents && <section aria-label="Événements">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-black text-ink">Événements <span className="ml-1 text-sm font-bold text-neutral-400">{matchingEvents.length}</span></h2>{activeTab === 'ALL' && matchingEvents.length > 0 && <button type="button" onClick={() => setActiveTab('EVENTS')} className="text-xs font-bold text-brand-800">Tout voir</button>}</div>
          {matchingEvents.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{matchingEvents.map((event) => <article key={event.id} className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm"><div className="aspect-[16/9] bg-neutral-100">{event.coverUrl && <img src={event.coverUrl} alt={'Affiche de ' + event.title} loading="lazy" className="h-full w-full object-cover" />}</div><div className="space-y-2 p-4"><p className="text-[11px] font-bold text-brand-700">{event.establishment?.acronym ?? event.establishment?.name ?? 'Événement public'}</p><h3 className="line-clamp-2 font-black text-ink">{event.title}</h3><p className="line-clamp-2 text-xs text-ink-muted">{event.description}</p><p className="flex items-center gap-1.5 text-xs text-ink-muted"><MapPin className="h-3.5 w-3.5" />{event.location}</p><p className="flex items-center gap-1.5 text-xs text-ink-muted"><CalendarDays className="h-3.5 w-3.5" />{new Date(event.startsAt).toLocaleDateString('fr-FR', { dateStyle: 'long' })}</p><button type="button" onClick={() => void navigate({ to: '/evenements/$id', params: { id: event.id } })} className="mt-2 w-full rounded-xl bg-black px-4 py-3 text-sm font-black text-white hover:bg-neutral-800">Voir l’événement</button></div></article>)}</div> : <p className="rounded-2xl bg-white p-5 text-sm text-neutral-500">Aucun événement correspondant.</p>}
        </section>}
      </div>}

      {showListings && pagination && pagination.pages > 1 && (
        <nav aria-label="Pagination des annonces" className="mt-8 flex items-center justify-center gap-3">
          <button type="button" disabled={pagination.page <= 1} onClick={() => updateSearch({ page: Math.max(1, pagination.page - 1) })} className="min-h-10 rounded-xl border border-line bg-white px-4 py-2 text-sm font-bold text-ink disabled:cursor-not-allowed disabled:opacity-40">Précédent</button>
          <span className="text-sm font-semibold text-ink-muted">Page {pagination.page} sur {pagination.pages}</span>
          <button type="button" disabled={!pagination.hasMore} onClick={() => updateSearch({ page: pagination.page + 1 })} className="min-h-10 rounded-xl border border-line bg-white px-4 py-2 text-sm font-bold text-ink disabled:cursor-not-allowed disabled:opacity-40">Suivant</button>
        </nav>
      )}
    </div>
  </main>
}
