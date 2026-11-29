import { useEffect, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useAuth } from '../../context/AuthContext'
import type { Role } from '../../lib/auth'

/** Garde côté interface. L'autorisation réelle est revérifiée côté API à chaque requête. */
export function RequireAuth({
  roles,
  children,
}: {
  roles?: Role[]
  children: ReactNode
}) {
  const { status, user } = useAuth()
  const navigate = useNavigate()

  // L'approbation du magasin ne concerne que les espaces réservés aux commerçants.
  // Les pages communes (favoris, panier, commandes) restent accessibles à tous les rôles.
  const merchantOnly = Boolean(roles?.length === 1 && roles[0] === 'MERCHANT')

  useEffect(() => {
    if (status === 'guest') void navigate({ to: '/connexion' })
    else if (status === 'authenticated' && user && roles && !roles.includes(user.role)) {
      void navigate({ to: '/profil' })
    } else if (
      status === 'authenticated' &&
      user &&
      merchantOnly &&
      user.store?.approvalStatus !== 'APPROVED'
    ) {
      void navigate({ to: '/profil' })
    }
  }, [status, user, roles, merchantOnly, navigate])

  if (status === 'loading') {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-100 border-t-brand-700" aria-label="Chargement" />
      </main>
    )
  }
  if (!user) return null
  if (roles && !roles.includes(user.role)) return null
  if (merchantOnly && user.store?.approvalStatus !== 'APPROVED') return null
  return <>{children}</>
}
