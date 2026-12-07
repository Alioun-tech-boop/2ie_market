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
  const seenIds = useRef(new Set<string>())
  const requestVersion = useRef(0)
  const autoPermissionRequested = useRef(false)
  const initialUnreadAnnounced = useRef(false)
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
      .then(async (registration) => {
        await navigator.serviceWorker.ready
        let subscription = await registration.pushManager.getSubscription()
        if (!subscription) {
          const { publicKey } = await notificationsApi.pushPublicKey()
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: decodeVapidKey(publicKey) as BufferSource,
          })
        }
        if (!active) return
        await notificationsApi.subscribePush(subscription.toJSON())
        if (active) setPushEnabled(true)
      })
      .catch(() => { if (active) setPushEnabled(false) })
    return () => { active = false }
  }, [pushSupported, status, notificationPermission])

  // On conserve l'autorisation du navigateur, mais on coupe la souscription
  // du compte précédent à la déconnexion pour éviter les notifications privées hors session.
  useEffect(() => {
    if (status !== 'guest' || !pushSupported) return
    void navigator.serviceWorker.getRegistration('/')
      .then((registration) => registration?.pushManager.getSubscription())
      .then((subscription) => subscription?.unsubscribe())
      .catch(() => {})
    setPushEnabled(false)
  }, [status, pushSupported])

  // Demande automatiquement l'autorisation Push à l'ouverture pour un utilisateur connecté.
  // Certains navigateurs mobiles exigent un geste utilisateur : le bouton d'activation reste disponible.
  useEffect(() => {
    if (status !== 'authenticated' || notificationPermission !== 'default' || autoPermissionRequested.current) return
    autoPermissionRequested.current = true
    void enablePushNotifications()
  }, [status, notificationPermission, enablePushNotifications])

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
      if (!initialUnreadAnnounced.current) {
        initialUnreadAnnounced.current = true
        const recentUnread = data.notifications
          .filter((item) => !item.read && Date.now() - new Date(item.createdAt).getTime() < 24 * 60 * 60 * 1000)
          .slice(0, 2)
        for (const item of recentUnread.reverse()) {
          showToast({ title: item.title, description: item.message, tone: 'info', duration: 6500 })
        }
      }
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
        playNotificationAlert()

        if (incoming.type === 'NEW_ORDER') {
          showToast({ title: `🔔 NOUVELLE COMMANDE · ${incoming.title}`, description: incoming.message, tone: 'success', duration: 7000 })
        } else if (incoming.type !== 'ORDER_PLACED') {
          showToast({ title: incoming.title, description: incoming.message, tone: 'info' })
        }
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
  }, [status, refresh, showToast, playNotificationAlert])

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

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

export function useNotifications() {
  const value = useContext(NotificationsContext)
  if (!value) throw new Error('useNotifications doit être utilisé dans NotificationsProvider')
  return value
}
