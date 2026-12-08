import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Bell, Building2, ChevronDown, Search, Settings } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../context/NotificationsContext'
import { marketApi, defaultSearchState, SEARCH_TYPE_FILTERS, SITE_FILTERS, AVAILABILITY_FILTERS, SEARCH_SORT_FILTERS, type Establishment, type SearchState } from '../../lib/market'
import { NotificationsPanel } from '../notifications/NotificationsPanel'

type Props = { value: string; onChange: (value: string) => void; onSubmit: () => void }

export function MarketplaceToolbar({ value, onChange, onSubmit }: Props) {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const { user } = useAuth()
  const { unreadCount } = useNotifications()
  const [schools, setSchools] = useState<Establishment[]>([])
  const [selected, setSelected] = useState('ALL')
  const [schoolQuery, setSchoolQuery] = useState('')
  const [panel, setPanel] = useState<'schools' | 'settings' | 'notifications' | 'search' | null>(null)
  const [activeSection, setActiveSection] = useState('pour-vous')
  const homeSections = [{ id: 'pour-vous', label: 'Pour vous' }, { id: 'a-la-une', label: 'À la une' }, { id: 'boutiques', label: 'Boutiques' }, { id: 'services', label: 'Services' }, { id: 'evenements', label: 'Événements' }, { id: 'nouveautes', label: 'Nouveautés' }, { id: 'exclusives', label: 'Exclusives' }]

  function selectHomeSection(id: string) {
    setActiveSection(id)
    window.dispatchEvent(new CustomEvent('studify-home-section-change', { detail: id }))
  }

  useEffect(() => { marketApi.establishments().then(({ establishments }) => setSchools(establishments)).catch(() => setSchools([])) }, [])
  useEffect(() => {
    const fromUrl = typeof search.establishmentId === 'string' && search.establishmentId ? search.establishmentId : ''
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('studify-establishment-id') : null
    setSelected(fromUrl || user?.establishment?.id || saved || 'ALL')
  }, [search.establishmentId, user?.establishment?.id])

  const filtered = useMemo(() => schools.filter((school) => (school.name + ' ' + (school.acronym ?? '') + ' ' + (school.city ?? '')).toLowerCase().includes(schoolQuery.toLowerCase())), [schools, schoolQuery])

  function chooseSchool(id: string) {
    setSelected(id)
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('studify-establishment-id', id)
      if (window.location.pathname === '/') {
        window.dispatchEvent(new CustomEvent('studify-establishment-change', { detail: id }))
        setPanel(null); setSchoolQuery('')
        return
      }
    }
    setPanel(null); setSchoolQuery('')
    const nextSearch: SearchState = {
      ...defaultSearchState,
      q: typeof search.q === 'string' ? search.q : '',
      category: typeof search.category === 'string' ? search.category : '',
      type: SEARCH_TYPE_FILTERS.includes(search.type as SearchState['type']) ? search.type as SearchState['type'] : 'ALL',
      site: SITE_FILTERS.includes(search.site as SearchState['site']) ? search.site as SearchState['site'] : 'ALL',
      establishmentId: id === 'ALL' ? '' : id,
      availability: AVAILABILITY_FILTERS.includes(search.availability as SearchState['availability']) ? search.availability as SearchState['availability'] : 'ALL',
      sort: SEARCH_SORT_FILTERS.includes(search.sort as SearchState['sort']) ? search.sort as SearchState['sort'] : 'recent',
      page: 1,
      limit: typeof search.limit === 'number' ? search.limit : defaultSearchState.limit,
    }
    void navigate({ to: '/recherche', search: nextSearch })
  }
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setPanel(null); onSubmit() }

  return <section className="w-full bg-white">
    <div className="w-full bg-[#FF0000]">
      <div className="container-premium py-2 sm:py-3">
      <div className="flex w-full min-w-0 items-center justify-between gap-2 px-3 py-2.5 text-white sm:px-4">
        <div className="relative min-w-0 shrink-0">
          <button type="button" onClick={() => setPanel(panel === 'schools' ? null : 'schools')} aria-expanded={panel === 'schools'} aria-label="Filtrer par établissement" className="flex h-10 max-w-[7.5rem] items-center gap-1.5 rounded-xl border border-white/70 bg-transparent px-2.5 text-xs font-bold text-white hover:bg-white/15 sm:h-11 sm:max-w-[12rem] sm:px-3">
            <Building2 className="h-4 w-4 shrink-0 text-white" /><span className="truncate">{selected === 'ALL' ? 'Tout' : schools.find((school) => school.id === selected)?.acronym ?? schools.find((school) => school.id === selected)?.name ?? 'Écoles'}</span><ChevronDown className="h-3 w-3 shrink-0" />
          </button>
          {panel === 'schools' && <>
            <button type="button" aria-label="Fermer le filtre établissements" className="fixed inset-0 z-40 cursor-default" onClick={() => setPanel(null)} />
            <div className="absolute left-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl">
              <input autoFocus value={schoolQuery} onChange={(event) => setSchoolQuery(event.target.value)} placeholder="Rechercher une école…" className="h-10 w-full rounded-xl border border-neutral-300 px-3 text-sm text-black outline-none focus:border-black" />
              <div className="mt-2 max-h-72 overflow-y-auto">
                <button type="button" onClick={() => chooseSchool('ALL')} className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-bold text-black hover:bg-neutral-100">Tout Studify</button>
                {filtered.map((school) => <button key={school.id} type="button" onClick={() => chooseSchool(school.id)} className="block w-full rounded-lg px-3 py-2.5 text-left text-sm text-black hover:bg-neutral-100"><span className="block font-semibold">{school.name}</span><span className="text-xs text-neutral-500">{school.sector === 'PUBLIC' ? 'Public' : 'Privé'} · {school.city ?? 'Burkina Faso'}</span></button>)}
                {!filtered.length && <p className="px-3 py-4 text-xs text-neutral-500">Aucun établissement trouvé.</p>}
              </div>
            </div>
          </>}
        </div>

        <h1 className="min-w-0 flex-1 text-center text-2xl font-black tracking-tight text-white sm:text-3xl">Studify</h1>

        <nav aria-label="Navigation principale" className="hidden lg:flex shrink-0 items-center gap-5 xl:gap-7">
          <a href="/" aria-current={typeof window !== 'undefined' && window.location.pathname === '/' ? 'page' : undefined} className="whitespace-nowrap text-sm font-black tracking-tight text-white transition-opacity hover:opacity-75 xl:text-base">Accueil</a>
          <a href="/recherche" className="whitespace-nowrap text-sm font-black tracking-tight text-white transition-opacity hover:opacity-75 xl:text-base">Explorer</a>
          <a href="/evenements" className="whitespace-nowrap text-sm font-black tracking-tight text-white transition-opacity hover:opacity-75 xl:text-base">Événements</a>
          <a href="/favoris" className="whitespace-nowrap text-sm font-black tracking-tight text-white transition-opacity hover:opacity-75 xl:text-base">Favoris</a>
          <a href="/commandes" className="whitespace-nowrap text-sm font-black tracking-tight text-white transition-opacity hover:opacity-75 xl:text-base">Commandes</a>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button type="button" onClick={() => setPanel(panel === 'search' ? null : 'search')} aria-label="Ouvrir la recherche" aria-expanded={panel === 'search'} className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/60 bg-white/10 text-white transition-colors hover:bg-white/20 sm:h-11 sm:w-11"><Search className="h-5 w-5" /></button>
          <div className="relative">
            <button type="button" onClick={() => setPanel(panel === 'settings' ? null : 'settings')} aria-label="Paramètres" aria-expanded={panel === 'settings'} className="flex h-10 w-10 items-center justify-center rounded-xl border-0 bg-transparent text-white transition-colors hover:bg-white/15 sm:h-11 sm:w-11"><Settings className="h-4 w-4" /></button>
            {panel === 'settings' && <div className="absolute right-0 top-full z-50 mt-2 w-48 rounded-xl border border-neutral-200 bg-white p-2 shadow-xl">{[['Mon profil','/profil'],['Mes commandes','/commandes'],['Mes favoris','/favoris'],['Événements','/evenements'],['Mes billets','/billets'],['Contrôle des billets','/evenements/controle'],['Connexion','/connexion']].filter(([label]) => label !== 'Connexion' || !user).map(([label, href]) => <a key={href} href={href} className="block rounded-lg px-3 py-2.5 text-sm text-black hover:bg-neutral-100">{label}</a>)}</div>}
          </div>
          <div className="relative">
            <button type="button" onClick={() => setPanel(panel === 'notifications' ? null : 'notifications')} aria-label="Notifications" aria-expanded={panel === 'notifications'} className="relative flex h-10 w-10 items-center justify-center rounded-xl border-0 bg-transparent text-white transition-colors hover:bg-white/15 sm:h-11 sm:w-11"><Bell className="h-4 w-4" />{unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[9px] font-bold text-[#FF0000]">{unreadCount > 99 ? '99+' : unreadCount}</span>}</button>
            {panel === 'notifications' && <div className="absolute right-0 top-full z-50 mt-2 w-[min(23rem,calc(100vw-1.5rem))] rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl"><NotificationsPanel limit={4} /></div>}
          </div>
        </div>
      </div>
      </div>
    </div>

      <div className="container-premium space-y-3 py-3 sm:py-4">
      <nav aria-label="Rubriques de l’accueil" className="-mx-1 flex items-center gap-1 overflow-x-auto border-b border-neutral-100 px-1 pb-2 scrollbar-none">
        {homeSections.map((section) => <button key={section.id} type="button" onClick={() => selectHomeSection(section.id)} aria-current={activeSection === section.id ? 'page' : undefined} className={`relative shrink-0 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition-all sm:px-4 sm:text-sm ${activeSection === section.id ? 'bg-[#FF0000] text-white shadow-md shadow-red-200' : 'bg-neutral-50 text-neutral-600 hover:bg-neutral-100 hover:text-black'}`}>{section.label}{activeSection === section.id && <span className="absolute -bottom-2 left-1/2 h-1 w-5 -translate-x-1/2 rounded-full bg-[#FF0000]" />}</button>)}
      </nav>
      {panel === 'search' && <form onSubmit={submit} role="search" className="flex h-12 w-full min-w-0 animate-in slide-in-from-top-2 items-center gap-2 rounded-2xl border border-neutral-200 bg-white px-3 shadow-lg duration-200 focus-within:border-[#FF0000]">
        <Search className="h-4 w-4 shrink-0 text-neutral-500" />
        <input autoFocus id="marketplace-search" type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder="Rechercher un produit, un service, une boutique…" aria-label="Rechercher un produit ou un service" className="h-full min-w-0 flex-1 bg-transparent text-sm text-black outline-none placeholder:text-neutral-400" />
        <button type="submit" aria-label="Lancer la recherche" className="flex h-9 shrink-0 items-center justify-center rounded-xl bg-black px-4 text-xs font-bold text-white">Rechercher</button>
        <button type="button" onClick={() => setPanel(null)} aria-label="Fermer la recherche" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-neutral-600">×</button>
      </form>}
      </div>
  </section>
}
