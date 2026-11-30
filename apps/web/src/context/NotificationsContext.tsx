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
  requestNotificationPermission: () => Promise<void>
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null)

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const { showToast } = useToast()
  const [notifications, setNotifications] = useState<NotificationDto[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const seenIds = useRef(new Set<string>())
  const requestVersion = useRef(0)
  const audioContext = useRef<AudioContext | null>(null)
  const initialized = useRef(false)
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() => typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported')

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

  const playOrderAlert = useCallback(() => {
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
    playOrderAlert()
    try { if ('vibrate' in navigator) navigator.vibrate(urgent ? [180, 90, 180, 90, 320] : [120, 70, 120]) } catch { /* Vibration facultative. */ }
    showToast({
      title: urgent ? '🔔 ' + incoming.title.toUpperCase() : incoming.title,
      description: incoming.message,
      tone: urgent ? 'urgent' : 'info',
      duration: urgent ? 20000 : 9000,
      href: incoming.href,
      urgent,
    })
    try {
      if ('Notification' in window && window.Notification.permission === 'granted') {
        const browserAlert = new window.Notification(incoming.title, { body: incoming.message, tag: '2ie-market-' + incoming.id, requireInteraction: urgent })
        browserAlert.onclick = () => {
          window.focus()
          window.location.assign(incoming.href)
          browserAlert.close()
        }
      }
    } catch { /* Dépend des autorisations de l'appareil. */ }
  }, [playOrderAlert, showToast])

  const requestNotificationPermission = useCallback(async () => {
    if (!('Notification' in window)) { setNotificationPermission('unsupported'); return }
    try {
      const permission = await window.Notification.requestPermission()
      setNotificationPermission(permission)
      if (permission === 'granted') showToast({ title: 'Alertes activées', description: 'Les alertes système de 2iE Market sont autorisées sur cet appareil.', tone: 'success' })
    } catch { setNotificationPermission(window.Notification.permission) }
  }, [showToast])

  const refresh = useCallback(async () => {
    const version = ++requestVersion.current
    if (status !== 'authenticated') {
      setNotifications([])
      seenIds.current.clear()
      initialized.current = false
      setUnreadCount(0)
      setLoading(false)
      return
    }
    if (!initialized.current) setLoading(true)
    try {
      const data = await notificationsApi.list()
      if (version !== requestVersion.current) return
      if (initialized.current) {
        data.notifications.filter((item) => !seenIds.current.has(item.id)).reverse().forEach(announceNotification)
      }
      setNotifications(data.notifications)
      seenIds.current = new Set(data.notifications.map((item) => item.id))
      initialized.current = true
      setUnreadCount(data.unreadCount)
    } catch {
      // Une perte réseau ne doit jamais casser la navigation.
    } finally {
      if (version === requestVersion.current) setLoading(false)
    }
  }, [status, announceNotification])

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
    const fallback = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh() }, 15_000)
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      source.removeEventListener('notification', onNotification as EventListener)
      source.removeEventListener('ready', onReady as EventListener)
      source.close()
      window.clearInterval(fallback)
      document.removeEventListener('visibilitychange', onVisible)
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
    } catch {
      // Le badge reste inchangé en cas d'échec.
    }
  }, [notifications])

  const markAllRead = useCallback(async () => {
    try {
      await notificationsApi.markAllRead()
      setNotifications((current) => current.map((item) => ({ ...item, read: true, readAt: item.readAt ?? new Date().toISOString() })))
      setUnreadCount(0)
    } catch {
      // Le badge reste inchangé en cas d'échec.
    }
  }, [])

  const value = useMemo(
    () => ({ notifications, unreadCount, loading, refresh, markRead, markAllRead, notificationPermission, requestNotificationPermission }),
    [notifications, unreadCount, loading, refresh, markRead, markAllRead, notificationPermission, requestNotificationPermission],
  )

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

export function useNotifications() {
  const value = useContext(NotificationsContext)
  if (!value) throw new Error('useNotifications doit être utilisé dans NotificationsProvider')
  return value
}
