import { Outlet, useLocation } from '@tanstack/react-router'
import { usePlatform } from '../../context/PlatformContext'
import { MobileBottomNav } from './MobileBottomNav'
import { Header } from './Header'

const AUTH_PATHS = ['/auth', '/connexion', '/inscription', '/mot-de-passe-oublie', '/verification-email']

export function RootLayout() {
  const { platform } = usePlatform()
  const location = useLocation()

  // Les écrans d'authentification sont autonomes : aucune navigation globale.
  const isAuthPage = AUTH_PATHS.some((path) => location.pathname === path || location.pathname.startsWith(`${path}/`))

  // L'administration utilise sa propre navigation et ne doit jamais afficher
  // la barre publique par-dessus la console.
  if (location.pathname.startsWith('/admin')) {
    return (
      <div className="min-h-screen bg-slate-950">
        <Outlet />
      </div>
    )
  }

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-black">
        <Outlet />
      </div>
    )
  }

  return (
    <div className="min-h-dvh min-w-0 bg-[#fcfcfd] pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:min-h-screen md:pb-0">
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
