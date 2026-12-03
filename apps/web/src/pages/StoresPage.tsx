import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, Store } from 'lucide-react'
import { assetUrl } from '../lib/auth'
import { marketApi, type Establishment, type StoreDirectoryItem } from '../lib/market'
import { useAuth } from '../context/AuthContext'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'

export default function StoresPage() {
  const { status, user } = useAuth()
  const [stores, setStores] = useState<StoreDirectoryItem[]>([])
  const [establishments, setEstablishments] = useState<Establishment[]>([])
  const [establishmentId, setEstablishmentId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    if (status === 'loading') return
    setEstablishmentId(status === 'authenticated' ? user?.establishment?.id ?? '' : '')
  }, [status, user?.establishment?.id])

  useEffect(() => {
    marketApi.establishments().then(({ establishments: items }) => setEstablishments(items)).catch(() => setEstablishments([]))
  }, [])

  useEffect(() => {
    if (status === 'loading') return
    let active = true
    setLoading(true)
    setError(false)
    marketApi.stores(establishmentId || undefined)
      .then(({ stores: items }) => { if (active) setStores(items) })
      .catch(() => { if (active) setError(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [establishmentId, retryCount, status]

  return (
    <main className="min-h-screen bg-canvas pb-16">
      <div className="container-premium pt-5 sm:pt-8">
        <Link to="/" className="mb-5 inline-flex items-center gap-2 text-sm font-bold text-ink-muted transition hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Retour à l’accueil
        </Link>
        <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-ink sm:text-3xl">Toutes les boutiques</h1>
            <p className="mt-1 text-sm text-ink-muted">Découvrez les boutiques des établissements présents sur Studify.</p>
          </div>
          <label className="w-full sm:w-80">
            <span className="mb-2 block text-xs font-extrabold text-ink-muted">Filtrer par établissement</span>
            <select value={establishmentId} onChange={(event) => setEstablishmentId(event.target.value)} className="h-12 w-full rounded-xl border border-line bg-white px-3 text-sm font-semibold text-ink outline-none transition focus:border-brand-500">
              <option value="">Toutes les écoles</option>
              {establishments.map((item) => <option key={item.id} value={item.id}>{item.acronym ? item.acronym + ' — ' + item.name : item.name}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-5 flex items-center justify-between">
          <p className="text-sm font-bold text-ink" aria-live="polite">{loading ? 'Chargement des boutiques…' : stores.length + ' boutique(s)'}</p>
          {establishmentId && <button type="button" onClick={() => setEstablishmentId('')} className="text-xs font-bold text-brand-800 hover:underline">Effacer le filtre</button>}
        </div>
        {loading ? (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-5">{Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="h-52 rounded-2xl" />)}</div>
        ) : error ? (
          <div className="mt-8"><EmptyState title="Boutiques indisponibles" description="Impossible de charger les boutiques pour le moment. Réessayez dans quelques instants." /><div className="mt-4 flex justify-center"><Button variant="outline" onClick={() => setRetryCount((value) => value + 1)}>Réessayer</Button></div></div>
        ) : stores.length === 0 ? (
          <div className="mt-8"><EmptyState title="Aucune boutique pour cet établissement" description="Aucune boutique active n’est actuellement disponible avec ce filtre." /></div>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-5">
            {stores.map((store) => <Link key={store.id} to="/boutique/$slug" params={{ slug: store.slug }} className="group min-w-0 overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-card">
              <div className="flex aspect-[1.2/1] items-center justify-center overflow-hidden bg-neutral-100">
                {store.coverUrl || store.logoUrl ? <img src={assetUrl(store.coverUrl ?? store.logoUrl) ?? ''} alt={'Visuel de ' + store.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" /> : <Store className="h-10 w-10 text-neutral-400" />}
              </div>
              <div className="p-3 sm:p-4">
                <h2 className="line-clamp-1 text-sm font-black text-ink sm:text-base">{store.name}</h2>
                <p className="mt-1 line-clamp-1 text-[11px] font-medium text-ink-muted sm:text-xs">{store.establishment?.acronym || store.establishment?.name || 'Établissement non renseigné'}</p>
                <p className="mt-2 text-[11px] font-bold text-brand-800">{store.listingCount} annonce(s)</p>
              </div>
            </Link>)}
          </div>
        )}
      </div>
    </main>
  )
}