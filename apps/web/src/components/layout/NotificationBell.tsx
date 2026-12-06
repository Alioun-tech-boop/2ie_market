import { useEffect, useState } from 'react'
import { Bell, CheckCheck, Volume2 } from 'lucide-react'
import { useNotifications } from '../../context/NotificationsContext'
import { useAuth } from '../../context/AuthContext'

export function NotificationBell() {
  const { status } = useAuth()
  const {
    notifications, unreadCount, loading, markRead, markAllRead,
    notificationPermission, pushSupported, pushEnabled,
    enablePushNotifications, disablePushNotifications,
  } = useNotifications()
  const [open, setOpen] = useState(false)
  const [permissionBusy, setPermissionBusy] = useState(false)

  // À la première ouverture après connexion, expose immédiatement l'action
  // d'activation. La demande système réelle reste déclenchée par le clic.
  useEffect(() => {
    if (status === 'authenticated' && pushSupported && notificationPermission === 'default') {
      setOpen(true)
    }
  }, [status, pushSupported, notificationPermission])

  if (status !== 'authenticated') return null

  async function activatePush() {
    setPermissionBusy(true)
    try {
      await enablePushNotifications()
    } finally {
      setPermissionBusy(false)
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications, ${unreadCount} non lue(s)`}
        aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink-muted transition hover:border-brand-300 hover:text-brand-700 lg:border-transparent lg:bg-transparent"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white ring-2 ring-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <button type="button" aria-label="Fermer les notifications" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <section className="absolute right-0 top-full z-50 mt-2 flex max-h-[min(34rem,calc(100dvh-6rem))] w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-lift" aria-label="Centre de notifications">
            <header className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h2 className="text-sm font-extrabold text-ink">Notifications</h2>
                <p className="text-[11px] text-ink-muted">{unreadCount} non lue(s)</p>
              </div>
              <button type="button" onClick={() => void markAllRead()} disabled={unreadCount === 0} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-40">
                <CheckCheck className="h-3.5 w-3.5" /> Tout lire
              </button>
            </header>

            {pushSupported && !pushEnabled && (
              <div className="flex items-center justify-between gap-3 border-b border-line bg-brand-50/70 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink">Notifications en arrière-plan</p>
                  <p className="text-[10px] text-ink-muted">Recevoir les alertes même lorsque Studify est fermé.</p>
                </div>
                <button type="button" onClick={() => void activatePush()} disabled={permissionBusy || notificationPermission === 'denied'} className="shrink-0 rounded-lg bg-brand-700 px-3 py-2 text-[10px] font-extrabold text-white disabled:opacity-50">
                  {permissionBusy ? '…' : notificationPermission === 'denied' ? 'Bloquées' : 'Activer'}
                </button>
              </div>
            )}
            {pushEnabled && (
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2 text-[10px] font-semibold text-emerald-700">
                <span className="flex items-center gap-2"><Volume2 className="h-3.5 w-3.5" /> Push activé sur cet appareil</span>
                <button type="button" onClick={() => void disablePushNotifications()} className="rounded-lg px-2 py-1 text-ink-muted hover:bg-canvas">Désactiver</button>
              </div>
            )}
            {!pushSupported && (
              <p className="border-b border-line px-4 py-3 text-[11px] text-ink-muted">Les notifications système nécessitent HTTPS et une autorisation de votre navigateur. Studify conservera ce choix.</p>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto">
              {loading && notifications.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-ink-muted">Chargement…</p>
              ) : notifications.length === 0 ? (
                <p className="px-4 py-10 text-center text-xs text-ink-muted">Aucune notification pour le moment.</p>
              ) : notifications.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={() => { if (!item.read) void markRead(item.id); setOpen(false) }}
                  className={`block border-b border-line/70 px-4 py-3 transition hover:bg-brand-50/60 ${item.read ? 'bg-white' : 'bg-brand-50/40'}`}
                >
                  <div className="flex items-start gap-2">
                    {!item.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-ink">{item.title}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{item.message}</p>
                      <p className="mt-1.5 text-[10px] text-ink-soft">{new Date(item.createdAt).toLocaleString('fr-FR')}</p>
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
