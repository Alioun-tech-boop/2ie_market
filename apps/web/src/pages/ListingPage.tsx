import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import {
  ArrowLeft, CheckCircle2, Clock3, ImageOff, MapPin, Minus, Package, Plus,
  Share2, ShoppingCart, Store as StoreIcon, ChevronLeft, ChevronRight,
} from 'lucide-react'
import { FavoriteButton } from '../components/market/FavoriteButton'
import { ReportListingButton } from '../components/market/ReportListingButton'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Price } from '../components/ui/Price'
import { Skeleton } from '../components/ui/Skeleton'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import { ApiError, assetUrl } from '../lib/auth'
import { formatPrice, siteLabel } from '../lib/format'
import { availabilityLabels, conditionLabels, durationLabel, typeLabels } from '../lib/listingLabels'
import { marketApi, type Listing } from '../lib/market'

export default function ListingPage() {
  const { id } = useParams({ from: '/annonce/$id' })
  const { status } = useAuth()
  const { addItem } = useCart()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [listing, setListing] = useState<Listing | null>(null)
  const [activePhoto, setActivePhoto] = useState(0)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [adding, setAdding] = useState(false)

  useEffect(() => { setQuantity(1) }, [id])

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
          <div className="listing-gallery-caption">
            <span>{listing.category?.name ?? typeLabels[listing.type]}</span>
            <span>Réf. {listing.reference}</span>
          </div>
        </section>

        <section className="listing-info-panel">
          <div className="listing-info-content">
            <div className="flex flex-wrap items-center gap-2">
              {listing.isFeatured && <Badge tone="accent" dot>À la une</Badge>}
              <Badge tone="brand">{typeLabels[listing.type]}</Badge>
              {listing.category && <Badge tone="neutral">{listing.category.name}</Badge>}
              <Badge tone={available ? 'success' : 'muted'} dot={available}>{availabilityLabels[listing.availability]}</Badge>
            </div>

            <div className="listing-title-price">
              <div className="min-w-0">
                <p className="listing-eyebrow">STUDIFY · ANNONCE</p>
                <h1 className="listing-title">{listing.title}</h1>
                <p className="listing-reference">Référence {listing.reference}</p>
              </div>
              <div className="listing-price-block"><Price cents={listing.priceCents} size="lg" /><span>Prix affiché</span></div>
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

            <section className="listing-seller-card">
              <div className="flex items-center gap-3">
                <div className="listing-seller-avatar">{listing.store.logoUrl ? <img src={assetUrl(listing.store.logoUrl) ?? ''} alt="" /> : listing.store.name.slice(0, 2).toUpperCase()}</div>
                <div className="min-w-0 flex-1">
                  <p className="listing-eyebrow">VENDEUR</p>
                  <Link to="/boutique/$slug" params={{ slug: listing.store.slug }} className="block truncate text-sm font-extrabold text-black hover:underline">{listing.store.name}</Link>
                  <p className="mt-1 flex items-center gap-1 text-xs text-neutral-500"><MapPin className="h-3.5 w-3.5" />{listing.store.site ? siteLabel(listing.store.site) : listing.store.establishment?.name ?? 'Burkina Faso'}</p>
                </div>
                <Link to="/boutique/$slug" params={{ slug: listing.store.slug }} className="listing-store-link">Voir la boutique</Link>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-neutral-500">La localisation précise est communiquée lors de la commande.</p>
            </section>

            {available && <div className="listing-quantity-row">
              <div><span className="block text-sm font-bold text-black">Quantité</span><span className="text-xs text-neutral-500">Maximum : {maxQuantity}</span></div>
              <div className="listing-quantity-control">
                <button type="button" aria-label="Diminuer la quantité" disabled={quantity <= 1 || adding} onClick={() => setQuantity((value) => Math.max(1, value - 1))}><Minus /></button>
                <span>{quantity}</span>
                <button type="button" aria-label="Augmenter la quantité" disabled={quantity >= maxQuantity || adding} onClick={() => setQuantity((value) => Math.min(maxQuantity, value + 1))}><Plus /></button>
              </div>
            </div>}

            <div className="listing-desktop-action">
              <Button fullWidth size="lg" variant="primary" disabled={!available} loading={adding} onClick={() => void handleAdd()} iconLeft={<ShoppingCart className="h-4 w-4" />}>
                {available ? 'Ajouter au panier' : 'Indisponible'}
              </Button>
              <p className="mt-3 text-center text-[11px] leading-relaxed text-neutral-500">La commande et la remise s’organisent directement avec le commerçant. Aucun paiement en ligne.</p>
            </div>
            <div className="listing-report"><ReportListingButton listingId={listing.id} /></div>
          </div>
        </section>
      </div>

      <div className="listing-mobile-buybar">
        <div className="min-w-0"><span>Prix total · {quantity} article(s)</span><strong>{formatPrice(totalPrice)}</strong></div>
        <Button variant="primary" size="lg" disabled={!available} loading={adding} onClick={() => void handleAdd()} iconLeft={<ShoppingCart className="h-4 w-4" />}>
          {available ? 'Commander' : 'Indisponible'}
        </Button>
      </div>
    </main>
  )
}
