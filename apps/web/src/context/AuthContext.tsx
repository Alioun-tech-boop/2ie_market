import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  authApi,
  type LoginPayload,
  type RegisterPayload,
  type Role,
  type SelfUser,
} from '../lib/auth'
import { notificationsApi } from '../lib/notifications'

type AuthStatus = 'loading' | 'authenticated' | 'guest'
export type ActiveSpace = 'CLIENT' | 'MERCHANT'

interface AuthContextValue {
  user: SelfUser | null
  status: AuthStatus
  activeSpace: ActiveSpace
  switchSpace: (space: ActiveSpace) => void
  login: (payload: LoginPayload) => Promise<SelfUser>
  register: (payload: RegisterPayload) => Promise<{ email: string; verificationEmailPending?: boolean }>
  verifyEmail: (payload: { email: string; code: string }) => Promise<SelfUser>
  logout: () => Promise<void>
  refresh: () => Promise<void>
  updateProfile: (payload: Parameters<typeof authApi.updateProfile>[0]) => Promise<SelfUser>
  updateLocation: (payload: Parameters<typeof authApi.updateLocation>[0]) => Promise<SelfUser>
  updateStore: (payload: Parameters<typeof authApi.updateStore>[0]) => Promise<SelfUser>
  uploadPhoto: (file: File, kind: 'profile' | 'logo' | 'cover') => Promise<SelfUser>
  hasRole: (...roles: Role[]) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SelfUser | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [activeSpace, setActiveSpace] = useState<ActiveSpace>('CLIENT')

  const apply = useCallback((next: SelfUser) => {
    const saved = window.localStorage.getItem(`studify-active-space:${next.id}`)
    const nextSpace: ActiveSpace = next.role === 'MERCHANT' && saved === 'CLIENT' ? 'CLIENT' : next.role === 'MERCHANT' ? 'MERCHANT' : 'CLIENT'
    setActiveSpace(nextSpace)
    window.localStorage.setItem('studify-active-space', nextSpace)
    setUser(next)
    setStatus('authenticated')
  }, [])

  const refresh = useCallback(async () => {
    const { user: next } = await authApi.refresh()
    apply(next)
  }, [apply])

  const switchSpace = useCallback((space: ActiveSpace) => {
    if (!user) return
    if (space === 'MERCHANT' && (user.role !== 'MERCHANT' || user.store?.approvalStatus !== 'APPROVED')) return
    setActiveSpace(space)
    window.localStorage.setItem(`studify-active-space:${user.id}`, space)
    window.localStorage.setItem('studify-active-space', space)
  }, [user])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const { user: current } = await authApi.session()
        if (!active) return
        if (current) apply(current)
        else setStatus('guest')
      } catch {
        if (active) setStatus('guest')
      }
    })()
    return () => {
      active = false
    }
  }, [apply])

  const login = useCallback(
    async (payload: LoginPayload) => {
      const { user: next } = await authApi.login(payload)
      apply(next)
      return next
    },
    [apply],
  )

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const result = await authApi.register(payload)
      return { email: result.email, verificationEmailPending: result.verificationEmailPending }
    },
    [apply],
  )

  const verifyEmail = useCallback(
    async (payload: { email: string; code: string }) => {
      const { user: next } = await authApi.verifyEmail(payload)
      apply(next)
      return next
    },
    [apply],
  )

  const logout = useCallback(async () => {
    // Retire l'association serveur de cet appareil avant de fermer la session.
    // L'abonnement local reste disponible pour le prochain compte connecté sur cet appareil.
    try {
      const registration = await navigator.serviceWorker?.getRegistration('/')
      const subscription = await registration?.pushManager.getSubscription()
      if (subscription) await notificationsApi.unsubscribePush(subscription.endpoint)
    } catch {
      // Une indisponibilité réseau ne doit pas empêcher la déconnexion.
    }
    try {
      await authApi.logout()
    } catch {
      // Ferme aussi la session locale si l'API est momentanément indisponible.
    } finally {
      setUser(null)
      setStatus('guest')
      setActiveSpace('CLIENT')
      window.localStorage.setItem('studify-active-space', 'CLIENT')
    }
  }, [])

  const updateProfile = useCallback(
    async (payload: Parameters<typeof authApi.updateProfile>[0]) => {
      const { user: next } = await authApi.updateProfile(payload)
      apply(next)
      return next
    },
    [apply],
  )

  const updateLocation = useCallback(
    async (payload: Parameters<typeof authApi.updateLocation>[0]) => {
      const { user: next } = await authApi.updateLocation(payload)
      apply(next)
      return next
    },
    [apply],
  )

  const updateStore = useCallback(
    async (payload: Parameters<typeof authApi.updateStore>[0]) => {
      const { user: next } = await authApi.updateStore(payload)
      apply(next)
      return next
    },
    [apply],
  )

  const uploadPhoto = useCallback(
    async (file: File, kind: 'profile' | 'logo' | 'cover') => {
      const { user: next } = await authApi.uploadPhoto(file, kind)
      apply(next)
      return next
    },
    [apply],
  )

  const hasRole = useCallback((...roles: Role[]) => Boolean(user && roles.includes(user.role)), [user])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      activeSpace,
      switchSpace,
      login,
      register,
      verifyEmail,
      logout,
      refresh,
      updateProfile,
      updateLocation,
      updateStore,
      uploadPhoto,
      hasRole,
    }),
    [user, status, activeSpace, switchSpace, login, register, verifyEmail, logout, refresh, updateProfile, updateLocation, updateStore, uploadPhoto, hasRole],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth doit être utilisé dans un AuthProvider')
  return context
}
