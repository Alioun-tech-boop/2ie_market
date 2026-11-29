import { useState } from 'react'
import { Outlet, useLocation, useNavigate } from '@tanstack/react-router'
import { useAuth } from '../../context/AuthContext'
import { usePlatform } from '../../context/PlatformContext'
import { defaultSearchState } from '../../lib/market'
import { MobileBottomNav, type MobileTab } from './MobileBottomNav'

export function RootLayout() {
  const { platform } = usePlatform()
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [activeTab, setActiveTab] = useState<MobileTab>('home')

  function handleTab(tab: MobileTab) {
    setActiveTab(tab)
    if (tab === 'home') void navigate({ to: '/' })
    else if (tab === 'search') void navigate({ to: '/recherche', search: defaultSearchState })
    else if (tab === 'favorites') void navigate({ to: '/favoris' })
    else if (tab === 'cart') void navigate({ to: '/panier' })
    else if (tab === 'orders') {
      if (user?.store) void navigate({ to: '/tableau-de-bord', search: { section: 'orders' } })
      else void navigate({ to: '/commandes' })
    } else if (tab === 'profile') {
      void navigate({ to: user ? '/profil' : '/connexion' })
    }
  }

  // L’administration conserve une coque distincte, sans navigation publique client.
  if (location.pathname.startsWith('/admin')) {
    return (
      <div className="min-h-screen bg-slate-950">
        <Outlet />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#fcfcfd] pb-24 md:pb-0">
      {platform.maintenanceMessage && (
        <div className="border-b border-accent-200 bg-accent-50 px-4 py-2.5 text-center text-xs font-semibold text-accent-800">
          {platform.maintenanceMessage}
        </div>
      )}
      <Outlet />
      <MobileBottomNav active={activeTab} onChange={handleTab} />
    </div>
  )
}
