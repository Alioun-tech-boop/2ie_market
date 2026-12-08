import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import {
  ArrowLeft, CheckCircle2, Clock3, ImageOff, MapPin, Minus, Package, Plus,
  Share2, ShoppingCart, Store as StoreIcon, ChevronLeft, ChevronRight, Star,
} from 'lucide-react'
import { FavoriteButton } from '../components/market/FavoriteButton'
import { ReportListingButton } from '../components/market/ReportListingButton'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Price } from '../components/ui/Price'
import { Skeleton } from '../components/ui/Skeleton'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import { ApiError, assetUrl, userErrorMessage } from '../lib/auth'
import { formatPrice, siteLabel } from '../lib/format'
import { conditionLabels, durationLabel } from '../lib/listingLabels'
import { marketApi, type Listing, type ListingReview } from '../lib/market'

export default function ListingPage() {
  const { id } = useParams({ from: '/annonce/$id' })
  const { status, activeSpace, switchSpace } = useAuth()
  const { addItem } = useCart()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [listing, setListing] = useState<Listing | null>(null)
  const [activePhoto, setActivePhoto] = useState(0)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [adding, setAdding] = useState(false)
  const [reviews, setReviews] = useState<ListingReview[]>([])
  const [reviewCount, setReviewCount] = useState(0)
  const [reviewAverage, setReviewAverage] = useState<number | null>(null)
  const [reviewsEnabled, setReviewsEnabled] = useState(true)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewSubmitting, setReviewSubmitting] = useState(false)

  useEffect(() => { setQuantity(1) }, [id])

  useEffect(() => {
    if (status !== 'authenticated' || activeSpace !== 'CLIENT') return
    void marketApi.recordListingView(id).catch(() => undefined)
  }, [id, status, activeSpace])

  useEffect(() => {
    let active = true
    setLoading(true)
    setNotFound(false)
    ;(async () => {
      try {
        const result = await marketApi.listing(id)
        if (!active) return
        setListing(result.listing)
        setActivePhoto(0)
      } catch (error: unknown) {
        if (!active) return
        if (error instanceof ApiError && error.status === 404) setNotFound(true)
        else showToast({ tone: 'info', title: 'Chargement impossible', description: 'Réessayez dans un instant.' })
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [id, showToast])

  useEffect(() => {
    let active = true
    marketApi.listingReviews(id).then((result) => {
      if (!active) return
      setReviewsEnabled(result.enabled)
      setReviews(result.reviews)
      setReviewCount(result.count)
      setReviewAverage(result.average)
    }).catch(() => undefined)
    return () => { active = false }
  }, [id])

  async function handleReviewSubmit() {
    if (status !== 'authenticated') { void navigate({ to: '/connexion' }); return }
    if (activeSpace !== 'CLIENT') { showToast({ tone: 'info', title: 'Espace vendeur', description: 'Passez à votre espace client pour laisser un avis.' }); return }
    if (!reviewComment.trim()) { showToast({ tone: 'info', title: 'Commentaire requis', description: 'Ajoutez un commentaire pour accompagner votre note.' }); return }
    setReviewSubmitting(true)
    try {
      await marketApi.submitListingReview(id, { rating: reviewRating, comment: reviewComment.trim() })
      const refreshed = await marketApi.listingReviews(id)
      setReviews(refreshed.reviews)
      setReviewCount(refreshed.count)
      setReviewAverage(refreshed.average)
      setReviewComment('')
      showToast({ tone: 'success', title: 'Avis publié', description: 'Merci pour votre retour.' })
    } catch (error) {
      showToast({ tone: 'info', title: 'Publication impossible', description: userErrorMessage(error, 'Cette annonce n’a pas pu être publiée. Vérifiez votre connexion et réessayez.') })
    } finally { setReviewSubmitting(false) }
  }

  if (loading) return (
    <main className="listing-detail-page">
      <div className="listing-detail-shell">
        <Skeleton className="aspect-[4/3] rounded-[2rem]" />
        <div className="space-y-4 p-5"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-5 w-1/3" /><Skeleton className="h-32 w-full rounded-2xl" /></div>
      </div>
    </main>
  )

  if (notFound || !listing) return (
    <main className="container-premium py-16">
      <EmptyState icon={StoreIcon} title="Annonce introuvable" description="Cette annonce n'est plus disponible ou a été retirée par le vendeur."
        action={<Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft className="h-4 w-4" /> Explorer la marketplace</Link>} />
    </main>
  )

  const photos = listing.photos.map((photo) => assetUrl(photo.url)).filter(Boolean) as string[]
  const mainPhoto = photos[activePhoto] ?? null
  const available = listing.availability === 'AVAILABLE'
  const maxQuantity = Math.max(1, Math.min(99, listing.quantity ?? 99))
  const totalPrice = listing.priceCents * Math.min(quantity, maxQuantity)

  async function handleAdd() {
    if (activeSpace !== 'CLIENT') { showToast({ tone: 'info', title: 'Espace vendeur', description: 'Passez à votre espace client pour commander.' }); return }
    if (status !== 'authenticated') { void navigate({ to: '/connexion' }); return }
    if (!available || adding) return
    setAdding(true)
    try {
      await addItem(listing!.id, Math.min(quantity, maxQuantity))
      showToast({ tone: 'success', title: 'Ajouté au panier', description: `« ${listing!.title} » · quantité ${Math.min(quantity, maxQuantity)}` })
      await navigate({ to: '/panier' })
    } catch {
      // Le contexte du panier affiche déjà la notification d'erreur.
    } finally { setAdding(false) }
  }

  async function handleShare() {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: listing!.title, text: `Découvrez ${listing!.title} sur Studify`, url })
      else { await navigator.clipboard.writeText(url); showToast({ tone: 'success', title: 'Lien copié', description: 'Vous pouvez partager cette annonce.' }) }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      try { await navigator.clipboard.writeText(url); showToast({ tone: 'success', title: 'Lien copié', description: 'Vous pouvez partager cette annonce.' }) }
      catch { showToast({ tone: 'info', title: 'Partage indisponible', description: 'Copiez le lien depuis la barre d’adresse.' }) }
    }
  }

  const changePhoto = (direction: number) => setActivePhoto((current) => (current + direction + photos.length) % photos.length)

  return (
    <main className="listing-detail-page">
      <div className="listing-detail-shell">
        <section className="listing-gallery" aria-label="Photos de l'annonce">
          <div className="listing-gallery-top">
            <Link to="/boutique/$slug" params={{ slug: listing.store.slug }} className="listing-gallery-icon" aria-label={`Retour à la boutique ${listing.store.name}`}>
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => void handleShare()} className="listing-gallery-icon" aria-label="Partager cette annonce"><Share2 className="h-4 w-4" /></button>
              <FavoriteButton listing={listing} compact className="listing-gallery-icon border-0 bg-white text-black shadow-none" />
            </div>
          </div>

          <div className="listing-gallery-image-wrap">
            {mainPhoto ? <img key={mainPhoto} src={mainPhoto} alt={listing.photos[activePhoto]?.alt || listing.title} className="listing-gallery-image" /> :
              <div className="flex h-full min-h-[300px] items-center justify-center text-white/50"><ImageOff className="h-14 w-14" /></div>}
            {photos.length > 1 && <>
              <button type="button" onClick={() => changePhoto(-1)} className="listing-gallery-arrow listing-gallery-arrow-left" aria-label="Photo précédente"><ChevronLeft /></button>
              <button type="button" onClick={() => changePhoto(1)} className="listing-gallery-arrow listing-gallery-arrow-right" aria-label="Photo suivante"><ChevronRight /></button>
            </>}
            <div className="listing-gallery-count">{photos.length ? `${activePhoto + 1} / ${photos.length}` : 'Photo indisponible'}</div>
          </div>

          {photos.length > 1 && <div className="listing-gallery-thumbs">
            {photos.map((photo, index) => <button key={listing.photos[index]?.id ?? photo} type="button" onClick={() => setActivePhoto(index)}
              aria-label={`Afficher la photo ${index + 1}`} aria-pressed={activePhoto === index}
              className={`listing-gallery-thumb ${activePhoto === index ? 'is-active' : ''}`}>
              <img src={photo} alt="" loading="lazy" />
            </button>)}
          </div>}
        </section>

        <section className="listing-info-panel">
          <div className="listing-info-content">
            {available && activeSpace === 'CLIENT' && <div className="listing-quantity-row">
              <div><span className="block text-base font-black text-black">{quantity} article(s)</span></div>
              <div className="listing-quantity-control">
                <button type="button" aria-label="Diminuer la quantité" disabled={quantity <= 1 || adding} onClick={() => setQuantity((value) => Math.max(1, value - 1))}><Minus /></button>
                <span>{quantity}</span>
                <button type="button" aria-label="Augmenter la quantité" disabled={quantity >= maxQuantity || adding} onClick={() => setQuantity((value) => Math.min(maxQuantity, value + 1))}><Plus /></button>
              </div>
            </div>}

            <div className="listing-title-price">
              <div className="min-w-0">
                <h1 className="listing-title">{listing.title}</h1>
              </div>
              <div className="listing-price-block text-right">{listing.originalPriceCents != null && listing.originalPriceCents > listing.priceCents && <><span className="block text-sm font-bold text-rose-600 line-through">{formatPrice(listing.originalPriceCents)}</span><span className="mb-1 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-700">PROMO</span></>}<Price cents={listing.priceCents} size="lg" /></div>
            </div>

            {listing.deliveryEnabled && listing.deliveryFeeCents !== null && <div className="listing-delivery-note">Livraison disponible · {formatPrice(listing.deliveryFeeCents)} / commande</div>}

            <div className="listing-detail-divider" />
            <section className="listing-section">
              <h2>Description</h2>
              <p className="listing-description">{listing.description}</p>
            </section>

            <dl className="listing-facts">
              {listing.condition && <div className="listing-fact"><dt><Package /> État</dt><dd>{conditionLabels[listing.condition]}</dd></div>}
              {listing.quantity !== null && <div className="listing-fact"><dt><Package /> Stock disponible</dt><dd>{listing.quantity} unité(s)</dd></div>}
              {listing.durationMinutes && <div className="listing-fact"><dt><Clock3 /> Durée</dt><dd>{durationLabel(listing.durationMinutes)}</dd></div>}
            </dl>

            {listing.requirements && <section className="listing-extra-panel"><h2>Conditions de réalisation</h2><p>{listing.requirements}</p></section>}
            {listing.options.length > 0 && <section className="listing-extra-panel">
              <h2>Options disponibles</h2>
              <ul className="mt-3 space-y-2">{listing.options.map((option) => <li key={option.name} className="flex items-center justify-between gap-3 text-sm">
                <span className="inline-flex items-center gap-2 text-ink-muted"><CheckCircle2 className="h-4 w-4 text-brand-500" />{option.name}</span>
                <span className="font-bold text-ink">+ {formatPrice(option.priceCents)}</span>
              </li>)}</ul>
            </section>}

            {reviewsEnabled && <section className="listing-extra-panel space-y-4" aria-labelledby="listing-reviews-title">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h2 id="listing-reviews-title">Avis sur cette annonce</h2><p className="mt-1 text-xs text-neutral-500">{reviewCount} avis · note moyenne</p></div>
                <div className="flex items-center gap-2"><span className="text-2xl font-black text-black">{reviewAverage?.toFixed(1) ?? '—'}</span><span className="flex items-center gap-0.5 text-amber-500">{Array.from({ length: 5 }, (_, index) => <Star key={index} className="h-4 w-4" fill={index < Math.round(reviewAverage ?? 0) ? 'currentColor' : 'none'} />)}</span></div>
              </div>
              {status === 'authenticated' && activeSpace === 'CLIENT' ? <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
                <p className="text-sm font-bold text-black">Votre avis</p>
                <div className="mt-2 flex items-center gap-1" role="group" aria-label="Votre note sur 5">
                  {Array.from({ length: 5 }, (_, index) => <button key={index} type="button" onClick={() => setReviewRating(index + 1)} aria-label={`Noter ${index + 1} sur 5`} className="rounded-md p-1 text-amber-500"><Star className="h-6 w-6" fill={index < reviewRating ? 'currentColor' : 'none'} /></button>)}
                </div>
                <textarea value={reviewComment} onChange={(event) => setReviewComment(event.target.value)} maxLength={1000} rows={3} placeholder="Partagez votre expérience avec les autres utilisateurs…" className="mt-3 w-full rounded-xl border border-neutral-200 bg-white p-3 text-sm text-black outline-none focus:border-neutral-500" />
                <Button className="mt-3" size="sm" loading={reviewSubmitting} onClick={() => void handleReviewSubmit()}>Publier mon avis</Button>
              </div> : <p className="rounded-xl bg-neutral-50 p-3 text-xs text-neutral-600">{status === 'authenticated' ? 'Passez dans votre espace client pour noter cette annonce.' : 'Connectez-vous pour noter cette annonce et laisser un commentaire.'}</p>}
              {reviews.length ? <div className="space-y-3">{reviews.map((review) => <article key={review.id} className="border-t border-neutral-100 pt-3">
                <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold text-black">{review.author.firstName} {review.author.lastName}</p><span className="flex items-center gap-0.5 text-amber-500">{Array.from({ length: 5 }, (_, index) => <Star key={index} className="h-3 w-3" fill={index < review.rating ? 'currentColor' : 'none'} />)}</span></div>
                {review.comment && <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-neutral-700">{review.comment}</p>}
                <time className="mt-1 block text-[10px] text-neutral-400">{new Date(review.createdAt).toLocaleDateString('fr-FR')}</time>
              </article>)}</div> : <p className="text-xs text-neutral-500">Aucun avis pour le moment. Soyez le premier à partager votre expérience.</p>}
            </section>}

            <section className="listing-seller-card">
              <div className="flex items-center gap-3">
                <div className="listing-seller-avatar">{listing.store.logoUrl ? <img src={assetUrl(listing.store.logoUrl) ?? ''} alt="" /> : listing.store.name.slice(0, 2).toUpperCase()}</div>
                <div className="min-w-0 flex-1">
                  <Link to="/boutique/$slug" params={{ slug: listing.store.slug }} className="block truncate text-sm font-extrabold text-black hover:underline">{listing.store.name}</Link>
                  <p className="mt-1 flex items-center gap-1 text-xs text-neutral-500"><MapPin className="h-3.5 w-3.5" />{listing.store.site ? siteLabel(listing.store.site) : listing.store.establishment?.name ?? 'Burkina Faso'}</p>
                </div>
                <Link to="/boutique/$slug" params={{ slug: listing.store.slug }} className="listing-store-link">Voir la boutique</Link>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-neutral-500">La localisation précise est communiquée lors de la commande.</p>
            </section>

            <div className="listing-desktop-action">
              <Button fullWidth size="lg" variant="primary" disabled={!available || adding} loading={adding} onClick={() => activeSpace === 'CLIENT' ? void handleAdd() : switchSpace('CLIENT')} iconLeft={<ShoppingCart className="h-4 w-4" />}>
                {!available ? 'Indisponible' : activeSpace === 'CLIENT' ? 'Ajouter au panier' : 'Passer à l’espace client'}
              </Button>
              <p className="mt-3 text-center text-[11px] leading-relaxed text-neutral-500">La commande et la remise s’organisent directement avec le commerçant. Aucun paiement en ligne.</p>
            </div>
            <div className="listing-report"><ReportListingButton listingId={listing.id} /></div>
          </div>
        </section>
      </div>

      <div className="listing-mobile-buybar">
        <div className="min-w-0"><strong>{formatPrice(totalPrice)}</strong></div>
        <Button variant="primary" size="lg" disabled={!available || adding} loading={adding} onClick={() => activeSpace === 'CLIENT' ? void handleAdd() : switchSpace('CLIENT')} iconLeft={<ShoppingCart className="h-4 w-4" />}>
          {!available ? 'Indisponible' : activeSpace === 'CLIENT' ? 'Commander' : 'Espace client'}
        </Button>
      </div>
    </main>
  )
}
