import { useState } from 'react'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { Bell, ChevronDown, Heart, LayoutDashboard, LogOut, Package, Plus, Search, Settings, ShieldCheck, ShoppingCart, Store, UserRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useNotifications } from '../../context/NotificationsContext'
import { assetUrl } from '../../lib/auth'
import { NotificationsPanel } from '../notifications/NotificationsPanel'
import { Avatar } from '../ui/Avatar'
import { Button, buttonStyles } from '../ui/Button'
import { Logo } from '../ui/Logo'

export function Header({ onFocusSearch }: { onFocusSearch?: () => void }) {
  const { user, status, logout } = useAuth()
  const { itemCount } = useCart()
  const { unreadCount } = useNotifications()
  const navigate = useNavigate()
  const pathname = useLocation({ select: (location) => location.pathname })
  const [openPanel, setOpenPanel] = useState<'shortcuts' | 'notifications' | 'account' | null>(null)

  function handleSearch() {
    if (onFocusSearch) onFocusSearch()
    else document.getElementById('marketplace-search')?.focus()
  }

  async function handleLogout() {
    setOpenPanel(null)
    try {
      await logout()
    } finally {
      await navigate({ to: '/connexion' })
    }
  }

  return (
    <header className="relative z-50 bg-transparent">
      <div className="container-premium flex h-14 min-w-0 items-center justify-between gap-2 sm:gap-3 lg:h-16">
        <div className="flex shrink-0 items-center gap-1">
          {user && (
            <div className="relative hidden">
              <button
                type="button"
                onClick={() => setOpenPanel((open) => open === 'notifications' ? null : 'notifications')}
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} non lue${unreadCount > 1 ? 's' : ''}` : ''}`}
                aria-expanded={openPanel === 'notifications'}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-ink-muted transition-colors hover:border-brand-300 hover:text-brand-700"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
              </button>
              {openPanel === 'notifications' && (
                <>
                  <button type="button" aria-label="Fermer les notifications" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpenPanel(null)} />
                  <div className="absolute left-0 top-full z-50 mt-2 w-[min(23rem,calc(100vw-2rem))] rounded-2xl border border-line bg-white p-2 shadow-lift" onClick={() => setOpenPanel(null)}>
                    <NotificationsPanel limit={3} />
                    <a href={user.role === 'ADMIN' ? '/admin?section=subscription-renewals' : user.store ? '/tableau-de-bord?section=notifications' : '/espace-client?section=notifications'} className="mt-2 block rounded-xl bg-brand-50 px-3 py-2.5 text-center text-xs font-bold text-brand-800 hover:bg-brand-100">Voir toutes les notifications</a>
                  </div>
                </>
              )}
            </div>
          )}
          <div className="relative">
            <button type="button" onClick={() => setOpenPanel((open) => open === 'shortcuts' ? null : 'shortcuts')} aria-label="Paramètres et raccourcis" aria-expanded={openPanel === 'shortcuts'} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-ink-muted transition-colors hover:border-brand-300 hover:text-brand-700">
              <Settings className="h-4 w-4" />
            </button>
            {openPanel === 'shortcuts' && (
              <>
                <button type="button" aria-label="Fermer les paramètres" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpenPanel(null)} />
                <div className="absolute left-0 top-full z-50 mt-2 w-[min(19rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-white p-2 shadow-lift">
                  <p className="px-3 py-2 text-xs font-extrabold uppercase tracking-wide text-ink-soft">Paramètres et accès rapides</p>
                  <button type="button" onClick={() => { setOpenPanel(null); void navigate({ to: '/profil' }) }} className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800">Mon profil et mes paramètres</button>
                  <a href="/favoris" onClick={() => setOpenPanel(null)} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800">Mes favoris</a>
                  <a href={user?.store ? '/tableau-de-bord?section=orders' : '/commandes'} onClick={() => setOpenPanel(null)} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800">Mes commandes</a>
                </div>
              </>
            )}
          </div>
        </div>
        <Link to="/" aria-label="2ie Market — accueil" className="shrink-0">
          <Logo />
        </Link>


        <nav aria-label="Navigation principale" className="hidden min-w-0 flex-1 items-center justify-center gap-1 md:flex">
          <Link to="/" aria-current={pathname === '/' ? 'page' : undefined} className={`rounded-xl px-2.5 py-2 text-xs font-bold transition-colors lg:px-3 lg:text-sm ${pathname === '/' ? 'bg-brand-50 text-brand-800' : 'text-ink-muted hover:bg-brand-50 hover:text-brand-800'}`}>Accueil</Link>
          <Link to="/recherche" search={{ q: '', category: '', type: 'ALL', site: 'ALL', availability: 'ALL', sort: 'recent', page: 1, limit: 12 }} aria-current={pathname.startsWith('/recherche') ? 'page' : undefined} className={`rounded-xl px-2.5 py-2 text-xs font-bold transition-colors lg:px-3 lg:text-sm ${pathname.startsWith('/recherche') ? 'bg-brand-50 text-brand-800' : 'text-ink-muted hover:bg-brand-50 hover:text-brand-800'}`}>Explorer</Link>
          <Link to="/favoris" aria-current={pathname.startsWith('/favoris') ? 'page' : undefined} className={`rounded-xl px-2.5 py-2 text-xs font-bold transition-colors lg:px-3 lg:text-sm ${pathname.startsWith('/favoris') ? 'bg-brand-50 text-brand-800' : 'text-ink-muted hover:bg-brand-50 hover:text-brand-800'}`}>Favoris</Link>
          <Link to={user?.store ? '/tableau-de-bord' : '/commandes'} aria-current={pathname.startsWith('/commandes') || pathname.startsWith('/tableau-de-bord') ? 'page' : undefined} className={`rounded-xl px-2.5 py-2 text-xs font-bold transition-colors lg:px-3 lg:text-sm ${pathname.startsWith('/commandes') || pathname.startsWith('/tableau-de-bord') ? 'bg-brand-50 text-brand-800' : 'text-ink-muted hover:bg-brand-50 hover:text-brand-800'}`}>{user?.store ? 'Espace vendeur' : 'Commandes'}</Link>
        </nav>

        <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleSearch}
            aria-label="Rechercher"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink-muted transition-colors hover:border-brand-300 hover:text-brand-700 lg:border-transparent lg:bg-transparent"
          >
            <Search className="h-4 w-4" />
          </button>

          <div className="relative hidden">
            <button
              type="button"
              onClick={() => setOpenPanel((open) => open === 'shortcuts' ? null : 'shortcuts')}
              aria-label="Paramètres et raccourcis"
              aria-expanded={openPanel === 'shortcuts'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink-muted transition-colors hover:border-brand-300 hover:text-brand-700"
            >
              <Settings className="h-4 w-4" />
            </button>
            {openPanel === 'shortcuts' && (
              <>
                <button type="button" aria-label="Fermer les paramètres" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpenPanel(null)} />
                <div className="absolute right-0 top-full z-50 mt-2 w-[min(19rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-white p-2 shadow-lift">
                  <p className="px-3 py-2 text-xs font-extrabold uppercase tracking-wide text-ink-soft">Accès rapides</p>
                  {[
                    { label: 'Explorer les annonces', href: '/recherche' },
                    { label: 'Voir les produits', href: '/recherche?type=PRODUCT' },
                    { label: 'Voir les services', href: '/recherche?type=SERVICE' },
                    { label: 'Mon profil', href: '/profil' },
                    { label: 'Mes commandes', href: user?.store ? '/tableau-de-bord?section=orders' : '/commandes' },
                    { label: 'Mes favoris', href: '/favoris' },
                    ...(user?.store ? [{ label: 'Tableau de bord', href: '/tableau-de-bord' }, { label: 'Publier une annonce', href: '/publier' }, { label: 'Ma boutique', href: user.store ? `/boutique/${user.store.slug}` : '/profil' }] : []),
                    ...(user?.role === 'ADMIN' ? [{ label: 'Administration', href: '/admin' }] : []),
                    ...(!user ? [{ label: 'Connexion', href: '/connexion' }, { label: 'Créer un compte', href: '/inscription' }] : []),
                  ].map((item) => (
                    <a key={item.href} href={item.href} onClick={() => setOpenPanel(null)} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:bg-brand-50 hover:text-brand-800">
                      {item.label}
                    </a>
                  ))}
                </div>
              </>
            )}
          </div>

          {user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenPanel((open) => open === 'notifications' ? null : 'notifications')}
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} non lue${unreadCount > 1 ? 's' : ''}` : ''}`}
                aria-expanded={openPanel === 'notifications'}
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink-muted transition-colors hover:border-brand-300 hover:text-brand-700 lg:border-transparent lg:bg-transparent"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {openPanel === 'notifications' && (
                <>
                  <button
                    type="button"
                    aria-label="Fermer les notifications"
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setOpenPanel(null)}
                  />
                  <div
                    className="absolute right-0 top-full z-50 mt-2 w-[min(23rem,calc(100vw-2rem))] rounded-2xl border border-line bg-white p-2 shadow-lift"
                    onClick={() => setOpenPanel(null)}
                  >
                    <NotificationsPanel limit={3} />
                    <a
                      href={user.role === 'ADMIN' ? '/admin?section=subscription-renewals' : user.store ? '/tableau-de-bord?section=notifications' : '/espace-client?section=notifications'}
                      className="mt-2 block rounded-xl bg-brand-50 px-3 py-2.5 text-center text-xs font-bold text-brand-800 hover:bg-brand-100"
                    >
                      Voir toutes les notifications
                    </a>
                  </div>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => void navigate({ to: '/panier' })}
            aria-label={`Panier${itemCount > 0 ? `, ${itemCount} article${itemCount > 1 ? 's' : ''}` : ''}`}
            className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink-muted transition-colors hover:border-brand-300 hover:text-brand-700 lg:border-transparent lg:bg-transparent"
          >
            <ShoppingCart className="h-4 w-4" />
            {itemCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                {itemCount > 99 ? '99+' : itemCount}
              </span>
            )}
          </button>

          {status === 'loading' ? (
            <span className="h-9 w-24 animate-pulse rounded-xl bg-brand-50" />
          ) : user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenPanel((open) => open === 'account' ? null : 'account')}
                className="flex items-center gap-2 rounded-xl border border-line bg-white p-1 pr-2 transition-colors hover:border-brand-300"
                aria-expanded={openPanel === 'account'}
                aria-label="Ouvrir le menu du compte"
              >
                <Avatar name={`${user.firstName} ${user.lastName}`} src={assetUrl(user.profilePhotoUrl)} tone={user.store ? 'blue' : 'violet'} size="sm" />
                <ChevronDown className="hidden h-4 w-4 text-ink-soft sm:block" />
              </button>

              {openPanel === 'account' && (
                <button
                  type="button"
                  aria-label="Fermer le menu"
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setOpenPanel(null)}
                />
              )}
              {openPanel === 'account' && (
                <div className="absolute right-0 top-full z-50 mt-2 w-60 rounded-2xl border border-line bg-white p-2 shadow-lift">
                  <div className="border-b border-line px-3 py-2.5">
                    <p className="truncate text-sm font-bold text-ink">{user.firstName} {user.lastName}</p>
                    <p className="truncate text-xs text-ink-muted">{user.email}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-brand-600">
                      {user.role === 'ADMIN' ? 'Administrateur' : user.role === 'MERCHANT' ? 'Commerçant' : 'Client'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setOpenPanel(null); void navigate({ to: '/profil' }) }}
                    className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800"
                  >
                    <UserRound className="h-4 w-4" /> Mon profil
                  </button>
                  <button
                    type="button"
                    onClick={() => { setOpenPanel(null); void navigate(user.store ? { to: '/tableau-de-bord', search: { section: 'orders' } } : { to: '/commandes' }) }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800"
                  >
                    <Package className="h-4 w-4" /> {user.store ? 'Mes commandes vendeur' : 'Mes commandes'}
                  </button>

                  <button
                    type="button"
                    onClick={() => { setOpenPanel(null); void navigate(user.store ? { to: '/tableau-de-bord' } : { to: '/espace-client' }) }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800"
                  >
                    <LayoutDashboard className="h-4 w-4" /> {user.store ? 'Mon espace vendeur' : 'Mon espace client'}
                  </button>
                  <a
                    href="/favoris"
                    onClick={() => setOpenPanel(null)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800"
                  >
                    <Heart className="h-4 w-4" /> Mes favoris
                  </a>
                  {user.store && (
                    <>
                      <button
                        type="button"
                        onClick={() => { setOpenPanel(null); void navigate({ to: '/tableau-de-bord' }) }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800"
                      >
                        <LayoutDashboard className="h-4 w-4" /> Tableau de bord
                      </button>
                      <button
                        type="button"
                        onClick={() => { setOpenPanel(null); void navigate({ to: '/publier', search: { kind: 'product' } }) }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800"
                      >
                        <Plus className="h-4 w-4" /> Publier une annonce
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenPanel(null)
                          if (user.store) void navigate({ to: '/boutique/$slug', params: { slug: user.store.slug } })
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800"
                      >
                        <Store className="h-4 w-4" /> Voir ma boutique
                      </button>
                    </>
                  )}
                  {user.role === 'ADMIN' && (
                    <button
                      type="button"
                      onClick={() => { setOpenPanel(null); void navigate({ to: '/admin' }) }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800"
                    >
                      <ShieldCheck className="h-4 w-4" /> Administration
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setOpenPanel(null); void navigate({ to: '/profil' }) }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-brand-50 hover:text-brand-800 lg:hidden"
                  >
                    <LayoutDashboard className="h-4 w-4" /> Mon espace
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" /> Se déconnecter
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Button variant="ghost" className="hidden sm:inline-flex" onClick={() => void navigate({ to: '/connexion' })}>
                Connexion
              </Button>
              <Link to="/inscription" className={buttonStyles({ variant: 'primary', size: 'md' })}>
                S'inscrire
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
