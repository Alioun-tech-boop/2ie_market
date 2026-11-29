import { useEffect, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useAuth } from '../../context/AuthContext'

/** Empêche un utilisateur déjà connecté d'accéder aux écrans de connexion/inscription. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { status, user } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (status !== 'authenticated' || !user) return
    if (user.role === 'ADMIN') void navigate({ to: '/admin', replace: true })
    else if (user.role === 'MERCHANT' && user.store?.approvalStatus === 'APPROVED') {
      void navigate({ to: '/tableau-de-bord', search: { section: 'orders' }, replace: true })
    } else if (user.role === 'MERCHANT') void navigate({ to: '/profil', replace: true })
    else void navigate({ to: '/', replace: true })
  }, [status, user, navigate])

  if (status === 'loading' || status === 'authenticated') {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-100 border-t-brand-700" aria-label="Chargement" />
      </main>
    )
  }

  return <>{children}</>
}
