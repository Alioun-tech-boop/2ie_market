import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import {
  BarChart3,
  Bell,
  Boxes,
  CheckCircle2,
  Clock3,
  Copy,
  Facebook,
  Send,
  Share2,
  Eye,
  FileEdit,
  MapPin,
  MessageCircle,
  Truck,
  Package,
  PauseCircle,
  PlayCircle,
  Plus,
  Settings,
  ShoppingBag,
  Sparkles,
  Store as StoreIcon,
  Trash2,
  UserRound,
  Wrench,
} from 'lucide-react'
import { BarChart } from '../components/dashboard/BarChart'
import { DashboardSection } from '../components/dashboard/DashboardSection'
import { DashboardShell, type DashboardNavItem } from '../components/dashboard/DashboardShell'
import { ProfileSummaryPanel, SettingsPanel } from '../components/dashboard/AccountPanels'
import { StatCard } from '../components/dashboard/StatCard'
import { StoreLocationEditor } from '../components/dashboard/StoreLocationEditor'
import { NotificationsPanel } from '../components/notifications/NotificationsPanel'
import { Badge } from '../components/ui/Badge'
import { Button, buttonStyles } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Price } from '../components/ui/Price'
import { Skeleton } from '../components/ui/Skeleton'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationsContext'
import { assetUrl, userErrorMessage } from '../lib/auth'
import { cn } from '../lib/cn'
import { formatPrice, siteLabel } from '../lib/format'
import { availabilityLabels, shortTypeLabels, statusLabels } from '../lib/listingLabels'
import {
  marketApi,
  type ListingStatus,
  type MerchantDashboard,
  type MerchantListing,
  type MerchantOrder,
} from '../lib/market'
import {
  nextStatuses,
  ORDER_STATUSES,
  orderStatusLabels,
  orderStatusTones,
  type OrderStatus,
} from '../lib/orderLabels'
import { ordersApi } from '../lib/orders'

const DASHBOARD_SECTIONS = ['overview', 'listings', 'catalogue', 'add', 'orders', 'notifications', 'store', 'profile', 'settings'] as const

function isDashboardSection(value: string): value is (typeof DASHBOARD_SECTIONS)[number] {
  return (DASHBOARD_SECTIONS as readonly string[]).includes(value)
}

const ORDER_ACTION_LABELS: Partial<Record<OrderStatus, string>> = {
  CONFIRMED: 'Accepter',
  REJECTED: 'Refuser',
  PREPARING: 'Préparer',
  READY: 'Marquer prêt',
  COMPLETED: 'Terminer',
  CANCELLED: 'Annuler',
}

const STATUS_BAR_CLASSES: Record<OrderStatus, string> = {
  PENDING: 'bg-accent-500',
  CONFIRMED: 'bg-brand-600',
  REJECTED: 'bg-slate-400',
  PREPARING: 'bg-violet-500',
  READY: 'bg-brand-500',
  COMPLETED: 'bg-emerald-500',
  CANCELLED: 'bg-slate-300',
}

export default function DashboardPage() {
  const { user } = useAuth()
  const locationSearch = useLocation({ select: (location) => location.search })
  const { showToast } = useToast()
  const { notifications, unreadCount } = useNotifications()
  const [data, setData] = useState<MerchantDashboard | null>(null)
  const [analyticsOrders, setAnalyticsOrders] = useState<MerchantOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const requestedOrderId = new URLSearchParams(window.location.search).get('orderId')
  const [highlightedOrderId] = useState<string | null>(requestedOrderId)
  const [activeSection, setActiveSection] = useState<(typeof DASHBOARD_SECTIONS)[number]>(() => {
    const requested = new URLSearchParams(window.location.search).get('section')
    return requested && isDashboardSection(requested) ? requested : 'listings'
  })

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('section')
    if (requested && isDashboardSection(requested)) setActiveSection(requested)
  }, [locationSearch])
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('')
  const [listingFilter, setListingFilter] = useState<ListingStatus | 'ALL'>('ALL')
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({})
  const [couriersByOrder, setCouriersByOrder] = useState<Record<string, Awaited<ReturnType<typeof ordersApi.availableCouriers>>>>({})
  const [selectedCourierByOrder, setSelectedCourierByOrder] = useState<Record<string, string>>({})
  const [courierBusyId, setCourierBusyId] = useState<string | null>(null)
  const [courierWhatsappLinks, setCourierWhatsappLinks] = useState<Record<string, string>>({})
  const lastSeenNotification = useRef<string | null>(null)

  const [shareCopied, setShareCopied] = useState(false)

  const load = useCallback(async () => {
    try {
      const dashboard = await marketApi.dashboard()
      setData(dashboard)
      setAnalyticsOrders(dashboard.orders)
    } catch {
      showToast({ tone: 'info', title: 'Chargement impossible', description: 'Réessayez dans un instant.' })
    } finally {
      setLoading(false)
    }
  }, [showToast, statusFilter])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (loading || !requestedOrderId || !analyticsOrders.some((order) => order.id === requestedOrderId)) return
    const target = document.getElementById(`merchant-order-${requestedOrderId}`)
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [loading, data, analyticsOrders, requestedOrderId])

  // Une nouvelle commande reçue en SSE rafraîchit immédiatement les commandes
  // et le compteur « en attente » du tableau de bord.
  useEffect(() => {
    const latest = notifications[0]
    if (!latest || latest.id === lastSeenNotification.current) return
    lastSeenNotification.current = latest.id
    if (latest.type === 'NEW_ORDER') void load()
  }, [notifications, load])

  async function updateStock(listing: MerchantListing) {
    const raw = stockDrafts[listing.id] ?? String(listing.quantity ?? 0)
    const quantity = Number(raw)
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 9999) {
      showToast({ tone: 'info', title: 'Stock invalide', description: 'Saisissez un nombre entier entre 0 et 9 999.' })
      return
    }
    setBusyId(listing.id)
    try {
      await marketApi.updateListing(listing.id, { quantity })
      showToast({ tone: 'success', title: 'Stock actualisé', description: `${listing.title} : ${quantity} unité(s)` })
      await load()
    } catch {
      showToast({ tone: 'info', title: 'Mise à jour impossible', description: 'Réessayez.' })
    } finally {
      setBusyId(null)
    }
  }

  async function toggleStatus(listing: MerchantListing) {
    setBusyId(listing.id)
    try {
      const next = listing.status === 'PAUSED' ? 'PUBLISHED' : 'PAUSED'
      await marketApi.updateListing(listing.id, { status: next })
      showToast({ tone: 'success', title: next === 'PAUSED' ? 'Annonce désactivée' : 'Annonce réactivée', description: listing.title })
      await load()
    } catch {
      showToast({ tone: 'info', title: 'Action impossible', description: 'Réessayez.' })
    } finally {
      setBusyId(null)
    }
  }

  async function showCouriers(order: MerchantOrder) {
    setCourierBusyId(order.id)
    try {
      const result = await ordersApi.availableCouriers(order.id)
      setCouriersByOrder((current) => ({ ...current, [order.id]: result }))
      const preferred = result.assignedCourier?.id ?? result.couriers.find((courier) => courier.availableNow)?.id ?? result.couriers[0]?.id
      if (preferred) setSelectedCourierByOrder((current) => ({ ...current, [order.id]: preferred }))
    } catch (error) {
      showToast({ tone: 'accent', title: 'Livreurs indisponibles', description: userErrorMessage(error, 'La liste des livreurs n’a pas pu être chargée. Vérifiez votre connexion puis réessayez.') })
    } finally { setCourierBusyId(null) }
  }

  async function contactCourier(order: MerchantOrder) {
    const courierId = selectedCourierByOrder[order.id]
    if (!courierId) return
    setCourierBusyId(order.id)
    try {
      const result = await ordersApi.assignCourier(order.id, courierId)
      setCourierWhatsappLinks((current) => ({ ...current, [order.id]: result.whatsappUrl }))
      showToast({ tone: 'success', title: 'Livreur sélectionné', description: 'La conversation WhatsApp est prête.' })
    } catch (error) {
      showToast({ tone: 'accent', title: 'Affectation impossible', description: userErrorMessage(error, 'La commande n’a pas pu être affectée à ce livreur. Vérifiez sa disponibilité puis réessayez.') })
    } finally { setCourierBusyId(null) }
  }

  async function changeOrderStatus(order: MerchantOrder, next: OrderStatus) {
    setBusyId(order.id)
    try {
      await ordersApi.updateStatus(order.id, next)
      showToast({
        tone: 'success',
        title: 'Statut mis à jour',
        description: next === 'CONFIRMED' ? `${order.orderNumber} : acceptée et marquée comme terminée.` : `${order.orderNumber} : ${orderStatusLabels[next]}`,
      })
      await load()
      if (next === 'CONFIRMED' && order.deliveryMode === 'COURIER_DELIVERY') await showCouriers(order)
    } catch {
      showToast({ tone: 'info', title: 'Action impossible', description: 'Réessayez.' })
    } finally {
      setBusyId(null)
    }
  }

  async function remove(listing: MerchantListing) {
    if (!window.confirm(`Supprimer définitivement « ${listing.title} » de vos annonces actives ?`)) return
    setBusyId(listing.id)
    try {
      await marketApi.archiveListing(listing.id)
      showToast({ tone: 'success', title: 'Annonce supprimée', description: 'Elle n’est plus visible par les clients.' })
      await load()
    } catch {
      showToast({ tone: 'info', title: 'Action impossible', description: 'Réessayez.' })
    } finally {
      setBusyId(null)
    }
  }

  function selectDashboardSection(value: string) {
    if (!isDashboardSection(value)) return
    setActiveSection(value)
    window.history.replaceState(null, '', `/tableau-de-bord?section=${encodeURIComponent(value)}`)
  }

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Vue d’ensemble', icon: BarChart3 },
    { id: 'listings', label: 'Suivi graphique', icon: BarChart3 },
    { id: 'catalogue', label: 'Mes annonces', icon: Boxes, badge: data?.stats.listings },
    { id: 'add', label: 'Ajouter une annonce', icon: Plus },
    { id: 'orders', label: 'Mes commandes', icon: ShoppingBag, badge: data?.stats.pendingOrders },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'store', label: 'Ma boutique', icon: StoreIcon },
    { id: 'profile', label: 'Mes informations', icon: UserRound },
    { id: 'settings', label: 'Paramètres', icon: Settings },
  ]

  const shellProps = {
    eyebrow: 'Espace marchand',
    title: 'Tableau de bord',
    description: 'Pilotez votre boutique, vos annonces et vos commandes à partir de données enregistrées.',
    items: navItems,
    active: activeSection,
    onSelect: selectDashboardSection,
    action: (
      <Link to="/publier" search={{ kind: 'product' }} className={buttonStyles({ variant: 'primary' })}>
        <Plus className="h-4 w-4" /> Nouvelle annonce
      </Link>
    ),
  }

  if (loading) {
    return (
      <DashboardShell {...shellProps}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-2xl" />
      </DashboardShell>
    )
  }

  const store = data?.store
  const publicStoreUrl = store && typeof window !== 'undefined'
    ? `${window.location.origin}/boutique/${encodeURIComponent(store.slug)}`
    : ''
  const shareText = store ? `Découvrez la boutique ${store.name} sur Studify` : ''
  const encodedStoreUrl = encodeURIComponent(publicStoreUrl)
  const encodedShareText = encodeURIComponent(shareText)

  async function copyStoreLink() {
    if (!publicStoreUrl) return
    try {
      await navigator.clipboard.writeText(publicStoreUrl)
      setShareCopied(true)
      showToast({ tone: 'success', title: 'Lien copié', description: 'Vous pouvez maintenant le partager à vos clients.' })
      window.setTimeout(() => setShareCopied(false), 2500)
    } catch {
      window.prompt('Copiez le lien de votre boutique :', publicStoreUrl)
    }
  }

  if (!data || !store) {
    return (
      <main className="container-premium py-16">
        <EmptyState
          icon={StoreIcon}
          title="Boutique indisponible"
          description="Votre compte marchand n'est associé à aucune boutique active."
        />
      </main>
    )
  }

  const stats = [
    { label: 'Produits publiés', value: data.stats.products, icon: Package, tone: 'bg-brand-50 text-brand-700' },
    { label: 'Services proposés', value: data.stats.services, icon: Wrench, tone: 'bg-violet-50 text-violet-700' },
    { label: 'Commandes reçues', value: data.stats.orders, icon: ShoppingBag, tone: 'bg-brand-50 text-brand-700' },
    { label: 'Commandes en attente', value: data.stats.pendingOrders, icon: Clock3, tone: 'bg-accent-50 text-accent-700' },
    { label: 'Commandes terminées', value: data.stats.completedOrders, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Vues des annonces', value: data.stats.views, icon: Eye, tone: 'bg-slate-100 text-slate-700' },
  ]

  const visibleListings = data.listings.filter(
    (listing) => listingFilter === 'ALL' || listing.status === listingFilter,
  )
  const topViews = [...data.listings]
    .sort((a, b) => b.viewsCount - a.viewsCount)
    .slice(0, 5)
    .map((listing) => ({ label: listing.title, value: listing.viewsCount }))
  const today = new Date()
  const recentDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() - (6 - index))
    return date
  })
  const dailyOrders = analyticsOrders.length === 0 ? [] : recentDays.map((date) => {
    const key = date.toLocaleDateString('fr-CA')
    return { label: date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }), value: analyticsOrders.filter((order) => new Date(order.createdAt).toLocaleDateString('fr-CA') === key).length }
  })
  const visibleOrders = statusFilter ? (data?.orders ?? []).filter((order) => order.status === statusFilter) : (data?.orders ?? [])
  const dailyOrderValues = analyticsOrders.length === 0 ? [] : recentDays.map((date) => {
    const key = date.toLocaleDateString('fr-CA')
    const total = analyticsOrders.filter((order) => new Date(order.createdAt).toLocaleDateString('fr-CA') === key).reduce((sum, order) => sum + order.totalCents, 0)
    return { label: date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }), value: Math.round(total / 100) }
  })
  const topOrderedItems = Object.entries(analyticsOrders.flatMap((order) => order.items).reduce<Record<string, number>>((acc, item) => {
    acc[item.title] = (acc[item.title] ?? 0) + item.quantity
    return acc
  }, {})).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 5)
  const statusBars = data.stats.byStatus.map((item) => ({
    label: orderStatusLabels[item.status],
    value: item.count,
    barClass: STATUS_BAR_CLASSES[item.status],
  }))

  return (
    <DashboardShell {...shellProps}>
      {activeSection === 'overview' && (
        <>
          <DashboardSection title="Indicateurs de la boutique" description="Calculés sur l’ensemble de vos données enregistrées.">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {stats.map((stat) => (
                <StatCard key={stat.label} {...stat} />
              ))}
            </div>
          </DashboardSection>

          <div className="grid gap-4 lg:grid-cols-2">
            <BarChart
              title="Commandes par statut"
              description="Répartition réelle de toutes les commandes reçues."
              rows={statusBars}
              emptyLabel="Aucune commande enregistrée."
            />
            <BarChart
              title="Annonces les plus vues"
              description="Vues cumulées enregistrées sur vos annonces actives."
              rows={topViews}
              emptyLabel="Aucune annonce active pour le moment."
            />
          </div>

          <DashboardSection
            title="Dernières commandes"
            action={
              <button type="button" onClick={() => selectDashboardSection('orders')} className="text-xs font-bold text-brand-700 hover:text-brand-900">
                Voir toutes les commandes →
              </button>
            }
          >
            {analyticsOrders.length === 0 ? (
              <EmptyState icon={ShoppingBag} title="Aucune commande" description="Les commandes clients apparaîtront ici." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {analyticsOrders.slice(0, 4).map((order) => (
                  <Card key={order.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink">{order.orderNumber}</p>
                      <p className="mt-0.5 truncate text-[11px] text-ink-muted">{order.client.name}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <Badge tone={orderStatusTones[order.status]}>{orderStatusLabels[order.status]}</Badge>
                      <span className="text-xs font-bold text-brand-900">{formatPrice(order.totalCents)}</span>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </DashboardSection>
        </>
      )}

      {activeSection === 'listings' && (
        <>
          <DashboardSection
            title="Suivi de performance"
            description="Une lecture visuelle de l’activité de votre boutique à partir des commandes et annonces enregistrées."
            action={
              <button type="button" onClick={() => selectDashboardSection('catalogue')} className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:text-brand-900">
                <Boxes className="h-4 w-4" /> Gérer mes annonces
              </button>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {stats.map((stat) => <StatCard key={stat.label} {...stat} />)}
            </div>
          </DashboardSection>

          <div className="grid gap-4 xl:grid-cols-2">
            <BarChart
              title="Commandes reçues · 7 derniers jours"
              description="Nombre de commandes enregistrées chaque jour, sur les 50 plus récentes récupérées."
              rows={dailyOrders}
              emptyLabel="Aucune commande sur cette période."
            />
            <BarChart
              title="Valeur des commandes · 7 derniers jours"
              description="Montant total des commandes reçues par jour, en FCFA."
              rows={dailyOrderValues}
              emptyLabel="Aucun montant à afficher sur cette période."
            />
            <BarChart
              title="Répartition des commandes"
              description="Toutes les commandes de la boutique, regroupées par statut."
              rows={statusBars}
              emptyLabel="Aucune commande enregistrée."
            />
            <BarChart
              title="Annonces les plus consultées"
              description="Classement par nombre de vues enregistré sur les annonces récentes."
              rows={topViews}
              emptyLabel="Aucune annonce active pour le moment."
            />
          </div>

          <DashboardSection title="Articles les plus commandés" description="Quantités figurant dans les commandes récentes disponibles.">
            {topOrderedItems.length === 0 ? (
              <EmptyState icon={Package} title="Aucune commande enregistrée" description="Les articles commandés apparaîtront ici dès la première commande." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {topOrderedItems.map((item, index) => (
                  <Card key={item.label} className="flex items-center gap-3 p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-sm font-black text-brand-800">{index + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">{item.label}</span>
                    <Badge tone="brand">{item.value} commandé(s)</Badge>
                  </Card>
                ))}
              </div>
            )}
          </DashboardSection>
        </>
      )}

      {activeSection === 'catalogue' && (
        <DashboardSection
          title="Mes annonces"
          description={`${data.listings.length} annonce(s) active(s), ${data.stats.published} publiée(s).`}
          action={
            <Link to="/publier" search={{ kind: 'product' }} className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:text-brand-900">
              <Plus className="h-4 w-4" /> Nouvelle annonce
            </Link>
          }
        >
          <div className="mb-4 flex flex-wrap gap-2">
            {(['ALL', 'PUBLISHED', 'PAUSED', 'DRAFT'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setListingFilter(value)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors',
                  listingFilter === value
                    ? 'bg-brand-800 text-white'
                    : 'border border-line bg-white text-ink-muted hover:border-brand-300 hover:text-brand-800',
                )}
              >
                {value === 'ALL' ? 'Toutes' : statusLabels[value]}
              </button>
            ))}
          </div>

          {visibleListings.length === 0 ? (
            <EmptyState
              icon={Package}
              title="Aucune annonce dans ce filtre"
              description="Publiez une annonce ou choisissez un autre statut."
              action={
                <Link to="/publier" search={{ kind: 'product' }} className={buttonStyles({ variant: 'primary' })}>
                  Publier une annonce
                </Link>
              }
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-soft">
              <div className="hidden grid-cols-[2fr_1fr_0.8fr_0.7fr_1.3fr] gap-4 border-b border-line bg-brand-50/60 px-5 py-3 text-[10px] font-bold uppercase tracking-wide text-ink-muted md:grid">
                <span>Annonce</span><span>Type / État</span><span>Prix</span><span>Vues</span><span className="text-right">Actions</span>
              </div>
              <div className="divide-y divide-line">
                {visibleListings.map((listing) => {
                  const photo = assetUrl(listing.photos[0]?.thumbUrl ?? listing.photos[0]?.url)
                  const busy = busyId === listing.id
                  return (
                    <div key={listing.id} className="grid gap-4 px-5 py-4 md:grid-cols-[2fr_1fr_0.8fr_0.7fr_1.3fr] md:items-center">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-brand-50">
                          {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-brand-300"><Package className="h-5 w-5" /></div>}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-ink">{listing.title}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <Badge tone={listing.status === 'PUBLISHED' ? 'success' : 'muted'}>{statusLabels[listing.status]}</Badge>
                            <span className="text-[11px] text-ink-muted">{availabilityLabels[listing.availability]}</span>
                          </div>
                        </div>
                      </div>
                      <div className="text-xs text-ink-muted">
                        <p className="font-semibold text-ink">{shortTypeLabels[listing.type]}</p>
                        {listing.condition && (
                          <>
                            <p className="mt-0.5">{listing.quantity ?? 0} en stock</p>
                            <div className="mt-2 flex items-center gap-1.5">
                              <input
                                aria-label={`Nouveau stock pour ${listing.title}`}
                                type="number"
                                min="0"
                                max="9999"
                                value={stockDrafts[listing.id] ?? String(listing.quantity ?? 0)}
                                onChange={(event) => setStockDrafts((current) => ({ ...current, [listing.id]: event.target.value }))}
                                className="h-8 w-20 rounded-lg border border-line px-2 text-xs"
                              />
                              <button type="button" disabled={busy} onClick={() => void updateStock(listing)} className="h-8 rounded-lg bg-brand-800 px-2.5 text-[10px] font-bold text-white disabled:opacity-50">Actualiser</button>
                            </div>
                          </>
                        )}
                      </div>
                      <div><Price cents={listing.priceCents} size="sm" /></div>
                      <div className="flex items-center gap-1 text-sm font-semibold text-ink"><Eye className="h-3.5 w-3.5 text-ink-soft" /> {listing.viewsCount}</div>
                      <div className="flex flex-wrap items-center justify-start gap-1.5 md:justify-end">
                        <Link to="/annonce/$id" params={{ id: listing.id }} className="flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-semibold text-ink-muted hover:border-brand-300 hover:text-brand-800"><Eye className="h-3.5 w-3.5" /> Voir</Link>
                        <Link to="/annonces/$id/modifier" params={{ id: listing.id }} className="flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-semibold text-ink-muted hover:border-brand-300 hover:text-brand-800"><FileEdit className="h-3.5 w-3.5" /> Modifier</Link>
                        <button type="button" disabled={busy} onClick={() => void toggleStatus(listing)} className="flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-semibold text-ink-muted hover:border-brand-300 hover:text-brand-800 disabled:opacity-50">
                          {listing.status === 'PAUSED' ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                          {listing.status === 'PAUSED' ? 'Activer' : 'Désactiver'}
                        </button>
                        <button type="button" disabled={busy} onClick={() => void remove(listing)} aria-label={`Supprimer ${listing.title}`} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line text-ink-soft hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </DashboardSection>
      )}

      {activeSection === 'add' && (
        <DashboardSection title="Ajouter un produit ou un service" description="Choisissez le type d’annonce à publier dans votre boutique.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Link to="/publier" search={{ kind: 'product' }} className="group rounded-2xl border border-line bg-white p-6 shadow-card transition-all duration-300 ease-premium hover:-translate-y-1 hover:border-brand-300 hover:shadow-lift">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><Package className="h-6 w-6" /></span>
              <h3 className="mt-4 text-base font-bold text-ink">Ajouter un produit</h3>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">Objet neuf ou occasion, avec prix, quantité, photos et disponibilité.</p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-brand-700">Créer le produit <Plus className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" /></span>
            </Link>
            <Link to="/publier" search={{ kind: 'service' }} className="group rounded-2xl border border-line bg-white p-6 shadow-card transition-all duration-300 ease-premium hover:-translate-y-1 hover:border-accent-200 hover:shadow-lift">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-50 text-accent-700"><Wrench className="h-6 w-6" /></span>
              <h3 className="mt-4 text-base font-bold text-ink">Ajouter un service</h3>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">Prestation avec durée, prérequis, tarif et options éventuelles.</p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-accent-700">Créer le service <Plus className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" /></span>
            </Link>
          </div>
        </DashboardSection>
      )}

      {activeSection === 'orders' && (
        <DashboardSection title="Mes commandes" description="Filtrez par statut et faites évoluer chaque sous-commande reçue.">
          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter('')}
              className={cn(
                'rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors',
                statusFilter === ''
                  ? 'bg-brand-800 text-white'
                  : 'border border-line bg-white text-ink-muted hover:border-brand-300 hover:text-brand-800',
              )}
            >
              Toutes ({data.stats.orders})
            </button>
            {ORDER_STATUSES.map((status) => {
              const count = data.stats.byStatus.find((item) => item.status === status)?.count ?? 0
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors',
                    statusFilter === status
                      ? 'bg-brand-800 text-white'
                      : 'border border-line bg-white text-ink-muted hover:border-brand-300 hover:text-brand-800',
                  )}
                >
                  {orderStatusLabels[status]} ({count})
                </button>
              )
            })}
          </div>

          {visibleOrders.length === 0 ? (
            <EmptyState icon={ShoppingBag} title="Aucune commande pour ce statut" description="Les commandes apparaîtront ici dès qu’un client en enregistrera une." />
          ) : (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                {visibleOrders.map((order) => (
                  <article id={`merchant-order-${order.id}`} key={order.id} className={cn('rounded-2xl border bg-white p-5 shadow-soft transition-all duration-300 sm:p-6', highlightedOrderId === order.id ? 'border-brand-500 ring-4 ring-brand-200 shadow-lift' : 'border-line')}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-base font-extrabold tracking-tight text-ink sm:text-lg">{order.orderNumber}</p>
                        <p className="mt-1 text-sm font-medium text-ink-muted">
                          {new Date(order.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                          {order.groupReference && ` · ${order.groupReference}`}
                        </p>
                      </div>
                      <Badge tone={orderStatusTones[order.status]} dot>{orderStatusLabels[order.status]}</Badge>
                    </div>

                    <div className="mt-4 space-y-3 rounded-2xl border border-line bg-canvas p-4 sm:p-5">
                      {order.items.map((item, index) => (
                        <div key={index} className="flex items-start justify-between gap-3 text-sm sm:text-base">
                          <span className="min-w-0 font-semibold leading-relaxed text-ink">{item.quantity} × {item.title}</span>
                          <span className="shrink-0 font-bold text-ink">{formatPrice(item.lineTotalCents)}</span>
                        </div>
                      ))}
                      {order.deliveryFeeCents > 0 && <div className="flex justify-between text-xs text-ink-muted"><span>Livraison (une fois)</span><span>{formatPrice(order.deliveryFeeCents)}</span></div>}
                      <div className="flex justify-between border-t-2 border-line pt-3 text-base font-extrabold text-brand-900 sm:text-lg"><span>Total</span><span>{formatPrice(order.totalCents)}</span></div>
                    </div>

                    <div className="mt-4 rounded-2xl border-2 border-brand-100 bg-brand-50/70 p-4 sm:p-5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-brand-800"><UserRound className="h-4 w-4" /> Identité du client</div>
                      <div className="mt-2 min-w-0"><p className="break-words text-lg font-extrabold leading-tight text-slate-950 sm:text-xl">{order.client.name}</p>
                        <p className="mt-2 text-sm font-semibold text-ink-muted">WhatsApp : {order.client.phone}</p>
                        {order.client.deliveryLocationType ? (
                          <div className="mt-1.5 rounded-lg border border-brand-100 bg-brand-50 px-3 py-2">
                            <p className="text-[11px] font-bold text-brand-900">{order.client.deliveryLocationType === 'SCHOOL' ? 'Lieu dans l’école' : 'Adresse de réception'}</p>
                            <p className="mt-0.5 whitespace-pre-wrap text-[11px] text-ink">{order.client.deliveryLocationDetail}</p>
                          </div>
                        ) : (
                          <>
                            {order.deliveryMode === 'HAND_DELIVERY' && !order.client.locationRef && !order.client.deliveryLocationType ? <p className="mt-1 text-sm font-semibold text-ink-muted">Retrait directement à la boutique</p> : <p className="mt-1 text-sm font-semibold text-ink-muted">{siteLabel(order.client.site)}</p>}
                            {(order.client.buildingNumber || order.client.roomNumber || order.client.floor !== undefined) && (
                              <p className="mt-2 text-sm font-bold text-ink">Bât. {order.client.buildingNumber ?? '—'} · Chambre {order.client.roomNumber ?? '—'} · Étage {order.client.floor ?? '—'}</p>
                            )}
                            {order.client.locationRef && <p className="flex items-center gap-1 text-sm font-semibold text-ink-muted"><MapPin className="h-3 w-3" /> {order.client.locationRef}</p>}
                          </>
                        )}
                        {order.meetingPointLabel && <p className="mt-0.5 text-[11px] text-ink-muted">RDV : {order.meetingPointLabel}</p>}
                        {order.clientNote && <p className="mt-3 rounded-xl bg-amber-100 px-3 py-2.5 text-sm leading-relaxed text-amber-900"><span className="font-bold">Instructions :</span> {order.clientNote}</p>}
                      </div>
                    </div>
                    </div>

                    {order.deliveryMode === 'COURIER_DELIVERY' && ['CONFIRMED', 'PREPARING', 'READY', 'COMPLETED'].includes(order.status) && (
                      <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/60 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div><p className="flex items-center gap-1.5 text-xs font-extrabold text-brand-900"><Truck className="h-4 w-4" /> Livraison indépendante</p><p className="mt-1 text-[11px] text-brand-800">Ville : {order.client.deliveryCity ?? 'Non renseignée'} · Tarif à convenir directement avec le livreur.</p></div>
                          {!couriersByOrder[order.id] && <Button size="sm" variant="outline" loading={courierBusyId === order.id} onClick={() => void showCouriers(order)}>Voir les livreurs</Button>}
                        </div>
                        {couriersByOrder[order.id] && (
                          <div className="mt-3 space-y-2">
                            {couriersByOrder[order.id].couriers.length === 0 ? <p className="rounded-lg bg-white p-3 text-xs text-ink-muted">Aucun livreur disponible actuellement dans cette ville. Vérifiez plus tard ou contactez un livreur enregistré.</p> : <>
                              <label className="block text-[11px] font-bold text-ink">Livreurs en service dans {couriersByOrder[order.id].city}
                                <select className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink" value={selectedCourierByOrder[order.id] ?? ''} onChange={(event) => setSelectedCourierByOrder((current) => ({ ...current, [order.id]: event.target.value }))}>
                                  {couriersByOrder[order.id].couriers.map((courier) => <option key={courier.id} value={courier.id} disabled={!courier.availableNow}>{courier.fullName} · {courier.startTime}–{courier.endTime} · {courier.availableNow ? 'En service' : 'Hors service'}</option>)}
                                </select>
                              </label>
                              <Button size="sm" loading={courierBusyId === order.id} disabled={!couriersByOrder[order.id].couriers.some((courier) => courier.id === selectedCourierByOrder[order.id] && courier.availableNow)} onClick={() => void contactCourier(order)} iconLeft={<MessageCircle className="h-4 w-4" />}>Préparer WhatsApp</Button>
                              {courierWhatsappLinks[order.id] && <a href={courierWhatsappLinks[order.id]} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-xl bg-[#25D366] px-3 py-2 text-xs font-extrabold text-white"><MessageCircle className="h-4 w-4" /> Envoyer les détails sur WhatsApp</a>}
                            </>}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-4 border-t border-line pt-3">
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-ink-soft">Faire évoluer la commande</p>
                      {nextStatuses(order.status).length === 0 ? (
                        <p className="text-[11px] text-ink-muted">Statut final : {orderStatusLabels[order.status]}. Aucune autre étape disponible.</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {nextStatuses(order.status).map((next) => (
                            <Button
                              key={next}
                              size="sm"
                              variant={next === 'REJECTED' || next === 'CANCELLED' ? 'outline' : next === 'COMPLETED' ? 'accent' : 'primary'}
                              loading={busyId === order.id}
                              onClick={() => void changeOrderStatus(order, next)}
                            >
                              {ORDER_ACTION_LABELS[next] ?? orderStatusLabels[next]}
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </DashboardSection>
      )}

      {activeSection === 'notifications' && (
        <DashboardSection title="Notifications" description="Nouvelles commandes et changements de statut, reçus en temps réel.">
          <NotificationsPanel limit={20} />
        </DashboardSection>
      )}

      {activeSection === 'store' && (
        <DashboardSection title="Ma boutique" description="Informations publiques de votre boutique, enregistrées dans votre profil marchand.">
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-brand-50 text-brand-700">
                {store.logoUrl ? (
                  <img src={assetUrl(store.logoUrl) ?? ''} alt="" className="h-full w-full object-cover" />
                ) : (
                  <StoreIcon className="h-8 w-8" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-extrabold text-ink">{store.name}</h3>
                  <Badge tone={store.isActive ? 'success' : 'muted'}>{store.isActive ? 'Active' : 'Inactive'}</Badge>
                </div>
                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-ink-muted">{store.description}</p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[11px] text-ink-muted">
                  <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-brand-500" /> {store.isExternal ? [store.city, store.district, store.addressLine].filter(Boolean).join(' · ') || 'Localisation non renseignée' : user?.establishment?.name ?? '2iE'}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {store.deliveryModes.map((mode) => (
                    <Badge key={mode} tone="neutral">{mode === 'HAND_DELIVERY' ? 'Remise en main propre' : mode === 'COURIER_DELIVERY' ? 'Livraison par livreur' : 'Point de rendez-vous'}</Badge>
                  ))}
                </div>
              </div>
            </div>
            {store.isExternal && <div className="border-t border-line px-6 py-5"><StoreLocationEditor store={store} onSaved={(location) => setData((current) => current ? { ...current, store: { ...current.store, ...location } } : current)} /></div>}
            <div className="border-t border-line bg-canvas px-6 py-5">
              <p className="text-xs font-extrabold text-ink">Partager ma boutique</p>
              <p className="mt-1 text-xs text-ink-muted">Envoyez ce lien à vos clients pour leur permettre de consulter directement vos produits et services.</p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  aria-label="Lien public de ma boutique"
                  readOnly
                  value={publicStoreUrl}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink"
                />
                <Button type="button" size="sm" onClick={() => void copyStoreLink()}>
                  {shareCopied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {shareCopied ? 'Lien copié' : 'Copier le lien'}
                </Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={`https://wa.me/?text=${encodedShareText}%20${encodedStoreUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonStyles({ variant: 'outline', size: 'sm' })}
                >
                  <Share2 className="h-4 w-4" /> WhatsApp
                </a>
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodedStoreUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonStyles({ variant: 'outline', size: 'sm' })}
                >
                  <Facebook className="h-4 w-4" /> Facebook
                </a>
                <a
                  href={`https://t.me/share/url?url=${encodedStoreUrl}&text=${encodedShareText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonStyles({ variant: 'outline', size: 'sm' })}
                >
                  <Send className="h-4 w-4" /> Telegram
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?url=${encodedStoreUrl}&text=${encodedShareText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonStyles({ variant: 'outline', size: 'sm' })}
                >
                  X
                </a>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/boutique/$slug" params={{ slug: store.slug }} className={buttonStyles({ variant: 'outline', size: 'sm' })}>
                  Voir ma boutique publique
                </Link>
                <a href="/profil?tab=boutique" className={buttonStyles({ variant: 'secondary', size: 'sm' })}>
                  Modifier ma boutique
                </a>
              </div>
            </div>
          </Card>
        </DashboardSection>
      )}

      {activeSection === 'profile' && (
        <DashboardSection title="Mes informations personnelles" description="Données enregistrées sur votre compte.">
          <ProfileSummaryPanel user={user!} />
        </DashboardSection>
      )}

      {activeSection === 'settings' && (
        <DashboardSection title="Paramètres" description="Gérez les informations et préférences liées à votre compte.">
          <SettingsPanel user={user!} />
        </DashboardSection>
      )}

      {activeSection === 'overview' && (
        <p className="flex items-center justify-center gap-2 pb-4 text-[11px] text-ink-soft">
          <Sparkles className="h-3.5 w-3.5" /> Toutes les statistiques affichées proviennent de votre base de données.
        </p>
      )}
    </DashboardShell>
  )
}
