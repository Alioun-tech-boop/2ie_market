import {
  Archive,
  AlertTriangle,
  Bell,
  CalendarClock,
  CreditCard,
  CheckCheck,
  CheckCircle2,
  BellRing,
  Clock3,
  ShoppingBag,
  Volume2,
  type LucideIcon,
} from 'lucide-react'
import { useNotifications } from '../../context/NotificationsContext'
import { useAuth } from '../../context/AuthContext'
import { useState } from 'react'
import type { NotificationDto, NotificationType } from '../../lib/notifications'
import { EmptyState } from '../ui/EmptyState'
import { Skeleton } from '../ui/Skeleton'

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

const icons: Record<NotificationType, LucideIcon> = {
  ORDER_PLACED: ShoppingBag,
  NEW_ORDER: Bell,
  ORDER_STATUS: CheckCircle2,
  LISTING_ARCHIVED: Archive,
  SUBSCRIPTION_REMINDER: CalendarClock,
  SUBSCRIPTION_EXPIRED: AlertTriangle,
  SUBSCRIPTION_PAYMENT_SUBMITTED: CreditCard,
  SUBSCRIPTION_PAYMENT_APPROVED: CheckCircle2,
  SUBSCRIPTION_PAYMENT_REJECTED: AlertTriangle,
}

function NotificationRow({ item }: { item: NotificationDto }) {
  const { markRead } = useNotifications()
  const Icon = icons[item.type]

  return (
    <a
      href={item.href}
      onClick={() => {
        if (!item.read) void markRead(item.id)
      }}
      className={`flex gap-3 rounded-2xl border p-4 transition-colors ${
        item.read
          ? 'border-line bg-white hover:bg-brand-50/50'
          : 'border-brand-300 bg-brand-50 shadow-sm ring-1 ring-brand-100 hover:bg-brand-100'
      }`}
    >
      <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700 ring-1 ring-inset ring-brand-100">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-base font-extrabold text-ink">{item.title}</span>
          {!item.read && <span className="h-2 w-2 rounded-full bg-accent-500" aria-label="Non lue" />}
        </span>
        <span className="mt-1 block text-sm leading-relaxed text-ink-muted">{item.message}</span>
        <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-ink-soft">
          <Clock3 className="h-3 w-3" aria-hidden="true" />
          {dateFormatter.format(new Date(item.createdAt))}
        </span>
      </span>
    </a>
  )
}

export function NotificationsPanel({ limit = 8 }: { limit?: number }) {
  const { notifications, unreadCount, loading, markAllRead, notificationPermission, requestNotificationPermission, pushSupported, pushEnabled, enablePushNotifications, disablePushNotifications } = useNotifications()
  const { status } = useAuth()
  const [permissionBusy, setPermissionBusy] = useState(false)
  const visible = notifications.slice(0, limit)

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-card">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink">Notifications</h2>
          <p className="mt-1 text-xs text-ink-muted">
            {unreadCount > 0 ? `${unreadCount} non lue${unreadCount > 1 ? 's' : ''}` : 'Tout est à jour'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
            <button type="button" onClick={() => void requestNotificationPermission()} className="inline-flex items-center gap-1.5 rounded-xl border border-accent-200 bg-accent-50 px-3 py-2 text-xs font-extrabold text-accent-800 hover:bg-accent-100">
              <BellRing className="h-4 w-4" /> Activer les alertes
            </button>
          )}
          {notificationPermission === 'granted' && <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Alertes système actives</span>}
          {unreadCount > 0 && (
            <button type="button" onClick={() => void markAllRead()} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">
              <CheckCheck className="h-4 w-4" aria-hidden="true" /> Tout marquer
            </button>
          )}
        </div>
      </header>

      {status === 'authenticated' && pushSupported && !pushEnabled && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-brand-50 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-ink">Activer les notifications Push</p>
            <p className="text-[10px] text-ink-muted">Recevoir les alertes même lorsque Studify est fermé.</p>
          </div>
          <button type="button" disabled={permissionBusy || notificationPermission === 'denied'} onClick={async () => {
            setPermissionBusy(true)
            try { await enablePushNotifications() } finally { setPermissionBusy(false) }
          }} className="shrink-0 rounded-lg bg-brand-700 px-3 py-2 text-[10px] font-extrabold text-white disabled:opacity-50">
            {permissionBusy ? '…' : notificationPermission === 'denied' ? 'Bloquées' : 'Activer'}
          </button>
        </div>
      )}
      {pushEnabled && (
        <div className="mb-3 flex items-center justify-between gap-3 text-[10px] font-semibold text-emerald-700">
          <span className="flex items-center gap-2"><Volume2 className="h-3.5 w-3.5" /> Notifications Push activées sur cet appareil</span>
          <button type="button" onClick={() => void disablePushNotifications()} className="rounded-lg px-2 py-1 text-ink-muted hover:bg-canvas">Désactiver</button>
        </div>
      )}
      {!pushSupported && (
        <p className="mb-3 text-[10px] text-ink-muted">Les notifications Push nécessitent un navigateur compatible et une connexion HTTPS.</p>
      )}

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Aucune notification"
          description="Les nouvelles commandes et les changements de statut apparaîtront ici."
        />
      ) : (
        <div className="space-y-2">
          {visible.map((item) => (
            <NotificationRow key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  )
}
