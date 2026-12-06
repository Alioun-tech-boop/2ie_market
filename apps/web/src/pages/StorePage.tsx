import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { ArrowLeft, CalendarDays, MapPin, Search, Star, Store as StoreIcon } from 'lucide-react'
import { ListingCard } from '../components/market/ListingCard'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../context/AuthContext'
import { ApiError, assetUrl, userErrorMessage } from '../lib/auth'
import { siteLabel } from '../lib/format'
import { marketApi, type Listing, type PublicStore, type StoreReview } from '../lib/market'

type Tab = 'all' | 'products' | 'services' | 'reviews'

export default function StorePage() {
  const { slug } = useParams({ from: '/boutique/$slug' })
  const { user } = useAuth()
  const { showToast } = useToast()
  const [store, setStore] = useState<PublicStore | null>(null)
  const [allListings, setAllListings] = useState<Listing[]>([])
  const [reviews, setReviews] = useState<StoreReview[]>([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [tab, setTab] = useState<Tab>('all')
  const [query, setQuery] = useState('')
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewSubmitting, setReviewSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setNotFound(false)
    Promise.all([marketApi.store(slug), marketApi.storeListings(slug), marketApi.reviews(slug)])
      .then(([s, l, r]) => {
        if (!active) return
        setStore(s.store)
        setAllListings(l.listings)
        setReviews(r.reviews)
      })
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof ApiError && error.status === 404) setNotFound(true)
        else showToast({ tone: 'info', title: 'Chargement impossible', description: 'Réessayez dans un instant.' })
      })
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [slug, showToast])

  const visibleListings = useMemo(() => {
    let list = allListings
    if (tab === 'products') list = list.filter((item) => item.type !== 'SERVICE')
    if (tab === 'services') list = list.filter((item) => item.type === 'SERVICE')
    const needle = query.trim().toLowerCase()
    if (needle) list = list.filter((item) => `${item.title} ${item.description} ${item.category?.name ?? ''}`.toLowerCase().includes(needle))
    return list
  }, [allListings, tab, query])

  if (loading) {
    return (
      <main className="container-premium py-10">
        <Skeleton className="h-52 w-full rounded-3xl" />
        <Skeleton className="mt-8 h-12 w-full max-w-lg" />
        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4">
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}
        </div>
      </main>
    )
  }

  if (notFound || !store) {
    return (
      <main className="container-premium py-16">
        <EmptyState
          icon={StoreIcon}
          title="Boutique introuvable"
          description="Cette boutique n'existe plus ou n'est pas disponible pour le moment."
          action={<Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft className="h-4 w-4" /> Retour à l'accueil</Link>}
        />
      </main>
    )
  }

  const logo = assetUrl(store.logoUrl)
  const cover = assetUrl(store.coverUrl)
  const isOwner = user?.store?.id === store.id
  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'all', label: 'Tout voir', count: allListings.length },
    { key: 'products', label: 'Produits', count: store.counts.products },
    { key: 'services', label: 'Services', count: store.counts.services },
    ...(store.reviews.enabled ? [{ key: 'reviews' as const, label: 'Avis', count: store.reviews.count }] : []),
  ]

  return (
    <main className="pb-16">
      <section className="store-profile">
        <div className="store-hero">
          {cover ? <img src={cover} alt={`Couverture de la boutique ${store.name}`} className="store-hero-image" /> : logo ? <img src={logo} alt={`Logo de la boutique ${store.name}`} className="store-hero-image" /> : (
            <div className="store-hero-fallback">{store.name.slice(0, 1).toUpperCase()}</div>
          )}
          <div className="store-hero-shade" />
          <Link to="/" className="store-hero-back" aria-label="Retour à la marketplace">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="store-hero-name">{store.name}</div>
        </div>

        <div className="store-profile-info">
          <div className="store-profile-heading">
            <div className="min-w-0">
              <h1 className="store-profile-title">{store.name}</h1>
              {isOwner && <span className="store-owner-mark">VOTRE BOUTIQUE</span>}
              {!store.isActive && <span className="store-paused-mark">EN PAUSE</span>}
            </div>
            {isOwner && <Link to="/tableau-de-bord" className="store-manage-link">GÉRER</Link>}
          </div>
          <div className="store-profile-facts">
            <span><MapPin />{store.site ? siteLabel(store.site) : store.establishment?.name ?? 'Burkina Faso'}</span>
            <span><CalendarDays />Depuis {new Date(store.createdAt).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</span>
            {store.reviews.average && <span><Star className="store-rating-star" />{store.reviews.average}/5 ({store.reviews.count})</span>}
          </div>
          {store.description && <p className="store-profile-description">{store.description}</p>}
          <p className="store-profile-note">Localisation précise communiquée lors de la commande. Aucun paiement en ligne.</p>
        </div>
      </section>

      <section className="container-premium py-8 lg:py-10">
        <div className="flex flex-col gap-4 border-b border-line lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-1 overflow-x-auto">
            {tabs.map((item) => (
              <button key={item.key} type="button" onClick={() => setTab(item.key)} className={`whitespace-nowrap rounded-t-xl px-4 py-3 text-sm font-semibold transition-colors ${tab === item.key ? 'border-b-2 border-brand-700 text-brand-800' : 'text-ink-muted hover:text-brand-700'}`}>
                {item.label}{item.count !== undefined && <span className="ml-1.5 text-xs text-ink-soft">{item.count}</span>}
              </button>
            ))}
          </div>
          {tab !== 'reviews' && (
            <div className="relative mb-3 lg:w-64">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher dans cette boutique" className="h-10 w-full rounded-xl border border-line bg-white pl-9 pr-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10" />
            </div>
          )}
        </div>

        {tab === 'reviews' ? (
          <div className="mt-8">
            {user && !isOwner && store.reviews.enabled && (
              <form
                className="mb-6 rounded-2xl border border-line bg-white p-5"
                onSubmit={async (event) => {
                  event.preventDefault()
                  if (reviewSubmitting) return
                  setReviewSubmitting(true)
                  try {
                    await marketApi.submitReview(slug, { rating: reviewRating, comment: reviewComment.trim() })
                    const refreshed = await marketApi.reviews(slug)
                    setReviews(refreshed.reviews)
                    setReviewComment('')
                    showToast({ tone: 'success', title: 'Avis enregistré', description: 'Merci pour votre retour.' })
                  } catch (error) {
                    showToast({ tone: 'info', title: 'Avis non envoyé', description: userErrorMessage(error, 'Pour publier un avis, vous devez avoir effectué une commande terminée auprès de cette boutique.') })
                  } finally {
                    setReviewSubmitting(false)
                  }
                }}
              >
                <h2 className="text-sm font-bold text-ink">Votre avis sur cette boutique</h2>
                <p className="mt-1 text-xs text-ink-muted">Disponible après une commande terminée.</p>
                <div className="mt-3 flex items-center gap-1" role="radiogroup" aria-label="Note sur cinq étoiles">
                  {Array.from({ length: 5 }, (_, index) => {
                    const value = index + 1
                    return (
                      <button key={value} type="button" onClick={() => setReviewRating(value)} aria-label={`${value} étoile(s)`} aria-pressed={reviewRating === value} className="rounded p-1 text-amber-500">
                        <Star className={`h-6 w-6 ${value <= reviewRating ? 'fill-current' : ''}`} />
                      </button>
                    )
                  })}
                </div>
                <textarea value={reviewComment} onChange={(event) => setReviewComment(event.target.value)} maxLength={1000} rows={3} placeholder="Partagez votre expérience (facultatif)" className="mt-3 w-full rounded-xl border border-line p-3 text-sm outline-none focus:border-brand-400" />
                <button type="submit" disabled={reviewSubmitting} className="mt-3 inline-flex h-10 items-center rounded-xl bg-brand-800 px-4 text-xs font-bold text-white disabled:opacity-50">
                  {reviewSubmitting ? 'Publication…' : 'Publier mon avis'}
                </button>
              </form>
            )}
            {reviews.length === 0 ? (
              <EmptyState icon={Star} title="Les avis arrivent bientôt" description="Les avis seront publiés après les premières commandes finalisées." />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {reviews.map((review) => (
                  <article key={review.id} className="rounded-2xl border border-line bg-white p-5">
                    <div className="flex items-center gap-1 text-accent-600">
                      {Array.from({ length: review.rating }, (_, i) => <Star key={i} className="h-3.5 w-3.5 fill-current" aria-hidden="true" />)}
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-ink">{review.comment ?? 'Avis publié.'}</p>
                    <p className="mt-4 text-xs font-semibold text-ink-muted">{review.author.firstName} {review.author.lastName[0]}.</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : visibleListings.length === 0 ? (
          <div className="mt-8">
            <EmptyState title="Aucune annonce pour le moment" description={query ? 'Aucun résultat pour cette recherche dans cette boutique.' : 'Le commerçant n’a pas encore publié d’annonce dans cette catégorie.'} />
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
            {visibleListings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
          </div>
        )}
      </section>
    </main>
  )
}
