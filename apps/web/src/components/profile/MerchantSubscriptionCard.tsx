import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CalendarClock, CheckCircle2, Clock3, MessageCircle } from 'lucide-react'
import { api, ApiError } from '../../lib/auth'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useToast } from '../ui/Toast'

interface SubscriptionState {
  amount: number
  expiresAt: string | null
  pending: { submittedAt: string } | null
  expired: boolean
}
const WHATSAPP_NUMBER = '22601708323'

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
  async function requestRenewal() {
    setSending(true)
    try {
      await api('/me/subscription/renewal', { method: 'POST' })
      showToast({ tone: 'success', title: 'Demande envoyée', description: 'Votre demande sera validée après vérification du paiement reçu sur WhatsApp.' })
      await load()
    } catch (error) {
      showToast({ tone: 'accent', title: 'Demande impossible', description: error instanceof ApiError ? error.message : 'Réessayez dans un instant.' })
    } finally { setSending(false) }
  }
  const expiry = state?.expiresAt ? new Date(state.expiresAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Non définie'
  const expired = state?.expired ?? false
  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('Bonjour, je souhaite renouveler mon abonnement vendeur 2iE Market à 500 FCFA pour un mois.')}`
  return (
    <Card className={expired ? 'border-rose-200 bg-rose-50 p-5' : 'border-brand-100 p-5'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className={expired ? 'rounded-xl bg-rose-100 p-2.5 text-rose-700' : 'rounded-xl bg-brand-50 p-2.5 text-brand-700'}><CalendarClock className="h-5 w-5" /></div>
          <div><h2 className="text-sm font-extrabold text-ink">Abonnement vendeur</h2><p className="mt-1 text-xs text-ink-muted">Renouvellement mensuel : <strong className="text-ink">500 FCFA</strong></p></div>
        </div>
        {loading ? <span className="text-xs text-ink-muted">Chargement…</span> : <span className={expired ? 'rounded-full bg-rose-100 px-3 py-1 text-[11px] font-bold text-rose-700' : 'rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700'}>{expired ? 'Expiré' : 'Actif'}</span>}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> Échéance : <strong className="text-ink">{expiry}</strong></span>
        {state?.pending && <span className="inline-flex items-center gap-1.5 text-amber-700"><AlertCircle className="h-3.5 w-3.5" /> Demande en cours de vérification</span>}
      </div>
      {state?.pending ? (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Votre demande a été reçue le {new Date(state.pending.submittedAt).toLocaleString('fr-FR')}. Contactez le support WhatsApp si vous n'avez pas encore finalisé le paiement.</div>
      ) : (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <p className="text-xs leading-relaxed text-ink-muted">Pour renouveler, contactez notre équipe WhatsApp et effectuez le paiement de 500 FCFA. Après paiement, revenez ici pour envoyer votre demande de validation.</p>
          <a href={whatsappUrl} target="_blank" rel="noreferrer" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-extrabold text-white transition hover:brightness-95"><MessageCircle className="h-4 w-4" /> Contacter WhatsApp · +226 01 70 83 23</a>
          <Button type="button" fullWidth loading={sending} disabled={loading} onClick={() => void requestRenewal()} iconLeft={<CheckCircle2 className="h-4 w-4" />}>J’ai effectué le paiement — demander validation</Button>
        </div>
      )}
    </Card>
  )
}
