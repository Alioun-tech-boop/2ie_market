import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CalendarClock, CheckCircle2, Clock3, ExternalLink } from 'lucide-react'
import { api, ApiError } from '../../lib/auth'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useToast } from '../ui/Toast'

interface SubscriptionState {
  amount: number
  expiresAt: string | null
  pending: { submittedAt: string; checkoutUrl: string | null } | null
  expired: boolean
}

export function MerchantSubscriptionCard() {
  const { showToast } = useToast()
  const [state, setState] = useState<SubscriptionState | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const load = useCallback(async () => {
    setLoading(true)
    try { setState(await api<SubscriptionState>('/me/subscription')) }
    catch (error) { showToast({ tone: 'accent', title: 'Abonnement indisponible', description: error instanceof ApiError ? error.message : 'Réessayez plus tard.' }) }
    finally { setLoading(false) }
  }, [showToast])
  useEffect(() => { void load() }, [load])

  async function startPayment() {
    setSending(true)
    try {
      const result = await api<{ checkoutUrl: string }>('/me/subscription/renewal', { method: 'POST' })
      window.location.assign(result.checkoutUrl)
    } catch (error) {
      showToast({ tone: 'accent', title: 'Paiement impossible', description: error instanceof ApiError ? error.message : 'Réessayez dans un instant.' })
      await load()
    } finally { setSending(false) }
  }

  const expiry = state?.expiresAt ? new Date(state.expiresAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Non définie'
  const expired = state?.expired ?? false
  return (
    <Card className={expired ? 'border-rose-200 bg-rose-50 p-5' : 'border-brand-100 p-5'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className={expired ? 'rounded-xl bg-rose-100 p-2.5 text-rose-700' : 'rounded-xl bg-brand-50 p-2.5 text-brand-700'}><CalendarClock className="h-5 w-5" /></div>
          <div><h2 className="text-sm font-extrabold text-ink">Abonnement vendeur</h2><p className="mt-1 text-xs text-ink-muted">Renouvellement mensuel : <strong className="text-ink">{state?.amount ?? 500} FCFA</strong></p></div>
        </div>
        {loading ? <span className="text-xs text-ink-muted">Chargement…</span> : <span className={expired ? 'rounded-full bg-rose-100 px-3 py-1 text-[11px] font-bold text-rose-700' : 'rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700'}>{expired ? 'Expiré' : 'Actif'}</span>}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> Échéance : <strong className="text-ink">{expiry}</strong></span>
        {state?.pending && <span className="inline-flex items-center gap-1.5 text-amber-700"><AlertCircle className="h-3.5 w-3.5" /> Paiement en attente</span>}
      </div>
      {state?.pending ? (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">Une session de renouvellement a été créée le {new Date(state.pending.submittedAt).toLocaleString('fr-FR')}. L’abonnement sera prolongé automatiquement après confirmation du paiement par SasPay.</p>
          {state.pending.checkoutUrl && <a href={state.pending.checkoutUrl} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3 text-sm font-extrabold text-white" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Reprendre le paiement</a>}
        </div>
      ) : (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <p className="text-xs leading-relaxed text-ink-muted">Payez votre renouvellement sécurisé de 500 FCFA via SasPay. La date d’échéance sera prolongée automatiquement dès confirmation du paiement.</p>
          <Button type="button" fullWidth loading={sending} disabled={loading} onClick={() => void startPayment()} iconLeft={<CheckCircle2 className="h-4 w-4" />}>Payer 500 FCFA</Button>
        </div>
      )}
    </Card>
  )
}
