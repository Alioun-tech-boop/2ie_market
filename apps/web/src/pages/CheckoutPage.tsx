import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  DoorOpen,
  Handshake,
  MapPin,
  Phone,
  ShoppingBag,
  Store as StoreIcon,
  UserRound,
} from 'lucide-react'
import { generateReference, SITES, TWO_IE_ESTABLISHMENT_ID, type Site } from '@2ie/shared'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Input } from '../components/ui/Input'
import { Price } from '../components/ui/Price'
import { Skeleton } from '../components/ui/Skeleton'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import { ApiError, userErrorMessage } from '../lib/auth'
import { formatPrice, siteLabel } from '../lib/format'
import { shortTypeLabels } from '../lib/listingLabels'
import { defaultSearchState } from '../lib/market'
import { deliveryModeLabels } from '../lib/orderLabels'
import type { DeliveryMode } from '../lib/auth'
import type { MeetingPointDto } from '../lib/orders'
import { ordersApi } from '../lib/orders'

const selectClasses =
  'h-11 w-full appearance-none rounded-xl border border-line bg-white px-4 pr-10 text-sm font-medium text-ink outline-none transition-all duration-200 focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 disabled:opacity-60'

type DeliveryLocationType = 'SCHOOL' | 'ADDRESS'

function readSavedDeliveryLocation(userId?: string): { type: DeliveryLocationType; detail: string; city: string } | null {
  if (!userId || typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem('studify-delivery-location:' + userId)
    if (!raw) return null
    const value = JSON.parse(raw) as { type?: string; detail?: string; city?: string }
    if ((value.type !== 'SCHOOL' && value.type !== 'ADDRESS') || typeof value.detail !== 'string') return null
    return { type: value.type, detail: value.detail, city: typeof value.city === 'string' ? value.city : '' }
  } catch { return null }
}

function floorLabel(floor: number): string {
  if (floor === 0) return 'R0 — Rez-de-chaussée'
  return `R${floor} — ${floor}${floor === 1 ? 'er' : 'e'} étage`
}

export default function CheckoutPage() {
  const { user } = useAuth()
  const { cart, loading, refresh } = useCart()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const isTwoIE = user?.establishment?.id === TWO_IE_ESTABLISHMENT_ID
  const savedDeliveryLocation = readSavedDeliveryLocation(user?.id)

  const [clientName, setClientName] = useState(
    [user?.firstName, user?.lastName].filter(Boolean).join(' '),
  )
  const [clientPhone, setClientPhone] = useState(user?.phone ?? '')
  const [site, setSite] = useState<Site>(user?.location?.site ?? 'OUAGA')
  const [buildingNumber, setBuildingNumber] = useState(user?.location?.buildingNumber ?? '')
  const [roomNumber, setRoomNumber] = useState(user?.location?.roomNumber ?? '')
  const [floor, setFloor] = useState(user?.location?.floor ?? 0)
  const [deliveryLocationType, setDeliveryLocationType] = useState<DeliveryLocationType>(savedDeliveryLocation?.type ?? (isTwoIE ? 'SCHOOL' : 'ADDRESS'))
  const [deliveryLocationDetail, setDeliveryLocationDetail] = useState(savedDeliveryLocation?.detail ?? '')
  const [deliveryCity, setDeliveryCity] = useState(savedDeliveryLocation?.city || user?.establishment?.city || 'Ouagadougou')
  const [rememberDeliveryLocation, setRememberDeliveryLocation] = useState(Boolean(savedDeliveryLocation))
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('HAND_DELIVERY')
  const [meetingPointId, setMeetingPointId] = useState('')
  const [meetingPoints, setMeetingPoints] = useState<MeetingPointDto[]>([])
  const [loadingPoints, setLoadingPoints] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittedRef = useRef(false)
  const [orderConfirmation, setOrderConfirmation] = useState<{ reference: string } | null>(null)

  const externalStoreFlow = cart.groups.some((group) => group.store.isExternal)
  const mixedStoreFlow = externalStoreFlow && cart.groups.some((group) => !group.store.isExternal)
  const externalDeliveryAvailable = cart.groups.filter((group) => group.store.isExternal).every((group) => group.store.deliveryAvailable)
  // Hors 2iE : retrait en boutique systématique, livraison seulement si tous les articles concernés l'autorisent.
  const availableModes: DeliveryMode[] = externalStoreFlow
    ? (externalDeliveryAvailable ? ['HAND_DELIVERY', 'COURIER_DELIVERY'] : ['HAND_DELIVERY'])
    : cart.groups.reduce<DeliveryMode[]>(
        (modes, group) => modes.filter((mode) => mode === 'COURIER_DELIVERY' ? group.store.deliveryModes.includes('HAND_DELIVERY') : group.store.deliveryModes.includes(mode)),
        ['HAND_DELIVERY', 'MEETUP_POINT', 'COURIER_DELIVERY'],
      )
  const selectedMode = availableModes.includes(deliveryMode)
    ? deliveryMode
    : (availableModes[0] ?? deliveryMode)
  const deliveryFeesCents = selectedMode === 'HAND_DELIVERY'
    ? cart.groups.reduce((sum, group) => sum + (group.store.isExternal ? 0 : group.deliveryFeeCents), 0)
    : 0
  const checkoutTotalCents = cart.totalCents + deliveryFeesCents

  useEffect(() => {
    if (selectedMode !== 'MEETUP_POINT' || meetingPoints.length > 0) return
    let active = true
    setLoadingPoints(true)
    ;(async () => {
      try {
        const result = await ordersApi.meetingPoints()
        if (!active) return
        setMeetingPoints(result.meetingPoints)
      } catch {
        if (active) showToast({ tone: 'info', title: 'Points de rendez-vous indisponibles', description: 'Réessayez dans un instant.' })
      } finally {
        if (active) setLoadingPoints(false)
      }
    })()
    return () => {
      active = false
    }
  }, [selectedMode, meetingPoints.length, showToast])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (submitting || submittedRef.current || cart.groups.length === 0) return
    if (mixedStoreFlow) {
      setFormError('Les boutiques 2iE et les boutiques hors 2iE doivent être commandées séparément afin de conserver les bons lieux de remise.')
      return
    }
    setFieldErrors({})
    setFormError(null)
    submittedRef.current = true
    setSubmitting(true)

    try {
      if (((externalStoreFlow && selectedMode === 'COURIER_DELIVERY') || (!externalStoreFlow && !isTwoIE)) && user?.id) {
        try {
          const key = 'studify-delivery-location:' + user.id
          if (rememberDeliveryLocation) window.localStorage.setItem(key, JSON.stringify({ type: deliveryLocationType, detail: deliveryLocationDetail.trim(), city: deliveryCity.trim() }))
          else window.localStorage.removeItem(key)
        } catch {
          // L'enregistrement local est facultatif et ne doit jamais bloquer la commande.
        }
      }
      const result = await ordersApi.checkout({
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        site: isTwoIE ? site : 'OUAGA',
        buildingNumber: isTwoIE ? buildingNumber.trim() : '—',
        roomNumber: isTwoIE ? roomNumber.trim() : '—',
        floor: isTwoIE ? floor : 0,
        deliveryMode: selectedMode,
        meetingPointId: selectedMode === 'MEETUP_POINT' ? meetingPointId : null,
        deliveryLocationType: externalStoreFlow ? selectedMode === 'COURIER_DELIVERY' ? deliveryLocationType : null : isTwoIE ? null : deliveryLocationType,
        deliveryLocationDetail: externalStoreFlow ? selectedMode === 'COURIER_DELIVERY' ? deliveryLocationDetail.trim() : null : isTwoIE ? null : deliveryLocationDetail.trim(),
        deliveryCity: selectedMode === 'COURIER_DELIVERY' ? (externalStoreFlow ? deliveryCity.trim() : isTwoIE ? (site === 'KAMBOINSIN' ? 'Kamboinsin' : 'Ouagadougou') : deliveryCity.trim()) : null,
      })

      if (result.checkoutUrl) {
        // L’URL provient du serveur après validation stricte du domaine SasPay.
        window.location.assign(result.checkoutUrl)
        return
      }

      // Certaines anciennes versions de l'API peuvent répondre avec un DTO incomplet.
      // Ne jamais transmettre une référence undefined au routeur (qui plante sur .replace()).
      let reference =
        typeof result?.group?.reference === 'string' ? result.group.reference.trim() : ''

      if (!reference) {
        // La commande est déjà créée : récupérer la référence depuis l'historique client.
        try {
          const history = await ordersApi.list()
          const latest = [...(history.groups ?? [])]
            .filter((group) => typeof group?.reference === 'string' && group.reference.trim())
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0]
          reference = latest?.reference?.trim() ?? ''
        } catch {
          // Le message de secours ci-dessous évite de prétendre que la commande a échoué.
        }
      }

      if (!reference) {
        showToast({
          tone: 'info',
          title: 'Commande enregistrée',
          description: 'Votre commande a été créée, mais sa référence de suivi est momentanément indisponible. Retrouvez-la dans « Mes commandes ».',
        })
        await refresh().catch(() => undefined)
        await navigate({ to: '/panier' })
        return
      }

      showToast({
        tone: 'success',
        title: 'Commande enregistrée',
        description: `Référence ${reference} — le vendeur reçoit une notification et peut gérer la commande depuis son espace.`,
      })

      // La commande est gérée depuis l'espace vendeur ; aucun message WhatsApp n'est généré ni envoyé.
      setOrderConfirmation({ reference })

      // La mise à jour du panier est secondaire : elle ne doit pas empêcher l'accès au suivi.
      await refresh().catch(() => undefined)
      return
    } catch (cause) {
      submittedRef.current = false
      if (cause instanceof ApiError) {
        setFieldErrors(cause.issues?.fieldErrors ?? {})
        setFormError(userErrorMessage(cause, 'La commande n’a pas pu être enregistrée. Vérifiez les informations de livraison puis réessayez.'))
      } else {
        setFormError('La commande n’a pas pu être enregistrée. Réessayez.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (orderConfirmation) {
    return (
      <main className="min-h-[calc(100vh-4rem)] bg-canvas py-14">
        <div className="container-premium max-w-2xl">
          <Card className="p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
              <div>
                <h1 className="text-2xl font-extrabold text-brand-900">Commande confirmée</h1>
                <p className="mt-1 text-sm text-ink-muted">Référence : {orderConfirmation.reference}</p>
              </div>
            </div>
            <p className="mt-5 text-sm text-ink-muted">
              Votre commande est enregistrée. Le vendeur reçoit une notification et retrouve les détails, votre lieu de réception et votre numéro WhatsApp dans son espace vendeur.
            </p>
            <Link
              to="/commandes"
              className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-line px-4 py-3 text-sm font-bold text-ink hover:bg-canvas"
            >
              Consulter mes commandes
            </Link>
          </Card>
        </div>
      </main>
    )
  }

  if (loading) {
    return (
      <main className="container-premium py-10">
        <Skeleton className="h-10 w-72" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
          <Skeleton className="h-[540px] rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </main>
    )
  }

  if (cart.groups.length === 0) {
    return (
      <main className="min-h-[calc(100vh-4rem)] bg-canvas py-14">
        <div className="container-premium max-w-3xl">
          <EmptyState
            icon={ShoppingBag}
            title="Aucune commande à confirmer"
            description="Votre panier est vide. Ajoutez d'abord des annonces pour préparer votre commande."
            action={
              <Link to="/recherche" search={defaultSearchState} className="inline-flex items-center gap-2 text-sm font-bold text-brand-700 hover:underline">
                <ArrowLeft className="h-4 w-4" /> Explorer les annonces
              </Link>
            }
          />
        </div>
      </main>
    )
  }

  const locationRef = generateReference(buildingNumber, roomNumber, floor)
  const errorFor = (field: string) => fieldErrors[field]?.[0]

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-canvas py-10 lg:py-14">
      <div className="container-premium">
        <Link to="/panier" className="inline-flex items-center gap-2 text-xs font-semibold text-ink-muted hover:text-brand-700">
          <ArrowLeft className="h-3.5 w-3.5" /> Retour au panier
        </Link>

        <div className="mt-5">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-accent-600">Dernière étape</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-brand-900">Confirmer la commande</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">
            Vérifiez vos coordonnées et le détail par boutique. Votre commande est enregistrée automatiquement et transmise dans l’espace vendeur.
          </p>
        </div>

        <form onSubmit={(event) => void submit(event)} className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-5">
            <Card className="p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-brand-600" />
                <h2 className="text-sm font-bold text-ink">Vos coordonnées</h2>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Input
                  id="checkout-name"
                  label="Nom complet"
                  value={clientName}
                  onChange={(event) => setClientName(event.target.value)}
                  error={errorFor('clientName')}
                  icon={UserRound}
                  required
                />
                <Input
                  id="checkout-phone"
                  label="Numéro de téléphone"
                  type="tel"
                  value={clientPhone}
                  onChange={(event) => setClientPhone(event.target.value)}
                  error={errorFor('clientPhone')}
                  icon={Phone}
                  hint="Utilisé par le commerçant pour vous contacter."
                  required
                />
              </div>
            </Card>

            {isTwoIE && !externalStoreFlow ? (
            <Card className="p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-brand-600" />
                <h2 className="text-sm font-bold text-ink">Votre localisation</h2>
              </div>
              <p className="mt-1.5 text-xs text-ink-muted">
                Le site est visible publiquement ; le bâtiment, la chambre et l'étage ne sont communiqués qu'au
                commerçant concerné par la commande.
              </p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="checkout-site" className="mb-2 block text-sm font-semibold text-ink">Site</label>
                  <div className="relative">
                    <select
                      id="checkout-site"
                      value={site}
                      onChange={(event) => setSite(event.target.value as Site)}
                      className={selectClasses}
                      required
                    >
                      {SITES.map((value) => <option key={value} value={value}>{siteLabel(value)}</option>)}
                    </select>
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-ink-soft">▾</span>
                  </div>
                  {errorFor('site') && <p className="mt-1.5 text-xs font-medium text-rose-600">{errorFor('site')}</p>}
                </div>
                <Input
                  id="checkout-building"
                  label="Numéro du bâtiment"
                  value={buildingNumber}
                  onChange={(event) => setBuildingNumber(event.target.value)}
                  error={errorFor('buildingNumber')}
                  icon={Building2}
                  maxLength={10}
                  required
                />
                <Input
                  id="checkout-room"
                  label="Numéro de chambre"
                  value={roomNumber}
                  onChange={(event) => setRoomNumber(event.target.value)}
                  error={errorFor('roomNumber')}
                  icon={DoorOpen}
                  inputMode="numeric"
                  maxLength={10}
                  required
                />
                <div>
                  <label htmlFor="checkout-floor" className="mb-2 block text-sm font-semibold text-ink">Étage</label>
                  <div className="relative">
                    <select
                      id="checkout-floor"
                      value={floor}
                      onChange={(event) => setFloor(Number(event.target.value))}
                      className={selectClasses}
                      required
                    >
                      {Array.from({ length: 21 }, (_, value) => (
                        <option key={value} value={value}>{floorLabel(value)}</option>
                      ))}
                    </select>
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-ink-soft">▾</span>
                  </div>
                  {errorFor('floor') && <p className="mt-1.5 text-xs font-medium text-rose-600">{errorFor('floor')}</p>}
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3">
                <p className="text-xs text-brand-800">Référence de localisation calculée automatiquement</p>
                <span className="rounded-lg bg-white px-3 py-1.5 font-mono text-base font-bold text-brand-800 shadow-soft">
                  {locationRef || 'B… · R…'}
                </span>
              </div>
            </Card>
            ) : (!externalStoreFlow || selectedMode === 'COURIER_DELIVERY') ? (
              <Card className="p-5 sm:p-6">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-brand-600" />
                  <h2 className="text-sm font-bold text-ink">Lieu de réception</h2>
                </div>
                <p className="mt-1.5 text-xs text-ink-muted">Indiquez où le vendeur doit vous remettre votre commande.</p>
                <fieldset className="mt-5 grid gap-3 sm:grid-cols-2">
                  <legend className="sr-only">Choisissez le lieu de réception</legend>
                  <label className={deliveryLocationType === "SCHOOL" ? "flex cursor-pointer items-start gap-3 rounded-xl border border-brand-400 bg-brand-50 px-4 py-3.5" : "flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white px-4 py-3.5"}>
                    <input type="radio" name="deliveryLocationType" value="SCHOOL" checked={deliveryLocationType === "SCHOOL"} onChange={() => setDeliveryLocationType("SCHOOL")} className="mt-1 h-4 w-4 accent-[#163274]" />
                    <span><span className="block text-sm font-bold text-ink">À l’école</span><span className="mt-0.5 block text-xs text-ink-muted">Je récupère ma commande dans mon établissement.</span></span>
                  </label>
                  <label className={deliveryLocationType === "ADDRESS" ? "flex cursor-pointer items-start gap-3 rounded-xl border border-brand-400 bg-brand-50 px-4 py-3.5" : "flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white px-4 py-3.5"}>
                    <input type="radio" name="deliveryLocationType" value="ADDRESS" checked={deliveryLocationType === "ADDRESS"} onChange={() => setDeliveryLocationType("ADDRESS")} className="mt-1 h-4 w-4 accent-[#163274]" />
                    <span><span className="block text-sm font-bold text-ink">À une adresse</span><span className="mt-0.5 block text-xs text-ink-muted">Je souhaite recevoir ma commande à une adresse précise.</span></span>
                  </label>
                </fieldset>
                <label htmlFor="checkout-delivery-location" className="mb-2 mt-5 block text-sm font-semibold text-ink">
                  {deliveryLocationType === "SCHOOL" ? (user?.establishment?.name ? "Lieu exact dans l’école — " + user.establishment.name : "Nom de l’école et lieu exact") : "Adresse complète de réception"}
                </label>
                <textarea id="checkout-delivery-location" value={deliveryLocationDetail} onChange={(event) => setDeliveryLocationDetail(event.target.value)} placeholder={deliveryLocationType === "SCHOOL" ? (user?.establishment?.name ? "Ex. : Bâtiment A, salle 204, bibliothèque, entrée principale…" : "Ex. : Université X, bâtiment A, salle 204, bibliothèque…") : "Ex. : quartier, rue, repère, porte ou indication pour trouver votre domicile…"} maxLength={500} rows={3} required className="w-full resize-y rounded-xl border border-line bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10" />
                {errorFor("deliveryLocationDetail") && <p className="mt-1.5 text-xs font-medium text-rose-600">{errorFor("deliveryLocationDetail")}</p>}
                {selectedMode === 'COURIER_DELIVERY' && <>
                  <label htmlFor="checkout-delivery-city" className="mb-2 mt-4 block text-sm font-semibold text-ink">Ville de livraison</label>
                  <input id="checkout-delivery-city" value={deliveryCity} onChange={(event) => setDeliveryCity(event.target.value)} placeholder="Ex. : Ouagadougou, Bobo-Dioulasso…" maxLength={100} required className="h-11 w-full rounded-xl border border-line bg-white px-4 text-sm text-ink outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10" />
                  {errorFor("deliveryCity") && <p className="mt-1.5 text-xs font-medium text-rose-600">{errorFor("deliveryCity")}</p>}
                </>}
                {selectedMode === 'COURIER_DELIVERY' && <p className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-xs leading-relaxed text-brand-900">Le tarif de livraison sera convenu directement entre le vendeur et le livreur sur WhatsApp. Il n’est pas inclus dans le paiement de la commande sur Studify. Votre nom, téléphone et lieu de réception seront transmis au livreur choisi pour assurer la livraison.</p>}
                <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-ink-muted">
                  <input type="checkbox" checked={rememberDeliveryLocation} onChange={(event) => setRememberDeliveryLocation(event.target.checked)} className="h-4 w-4 rounded accent-[#163274]" />
                  Enregistrer ce lieu pour mes prochaines commandes sur cet appareil
                </label>
              </Card>
            ) : null}

            <Card className="p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <Handshake className="h-4 w-4 text-brand-600" />
                <h2 className="text-sm font-bold text-ink">Mode de remise</h2>
              </div>
              <fieldset className="mt-5 space-y-3">
                <legend className="sr-only">Choisissez le mode de remise</legend>
                {([
                  { value: 'HAND_DELIVERY' as const, description: externalStoreFlow ? 'Vous récupérez votre commande directement à la boutique.' : 'Le commerçant vous remet la commande en main propre.' },
                  ...(!externalStoreFlow ? [{ value: 'MEETUP_POINT' as const, description: 'Vous convenez d’un point de rendez-vous avec le commerçant.' }] : []),
                  { value: 'COURIER_DELIVERY' as const, description: 'Un livreur indépendant vous apporte la commande. Son tarif sera convenu directement sur WhatsApp.' },
                ].filter((option) => availableModes.includes(option.value))).map((option) => (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-all ${
                      selectedMode === option.value ? 'border-brand-400 bg-brand-50' : 'border-line bg-white hover:border-brand-200'
                    }`}
                  >
                    <input
                      type="radio"
                      name="deliveryMode"
                      value={option.value}
                      checked={selectedMode === option.value}
                      onChange={() => {
                        setDeliveryMode(option.value)
                        if (option.value !== 'MEETUP_POINT') setMeetingPointId('')
                      }}
                      className="mt-1 h-4 w-4 accent-[#163274]"
                    />
                    <span>
                      <span className="block text-sm font-bold text-ink">{externalStoreFlow ? (option.value === 'HAND_DELIVERY' ? 'Se rendre à la boutique' : 'Se faire livrer') : deliveryModeLabels[option.value]}</span>
                      <span className="mt-0.5 block text-xs text-ink-muted">{option.description}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              {selectedMode === 'MEETUP_POINT' && (
                <div className="mt-4">
                  <label htmlFor="checkout-meeting-point" className="mb-2 block text-sm font-semibold text-ink">
                    Point de rendez-vous
                  </label>
                  <div className="relative">
                    <select
                      id="checkout-meeting-point"
                      value={meetingPointId}
                      onChange={(event) => setMeetingPointId(event.target.value)}
                      className={selectClasses}
                      disabled={loadingPoints}
                      required
                    >
                      <option value="">{loadingPoints ? 'Chargement…' : 'Choisissez un point de rendez-vous'}</option>
                      {meetingPoints.map((point) => (
                        <option key={point.id} value={point.id}>
                          {point.label} — {siteLabel(point.site)}
                        </option>
                      ))}
                    </select>
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-ink-soft">▾</span>
                  </div>
                  {errorFor('meetingPointId') && (
                    <p className="mt-1.5 text-xs font-medium text-rose-600">{errorFor('meetingPointId')}</p>
                  )}
                  {!loadingPoints && meetingPoints.length === 0 && (
                    <p className="mt-1.5 text-xs text-ink-muted">Aucun point de rendez-vous n'est disponible pour le moment.</p>
                  )}
                </div>
              )}
            </Card>

            {formError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{formError}</span>
              </div>
            )}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <Card className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-ink">Récapitulatif</h2>
                <Badge tone="neutral">{cart.groups.length} boutique{cart.groups.length > 1 ? 's' : ''}</Badge>
              </div>

              <div className="mt-4 space-y-4">
                {cart.groups.map((group) => (
                  <div key={group.store.id} className="rounded-xl border border-line bg-canvas p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                      <StoreIcon className="h-3.5 w-3.5 text-brand-600" /> {group.store.name}
                    </p>
                    <ul className="mt-3 space-y-2">
                      {group.items.map((item) => (
                        <li key={item.id} className="flex items-start justify-between gap-3 text-xs">
                          <span className="min-w-0 text-ink-muted">
                            <span className="font-semibold text-ink">{item.quantity} ×</span> {item.title}
                            <span className="block text-[11px]">
                              {shortTypeLabels[item.type]} · {formatPrice(item.unitPriceCents)} / unité
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold text-ink">{formatPrice(item.lineTotalCents)}</span>
                        </li>
                      ))}
                    </ul>
                    {group.note && (
                      <p className="mt-3 rounded-lg bg-white px-3 py-2 text-[11px] text-ink-muted">
                        <span className="font-bold text-ink">Note :</span> {group.note}
                      </p>
                    )}
                    <a href={`https://wa.me/${group.store.whatsappPhone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 text-xs font-bold text-emerald-700 hover:underline"><Phone className="h-3.5 w-3.5" /> Contacter le vendeur sur WhatsApp</a>
                    <div className="mt-3 flex justify-between border-t border-line pt-2 text-xs font-bold text-brand-900">
                      <span>Sous-total</span><span>{formatPrice(group.subtotalCents)}</span>
                    </div>
                    {selectedMode === 'HAND_DELIVERY' && (!externalStoreFlow || !group.store.isExternal) && group.deliveryFeeCents > 0 && <div className="mt-1 flex justify-between text-xs text-ink-muted">
                      <span>Livraison (une fois)</span><span>{formatPrice(group.deliveryFeeCents)}</span>
                    </div>}
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-2 border-t border-line pt-4 text-xs text-ink-muted">
                <p className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" /> Mode : {externalStoreFlow ? (selectedMode === 'COURIER_DELIVERY' ? 'Se faire livrer' : 'Se rendre à la boutique') : deliveryModeLabels[selectedMode]}</p>
                {isTwoIE && !externalStoreFlow ? <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" /> Site : {siteLabel(site)} · Réf. {locationRef || '—'}</p> : externalStoreFlow && selectedMode === 'COURIER_DELIVERY' ? <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" /> Livraison : {deliveryCity.trim()} · {deliveryLocationDetail.trim() || 'Lieu à préciser'}</p> : externalStoreFlow ? <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" /> Retrait directement à la boutique</p> : <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" /> Réception : {deliveryLocationType === 'SCHOOL' ? (user?.establishment?.name ?? 'À l’école') : 'À une adresse'} · {deliveryLocationDetail.trim() || 'À préciser'}</p>}
                {selectedMode === 'MEETUP_POINT' && meetingPointId && (
                  <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" /> RDV : {meetingPoints.find((point) => point.id === meetingPointId)?.label ?? 'Point choisi'}</p>
                )}
              </div>

              <div className="mt-4 flex items-end justify-between border-t border-line pt-4">
                <span className="text-sm font-bold text-ink">Total</span>
                <Price cents={checkoutTotalCents} size="lg" />
              </div>

              <Button type="submit" fullWidth size="lg" className="mt-5" loading={submitting} iconLeft={<CheckCircle2 className="h-4 w-4" />}>
                Confirmer la commande
              </Button>
              <p className="mt-3 text-center text-[11px] leading-relaxed text-ink-muted">
                Après confirmation, le vendeur sera notifié dans son espace Studify. Vous pourrez retrouver votre commande dans « Mes commandes ».
              </p>
            </Card>
          </aside>
        </form>
      </div>
    </main>
  )
}
