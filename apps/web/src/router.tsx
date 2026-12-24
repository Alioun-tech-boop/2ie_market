import { createRootRoute, createRoute, createRouter, useParams } from '@tanstack/react-router'
import { RequireAuth } from './components/auth/RequireAuth'
import { GuestOnly } from './components/auth/GuestOnly'
import { RootLayout } from './components/layout/RootLayout'
import AdminPage from './pages/AdminPage'
import CartPage from './pages/CartPage'
import CheckoutPage from './pages/CheckoutPage'
import DashboardPage from './pages/DashboardPage'
import HomePage from './pages/HomePage'
import FavoritesPage from './pages/FavoritesPage'
import ListingPage from './pages/ListingPage'
import LoginPage from './pages/LoginPage'
import AuthStartPage from './pages/AuthStartPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import OrderDetailPage from './pages/OrderDetailPage'
import OrdersPage from './pages/OrdersPage'
import { EditListingPage, NewListingPage } from './pages/PublishPage'
import ProfilePage from './pages/ProfilePage'
import RegisterPage from './pages/RegisterPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import GlobalSearchPage from './pages/GlobalSearchPage'
import StorePage from './pages/StorePage'
import StoresPage from './pages/StoresPage'
import LegalPage from './pages/LegalPage'
import EventsPage from './pages/EventsPage'
import TicketScannerPage from './pages/TicketScannerPage'
import type { Role } from './lib/auth'
import {
  AVAILABILITY_FILTERS,
  SEARCH_SORT_FILTERS,
  SEARCH_TYPE_FILTERS,
  SITE_FILTERS,
  defaultSearchState,
  type SearchState,
} from './lib/market'

const ALL_ROLES: Role[] = ['CLIENT', 'MERCHANT', 'ADMIN']
const ADMINS: Role[] = ['ADMIN']
const MERCHANTS: Role[] = ['MERCHANT']

const rootRoute = createRootRoute({ component: RootLayout })

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: HomePage })
const eventsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/evenements', component: EventsPage })
const eventDetailRoute = createRoute({ getParentRoute: () => rootRoute, path: '/evenements/$id', component: () => { const { id } = useParams({ from: '/evenements/$id' }); return <EventsPage initialEventId={id} /> } })
const ticketsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/billets', component: () => <RequireAuth roles={ALL_ROLES}><EventsPage initialView="tickets" /></RequireAuth> })
const ticketScannerRoute = createRoute({ getParentRoute: () => rootRoute, path: '/evenements/controle', component: () => <RequireAuth roles={ALL_ROLES}><EventsPage initialView="scanner" /></RequireAuth> })
const sharedTicketScannerRoute = createRoute({ getParentRoute: () => rootRoute, path: '/evenements/scanner/$accessToken', component: () => { const { accessToken } = useParams({ from: '/evenements/scanner/$accessToken' }); return <TicketScannerPage accessToken={accessToken} /> } })
const authStartRoute = createRoute({ getParentRoute: () => rootRoute, path: '/auth', component: () => <GuestOnly><AuthStartPage /></GuestOnly> })
const loginRoute = createRoute({ getParentRoute: () => rootRoute, path: '/connexion', component: () => <GuestOnly><LoginPage /></GuestOnly> })
const registerRoute = createRoute({ getParentRoute: () => rootRoute, path: '/inscription', component: () => <GuestOnly><RegisterPage /></GuestOnly> })
const verifyEmailRoute = createRoute({ getParentRoute: () => rootRoute, path: '/verification-email/$email', component: VerifyEmailPage })
const forgotPasswordRoute = createRoute({ getParentRoute: () => rootRoute, path: '/mot-de-passe-oublie', component: () => <GuestOnly><ForgotPasswordPage /></GuestOnly> })
const legalRoute = createRoute({ getParentRoute: () => rootRoute, path: '/legal/$document', component: LegalPage })
const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/profil',
  component: () => (
    <RequireAuth roles={ALL_ROLES}>
      <ProfilePage />
    </RequireAuth>
  ),
})
const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  validateSearch: (search: Record<string, unknown>): { section?: string } => ({
    section: typeof search.section === 'string' ? search.section : undefined,
  }),
  component: () => (
    <RequireAuth roles={ADMINS}>
      <AdminPage />
    </RequireAuth>
  ),
})
const storesRoute = createRoute({ getParentRoute: () => rootRoute, path: '/boutiques', component: StoresPage })
const storeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/boutique/$slug',
  component: StorePage,
})
const listingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/annonce/$id',
  component: ListingPage,
})
const searchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/recherche',
  validateSearch: (search: Record<string, unknown>): SearchState => {
    const str = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined)

    const oneOf = <T extends string,>(value: string | undefined, values: readonly T[], fallback: T): T =>
      value !== undefined && values.includes(value as T) ? (value as T) : fallback

    const optionalNumber = (value: unknown): number | undefined => {
      if (value === '' || value === null || value === undefined) return undefined
      const number = typeof value === 'number' ? value : Number(value)
      return Number.isFinite(number) && number >= 0 ? number : undefined
    }

    const pageNumber = (value: unknown): number => {
      const number = typeof value === 'number' ? value : Number(value)
      return Number.isInteger(number) && number >= 1 ? number : 1
    }

    return {
      q: str(search.q)?.trim() ?? '',
      category: str(search.category) ?? '',
      type: oneOf(str(search.type), SEARCH_TYPE_FILTERS, 'ALL'),
      site: oneOf(str(search.site), SITE_FILTERS, 'ALL'),
      establishmentId: str(search.establishmentId) ?? '',
      availability: oneOf(str(search.availability), AVAILABILITY_FILTERS, 'ALL'),
      promoOnly: search.promoOnly === true || search.promoOnly === 'true',
      minPriceCents: optionalNumber(search.minPriceCents),
      maxPriceCents: optionalNumber(search.maxPriceCents),
      sort: oneOf(str(search.sort), SEARCH_SORT_FILTERS, 'recent'),
      page: pageNumber(search.page),
      limit: defaultSearchState.limit,
    }
  },
  component: GlobalSearchPage,
})
const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tableau-de-bord',
  validateSearch: (search: Record<string, unknown>): { section?: string } => ({
    section: typeof search.section === 'string' ? search.section : undefined,
  }),
  component: () => (
    <RequireAuth roles={MERCHANTS} space="MERCHANT">
      <DashboardPage />
    </RequireAuth>
  ),
})
const publishRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/publier',
  validateSearch: (search: Record<string, unknown>): { kind: 'product' | 'service' } => ({
    kind: search.kind === 'service' ? 'service' : 'product',
  }),
  component: () => (
    <RequireAuth roles={MERCHANTS} space="MERCHANT">
      <NewListingPage />
    </RequireAuth>
  ),
})
const editListingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/annonces/$id/modifier',
  component: () => (
    <RequireAuth roles={MERCHANTS} space="MERCHANT">
      <EditListingPage />
    </RequireAuth>
  ),
})
const favoritesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/favoris',
  component: () => (
    <RequireAuth roles={ALL_ROLES}>
      <FavoritesPage />
    </RequireAuth>
  ),
})
const cartRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/panier',
  component: () => (
    <RequireAuth roles={ALL_ROLES} space="CLIENT">
      <CartPage />
    </RequireAuth>
  ),
})
const checkoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/commande/nouvelle',
  component: () => (
    <RequireAuth roles={ALL_ROLES} space="CLIENT">
      <CheckoutPage />
    </RequireAuth>
  ),
})
const ordersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/commandes',
  component: () => (
    <RequireAuth roles={ALL_ROLES} space="CLIENT">
      <OrdersPage />
    </RequireAuth>
  ),
})
const clientDashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/espace-client',
  component: () => (
    <RequireAuth roles={ALL_ROLES} space="CLIENT">
      <OrdersPage />
    </RequireAuth>
  ),
})
const orderDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/commande/$reference',
  validateSearch: (search: Record<string, unknown>): { created?: boolean } => ({
    created: search.created === '1' || search.created === 'true' || search.created === true ? true : undefined,
  }),
  component: () => (
    <RequireAuth roles={ALL_ROLES} space="CLIENT">
      <OrderDetailPage />
    </RequireAuth>
  ),
})

export const routeTree = rootRoute.addChildren([
  indexRoute,
  eventsRoute,
  eventDetailRoute,
  ticketsRoute,
  ticketScannerRoute,
  sharedTicketScannerRoute,
  authStartRoute,
  loginRoute,
  registerRoute,
  verifyEmailRoute,
  forgotPasswordRoute,
  legalRoute,
  profileRoute,
  adminRoute,
  storeRoute,
  storesRoute,
  listingRoute,
  searchRoute,
  dashboardRoute,
  publishRoute,
  editListingRoute,
  favoritesRoute,
  cartRoute,
  checkoutRoute,
  ordersRoute,
  clientDashboardRoute,
  orderDetailRoute,
])

export const router = createRouter({ routeTree, defaultPreload: 'intent' })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
