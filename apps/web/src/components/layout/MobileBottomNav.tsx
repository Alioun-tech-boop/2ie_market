import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { Boxes, Grid2X2, Heart, Home, LayoutDashboard, Package, Plus, ShoppingCart, Store, UserRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { cn } from '../../lib/cn'

const clientItems = [
  { id: 'home', label: 'Accueil', icon: Home, to: '/' as const },
  { id: 'search', label: 'Explorer', icon: Grid2X2, to: '/recherche' as const },
  { id: 'favorites', label: 'Favoris', icon: Heart, to: '/favoris' as const },
  { id: 'cart', label: 'Panier', icon: ShoppingCart, to: '/panier' as const },
  { id: 'orders', label: 'Commandes', icon: Package, to: '/espace-client' as const },
  { id: 'profile', label: 'Profil', icon: UserRound, to: '/profil' as const },
] as const

const merchantItems = [
  { id: 'overview', label: 'Accueil', icon: LayoutDashboard, section: 'overview' },
  { id: 'catalogue', label: 'Annonces', icon: Boxes, section: 'catalogue' },
  { id: 'add', label: 'Publier', icon: Plus, section: 'add' },
  { id: 'orders', label: 'Commandes', icon: Package, section: 'orders' },
  { id: 'store', label: 'Boutique', icon: Store, section: 'store' },
  { id: 'profile', label: 'Profil', icon: UserRound, section: 'profile' },
] as const

function currentClientTab(pathname: string) {
  if (pathname === '/') return 'home'
  if (pathname.startsWith('/recherche')) return 'search'
  if (pathname.startsWith('/favoris')) return 'favorites'
  if (pathname.startsWith('/panier') || pathname.startsWith('/commande/nouvelle')) return 'cart'
  if (pathname.startsWith('/commandes') || pathname.startsWith('/commande/') || pathname.startsWith('/espace-client')) return 'orders'
  if (pathname.startsWith('/profil') || pathname.startsWith('/connexion') || pathname.startsWith('/inscription')) return 'profile'
  return null
}

export function MobileBottomNav() {
  const pathname = useLocation({ select: (location) => location.pathname })
  const navigate = useNavigate()
  const { user, activeSpace } = useAuth()
  const { itemCount } = useCart()
  const isMerchantSpace = user?.role === 'MERCHANT' && activeSpace === 'MERCHANT'
  const merchantSection = new URLSearchParams(window.location.search).get('section') ?? 'orders'
  const active = isMerchantSpace
    ? pathname.startsWith('/publier') ? 'add' : pathname.startsWith('/tableau-de-bord') ? merchantSection : pathname.startsWith('/profil') ? 'profile' : null
    : currentClientTab(pathname)

  return (
    <nav
      className="fixed inset-x-2 bottom-2 z-50 isolate rounded-2xl border border-white/10 bg-black px-1.5 pb-1.5 pt-2 shadow-[0_16px_38px_rgba(15,23,42,0.28)] md:hidden"
      style={{ bottom: 'calc(0.5rem + env(safe-area-inset-bottom, 0px))' }}
      aria-label={isMerchantSpace ? 'Navigation vendeur' : 'Navigation client'}
    >
      <div className="mx-auto grid max-w-lg grid-cols-6 gap-0.5">
        {isMerchantSpace ? merchantItems.map((item) => {
          const Icon = item.icon
          const selected = active === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'add') void navigate({ to: '/publier', search: { kind: 'product' } })
                else if (item.id === 'profile') void navigate({ to: '/profil' })
                else void navigate({ to: '/tableau-de-bord', search: { section: item.section } })
              }}
              aria-current={selected ? 'page' : undefined}
              className={cn(
                'relative flex min-w-0 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black',
                selected ? 'text-white' : 'text-white/75 hover:text-white',
              )}
            >
              <span className={cn('relative flex h-8 w-9 items-center justify-center rounded-xl transition-colors', selected && 'bg-white text-black')}>
                <Icon className="h-[18px] w-[18px]" strokeWidth={selected ? 2.4 : 1.9} aria-hidden="true" />
              </span>
              <span className="max-w-full truncate text-[9px] font-bold leading-tight">{item.label}</span>
            </button>
          )
        }) : clientItems.map((item) => {
          const Icon = item.icon
          const selected = active === item.id
          const to = item.id === 'profile' && !user ? '/connexion' : item.to
          return (
            <Link
              key={item.id}
              to={to}
              aria-label={item.id === 'cart' && itemCount > 0 ? 'Panier, ' + itemCount + ' articles' : item.label}
              aria-current={selected ? 'page' : undefined}
              className={cn(
                'relative flex min-w-0 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black',
                selected ? 'text-white' : 'text-white/75 hover:text-white',
              )}
            >
              <span className={cn('relative flex h-8 w-9 items-center justify-center rounded-xl transition-colors', selected && 'bg-white text-black')}>
                <Icon className="h-[18px] w-[18px]" strokeWidth={selected ? 2.4 : 1.9} aria-hidden="true" />
                {item.id === 'cart' && itemCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[9px] font-extrabold text-black ring-2 ring-black">
                    {itemCount > 99 ? '99+' : itemCount}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate text-[9px] font-bold leading-tight">{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
