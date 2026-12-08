import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useToast } from '../components/ui/Toast'
import { userErrorMessage } from '../lib/auth'
import { notificationStreamUrl, notificationsApi, type NotificationDto } from '../lib/notifications'
import { useAuth } from './AuthContext'

interface NotificationsContextValue {
  notifications: NotificationDto[]
  unreadCount: number
  loading: boolean
  refresh: () => Promise<void>
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
  notificationPermission: NotificationPermission | 'unsupported'
  pushSupported: boolean
  pushEnabled: boolean
  enablePushNotifications: () => Promise<NotificationPermission | 'unsupported'>
  disablePushNotifications: () => Promise<void>
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null)

function decodeVapidKey(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4)
  const raw = window.atob(padded)
  return Uint8Array.from(raw, (character) => character.charCodeAt(0))
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const { showToast } = useToast()
  const [notifications, setNotifications] = useState<NotificationDto[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported',
  )
  const [pushSupported] = useState(() => typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [showPermissionPrompt, setShowPermissionPrompt] = useState(false)
  const [permissionPromptError, setPermissionPromptError] = useState('')
  const seenIds = useRef(new Set<string>())
  const requestVersion = useRef(0)
  const audioContext = useRef<AudioContext | null>(null)

  useEffect(() => {
    const unlock = () => {
      if (audioContext.current) return
      try {
        const AudioContextCtor = window.AudioContext
        if (!AudioContextCtor) return
        audioContext.current = new AudioContextCtor()
        void audioContext.current.resume()
      } catch { /* Le navigateur peut bloquer le son ; l’alerte visuelle reste active. */ }
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock) }
  }, [])

  const enablePushNotifications = useCallback(async (): Promise<NotificationPermission | 'unsupported'> => {
    if (!pushSupported) {
      setNotificationPermission('unsupported')
      return 'unsupported'
    }
    try {
      const permission = await window.Notification.requestPermission()
      setNotificationPermission(permission)
      if (permission !== 'granted') return permission

      const registration = await navigator.serviceWorker.register('/service-worker.js')
      await navigator.serviceWorker.ready
      const { publicKey } = await notificationsApi.pushPublicKey()
      const existing = await registration.pushManager.getSubscription()
      const subscription = existing ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidKey(publicKey) as BufferSource,
      })
      await notificationsApi.subscribePush(subscription.toJSON())
      setPushEnabled(true)
      return permission
    } catch (error) {
      showToast({
        title: 'Activation des notifications impossible',
        description: userErrorMessage(error, 'Les notifications ne peuvent pas être activées pour le moment. Vérifiez les autorisations de votre navigateur puis réessayez.'),
        tone: 'accent',
      })
      return window.Notification.permission
    }
  }, [pushSupported, showToast])

  const disablePushNotifications = useCallback(async () => {
    if (!pushSupported) return
    const registration = await navigator.serviceWorker.getRegistration('/')
    const subscription = await registration?.pushManager.getSubscription()
    if (subscription) {
      try {
        await notificationsApi.unsubscribePush(subscription.endpoint)
      } finally {
        await subscription.unsubscribe()
      }
    }
    setPushEnabled(false)
  }, [pushSupported])

  useEffect(() => {
    if (!pushSupported || status !== 'authenticated' || notificationPermission !== 'granted') return
    let active = true
    void navigator.serviceWorker.register('/service-worker.js')
      .then((registration) => registration.pushManager.getSubscription())
      .then(async (subscription) => {
        if (!active || !subscription) return
        try {
          await notificationsApi.subscribePush(subscription.toJSON())
          if (active) setPushEnabled(true)
        } catch {
          if (active) setPushEnabled(false)
        }
      })
      .catch(() => { if (active) setPushEnabled(false) })
    return () => { active = false }
  }, [pushSupported, status, notificationPermission])

  useEffect(() => {
    if (status === 'guest') {
      setPushEnabled(false)
      setShowPermissionPrompt(false)
      return
    }
    if (status === 'authenticated' && notificationPermission !== 'granted') {
      // Réaffiche l'invitation à chaque nouvelle ouverture de l'application.
      setShowPermissionPrompt(true)
    } else if (notificationPermission === 'granted') {
      setShowPermissionPrompt(false)
      setPermissionPromptError('')
    }
  }, [status, notificationPermission])

  const playNotificationAlert = useCallback(() => {
    const context = audioContext.current
    if (!context || context.state !== 'running') return
    try {
      const now = context.currentTime
      ;[0, 0.22, 0.44].forEach((offset) => {
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.type = 'sine'
        oscillator.frequency.value = 880
        gain.gain.setValueAtTime(0.0001, now + offset)
        gain.gain.exponentialRampToValueAtTime(0.2, now + offset + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16)
        oscillator.connect(gain); gain.connect(context.destination)
        oscillator.start(now + offset); oscillator.stop(now + offset + 0.17)
      })
    } catch { /* Son facultatif. */ }
  }, [])

  const announceNotification = useCallback((incoming: NotificationDto) => {
    const urgent = incoming.type === 'NEW_ORDER' || incoming.type === 'ORDER_PLACED' || incoming.type === 'ORDER_STATUS'
    playNotificationAlert()
    try {
      if ('vibrate' in navigator) navigator.vibrate(urgent ? [180, 90, 180, 90, 320] : [120, 70, 120])
    } catch { /* Vibration facultative selon l'appareil. */ }
    showToast({
      title: urgent ? `🔔 ${incoming.title.toUpperCase()}` : incoming.title,
      description: incoming.message,
      tone: urgent ? 'urgent' : 'info',
      duration: urgent ? 20000 : 9000,
      href: incoming.href,
      urgent,
    })
  }, [playNotificationAlert, showToast])

  useEffect(() => {
    if (!pushSupported) return
    void navigator.serviceWorker.register('/service-worker.js', { updateViaCache: 'none' }).catch(() => {})
  }, [pushSupported])

  useEffect(() => {
    if (!pushSupported) return
    const refreshPermission = () => setNotificationPermission(window.Notification.permission)
    window.addEventListener('focus', refreshPermission)
    document.addEventListener('visibilitychange', refreshPermission)
    return () => {
      window.removeEventListener('focus', refreshPermission)
      document.removeEventListener('visibilitychange', refreshPermission)
    }
  }, [pushSupported])

  const refresh = useCallback(async () => {
    const version = ++requestVersion.current
    if (status !== 'authenticated') {
      setNotifications([])
      seenIds.current.clear()
      setUnreadCount(0)
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const data = await notificationsApi.list()
      if (version !== requestVersion.current) return
      setNotifications(data.notifications)
      seenIds.current = new Set(data.notifications.map((item) => item.id))
      setUnreadCount(data.unreadCount)

    } catch (error) {
      showToast({ title: 'Notifications indisponibles', description: userErrorMessage(error, 'Impossible de récupérer les notifications. Vérifiez votre connexion puis réessayez.'), tone: 'accent' })
    } finally {
      if (version === requestVersion.current) setLoading(false)
    }
  }, [status, showToast])

  useEffect(() => {
    if (status !== 'authenticated') {
      requestVersion.current += 1
      setNotifications([])
      seenIds.current.clear()
      setUnreadCount(0)
      setLoading(false)
      return
    }
    void refresh()
  }, [status, refresh])

  useEffect(() => {
    if (status !== 'authenticated') return

    const source = new EventSource(notificationStreamUrl(), { withCredentials: true })
    const onNotification = (event: MessageEvent<string>) => {
      try {
        const incoming = JSON.parse(event.data) as NotificationDto
        if (seenIds.current.has(incoming.id)) return
        seenIds.current.add(incoming.id)
        setNotifications((current) => [incoming, ...current].slice(0, 50))
        if (!incoming.read) setUnreadCount((count) => count + 1)
        announceNotification(incoming)
      } catch {
        // Message SSE ignoré s'il est mal formé.
      }
    }
    const onReady = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as { unreadCount?: number }
        if (typeof data.unreadCount === 'number') setUnreadCount(data.unreadCount)
      } catch {
        // Ignore.
      }
    }

    source.addEventListener('notification', onNotification as EventListener)
    source.addEventListener('ready', onReady as EventListener)
    // Relecture périodique : filet de sécurité si le flux SSE est coupé par un proxy.
    const fallback = window.setInterval(() => void refresh(), 90_000)

    return () => {
      source.removeEventListener('notification', onNotification as EventListener)
      source.removeEventListener('ready', onReady as EventListener)
      source.close()
      window.clearInterval(fallback)
    }
  }, [status, refresh, announceNotification])

  const markRead = useCallback(async (id: string) => {
    try {
      const wasUnread = notifications.some((item) => item.id === id && !item.read)
      const { notification } = await notificationsApi.markRead(id)
      setNotifications((current) =>
        current.map((item) => (item.id === id ? notification : item)),
      )
      if (wasUnread && notification.read) setUnreadCount((count) => Math.max(0, count - 1))
    } catch (error) {
      showToast({ title: 'Lecture impossible', description: userErrorMessage(error, 'La notification n’a pas pu être marquée comme lue.'), tone: 'accent' })
    }
  }, [notifications, showToast])

  const markAllRead = useCallback(async () => {
    try {
      await notificationsApi.markAllRead()
      setNotifications((current) => current.map((item) => ({ ...item, read: true, readAt: item.readAt ?? new Date().toISOString() })))
      setUnreadCount(0)
    } catch (error) {
      showToast({ title: 'Mise à jour impossible', description: userErrorMessage(error, 'Les notifications n’ont pas pu être marquées comme lues.'), tone: 'accent' })
    }
  }, [showToast])

  const value = useMemo(
    () => ({ notifications, unreadCount, loading, refresh, markRead, markAllRead, notificationPermission, pushSupported, pushEnabled, enablePushNotifications, disablePushNotifications }),
    [notifications, unreadCount, loading, refresh, markRead, markAllRead, notificationPermission, pushSupported, pushEnabled, enablePushNotifications, disablePushNotifications],
  )

  return (
    <NotificationsContext.Provider value={value}>
      {children}
      {showPermissionPrompt && status === 'authenticated' && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="push-permission-title">
          <div className="w-full max-w-md rounded-[28px] bg-white p-6 text-center shadow-2xl sm:p-8">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-950 text-white">
              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
              </svg>
            </div>
            <h2 id="push-permission-title" className="mt-5 text-2xl font-black tracking-tight text-slate-950">Ne manquez aucune notification</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">Activez les notifications pour recevoir les nouvelles commandes, confirmations de paiement, mises à jour et informations importantes de Studify, même lorsque l’application est en arrière-plan.</p>
            {permissionPromptError ? <p className="mt-4 rounded-xl bg-amber-50 p-3 text-left text-sm font-medium text-amber-900">{permissionPromptError}</p> : null}
            {notificationPermission === 'denied' ? (
              <p className="mt-4 rounded-xl bg-slate-100 p-3 text-left text-sm text-slate-700">Les notifications sont actuellement bloquées par votre navigateur. Ouvrez les paramètres du site Studify dans votre navigateur, autorisez les notifications, puis revenez dans l’application.</p>
            ) : null}
            <div className="mt-6 flex flex-col gap-3">
              {notificationPermission !== 'denied' && pushSupported ? (
                <button type="button" onClick={async () => {
                  setPermissionPromptError('')
                  const permission = await enablePushNotifications()
                  if (permission === 'granted') setShowPermissionPrompt(false)
                  else if (permission === 'denied') setPermissionPromptError('Le navigateur a refusé l’autorisation. Vous pouvez la modifier dans les paramètres du site.')
                  else if (permission === 'unsupported') setPermissionPromptError('Ce navigateur ne prend pas en charge les notifications Push.')
                }} className="w-full rounded-2xl bg-slate-950 px-5 py-4 text-sm font-extrabold text-white transition hover:bg-slate-800">Activer les notifications</button>
              ) : null}
              <button type="button" onClick={() => setShowPermissionPrompt(false)} className="w-full rounded-2xl px-5 py-3 text-sm font-bold text-slate-500 transition hover:bg-slate-100">Plus tard</button>
            </div>
          </div>
        </div>
      )}
    </NotificationsContext.Provider>
  )
}

export function useNotifications() {
  const value = useContext(NotificationsContext)
  if (!value) throw new Error('useNotifications doit être utilisé dans NotificationsProvider')
  return value
}
