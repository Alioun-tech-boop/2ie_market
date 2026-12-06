import {
  CheckCircle2,
  Info,
  Sparkles,
  BellRing,
  ArrowUpRight,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

type ToastTone = 'success' | 'info' | 'accent' | 'urgent'

interface ToastMessage {
  id: number
  title: string
  description?: string
  tone: ToastTone
  href?: string
  urgent?: boolean
}

type ToastInput = Omit<ToastMessage, 'id'> & { duration?: number }

const ToastContext = createContext<{ showToast: (message: ToastInput) => void } | null>(null)

const tones: Record<ToastTone, { icon: LucideIcon; wrap: string; iconWrap: string }> = {
  success: {
    icon: CheckCircle2,
    wrap: 'text-emerald-700',
    iconWrap: 'bg-emerald-50 text-emerald-600',
  },
  info: {
    icon: Info,
    wrap: 'text-brand-800',
    iconWrap: 'bg-brand-50 text-brand-600',
  },
  accent: {
    icon: Sparkles,
    wrap: 'text-accent-700',
    iconWrap: 'bg-accent-50 text-accent-600',
  },
  urgent: { icon: BellRing, wrap: 'text-white', iconWrap: 'bg-white/15 text-white' },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const timers = useRef<number[]>([])

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const showToast = useCallback(
    (message: ToastInput) => {
      const id = Date.now() + Math.random()
      setToasts((current) => [...current, { ...message, id }])
      timers.current.push(window.setTimeout(() => dismiss(id), message.duration ?? 3800))
    },
    [dismiss],
  )

  useEffect(() => {
    const activeTimers = timers.current
    return () => activeTimers.forEach((timer) => window.clearTimeout(timer))
  }, [])

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-3 top-3 z-[90] flex flex-col gap-3 sm:inset-x-auto sm:right-6 sm:top-6 sm:w-[420px]"
        aria-live="assertive"
        aria-atomic="false"
      >
        {toasts.map((toast) => {
          const tone = tones[toast.tone]
          const Icon = tone.icon
          return (
            <div
              key={toast.id}
              role={toast.urgent ? "alert" : "status"}
              className={toast.urgent ? "pointer-events-auto flex animate-toast-in items-start gap-3 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-slate-950 to-slate-800 p-4 text-white shadow-2xl ring-4 ring-amber-400/25 sm:p-5" : "pointer-events-auto flex animate-toast-in items-start gap-3 rounded-2xl border border-line bg-white p-4 shadow-lift"}
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tone.iconWrap} ${toast.urgent ? "animate-pulse" : ""}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-base font-extrabold tracking-wide ${tone.wrap}`}>{toast.title}</p>
                {toast.description && (
                  <p className={`mt-1 text-base leading-relaxed ${toast.urgent ? "text-white/90" : "text-ink-muted"}`}>{toast.description}</p>
                )}
              </div>
              {toast.href && <a href={toast.href} onClick={() => dismiss(toast.id)} className={`inline-flex shrink-0 items-center gap-1 self-end rounded-xl px-3 py-2 text-sm font-extrabold ${toast.urgent ? "bg-white text-slate-950 hover:bg-amber-100" : "bg-brand-50 text-brand-800"}`}>Ouvrir <ArrowUpRight className="h-3.5 w-3.5" /></a>}
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className={`rounded-lg p-1 transition-colors ${toast.urgent ? "text-white/70 hover:bg-white/10 hover:text-white" : "text-ink-soft hover:bg-brand-50 hover:text-brand-700"}`}
                aria-label="Fermer la notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast doit être utilisé dans un ToastProvider')
  return context
}
