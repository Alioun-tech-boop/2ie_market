import { useLocation, useNavigate } from '@tanstack/react-router'
import { Grid2X2, Heart, Home, Package, ShoppingCart, UserRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { cn } from '../../lib/cn'

const items = [
  { id: 'home', label: 'Accueil', icon: Home },
  { id: 'search', label: 'Explorer', icon: Grid2X2 },
  { id: 'favorites', label: 'Favoris', icon: Heart },
  { id: 'cart', label: 'Panier', icon: ShoppingCart },
  { id: 'orders', label: 'Commandes', icon: Package },
  { id: 'profile', label: 'Profil', icon: UserRound },
] as const

export type MobileTab = (typeof items)[number]['id']

export function MobileBottomNav({
  active,
  onChange,
}: {
  active: MobileTab
  onChange: (tab: MobileTab) => void
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const pathname = useLocation({ select: (location) => location.pathname })

  function handle(tab: MobileTab) {
    onChange(tab)
    if (tab === 'favorites') void navigate({ to: '/favoris' })
    else if (tab === 'cart') void navigate({ to: '/panier' })
    else if (tab === 'orders') void navigate(user?.store ? { to: '/tableau-de-bord', search: { section: 'orders' } } : { to: '/commandes' })
    else if (tab === 'profile') void navigate({ to: user ? '/profil' : '/connexion' })
  }

  function isCurrent(tab: MobileTab) {
    if (tab === 'home') return pathname === '/'
    if (tab === 'search') return pathname === '/recherche'
    if (tab === 'favorites') return pathname.startsWith('/favoris')
    if (tab === 'cart') return pathname.startsWith('/panier') || pathname.startsWith('/commande/nouvelle')
    if (tab === 'orders') return pathname.startsWith('/commandes') || (pathname.startsWith('/commande/') && !pathname.startsWith('/commande/nouvelle')) || pathname.startsWith('/tableau-de-bord')
    return pathname.startsWith('/profil') || pathname.startsWith('/connexion')
  }

  return (
    <nav className="pointer-events-auto fixed inset-x-2 bottom-2 z-[100] isolate rounded-[1.5rem] bg-black px-1 pb-[env(safe-area-inset-bottom)] pt-2 shadow-[0_16px_38px_rgba(15,23,42,0.25)] md:hidden" aria-label="Navigation principale">
      <div className="mx-auto grid max-w-lg grid-cols-6">
        {items.map((item) => {
          const Icon = item.icon
          const isActive = isCurrent(item.id) || (pathname === '/' && active === item.id)
          return (
            <button key={item.id} type="button" onClick={() => handle(item.id)} aria-label={item.label} title={item.label}
              className="pointer-events-auto relative z-[101] flex min-w-0 touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-white transition-colors" aria-current={isActive ? 'page' : undefined}>
              <span className={cn('flex h-9 w-10 items-center justify-center rounded-2xl text-white transition-all duration-200', isActive && 'bg-white !text-black shadow-sm')}>
                <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.4 : 1.9} />
              </span>
              <span className={cn('whitespace-nowrap text-[10px] font-bold leading-tight', isActive ? 'text-white' : 'text-white/90')}>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
