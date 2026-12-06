import { Outlet, useLocation } from '@tanstack/react-router'
import { usePlatform } from '../../context/PlatformContext'
import { MobileBottomNav } from './MobileBottomNav'
import { Header } from './Header'

export function RootLayout() {
  const { platform } = usePlatform()
  const location = useLocation()
  const isAuthenticationPage =
    location.pathname === '/connexion' ||
    location.pathname === '/inscription' ||
    location.pathname === '/mot-de-passe-oublie' ||
    location.pathname.startsWith('/verification-email/')

  // Les écrans d'authentification sont volontairement isolés de la navigation
  // publique : seul le bouton Retour de leur propre interface reste visible.
  if (isAuthenticationPage) {
    return (
      <div className="min-h-screen overflow-x-clip bg-black">
        <Outlet />
      </div>
    )
  }

  // L'administration utilise sa propre navigation et ne doit jamais afficher
  // la barre publique par-dessus la console.
  if (location.pathname.startsWith('/admin')) {
    return (
      <div className="min-h-screen bg-slate-950">
        <Outlet />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#fcfcfd] pb-24 md:pb-0">
      {location.pathname !== '/' && !location.pathname.startsWith('/recherche') && (
        <div className="sticky top-0 z-50 border-b border-line/80 bg-white/95 shadow-sm backdrop-blur">
          <Header />
        </div>
      )}
      {platform.maintenanceMessage && (
        <div className="border-b border-accent-200 bg-accent-50 px-4 py-2.5 text-center text-xs font-semibold text-accent-800">
          {platform.maintenanceMessage}
        </div>
      )}
      <Outlet />
      <MobileBottomNav />
    </div>
  )
}
