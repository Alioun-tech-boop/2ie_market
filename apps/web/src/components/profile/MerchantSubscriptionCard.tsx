import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CalendarDays, CheckCircle2, Clock3, Crown, ExternalLink, ShieldCheck, Store, Zap } from 'lucide-react'
import { api, userErrorMessage } from '../../lib/auth'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useToast } from '../ui/Toast'

type Plan = 'MONTHLY' | 'ANNUAL'
interface SubscriptionState {
  amount: number
  expiresAt: string | null
  pending: { submittedAt: string; checkoutUrl: string | null; amount: number; durationMonths: number } | null
  expired: boolean
}

const PLANS = {
  MONTHLY: { amount: 500, duration: '1 mois', label: 'Mensuel' },
  ANNUAL: { amount: 5500, duration: '12 mois', label: 'Annuel' },
} as const

export function MerchantSubscriptionCard() {
  const { showToast } = useToast()
  const [state, setState] = useState<SubscriptionState | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState<Plan | null>(null)
  const [selectedPlan, setSelectedPlan] = useState<Plan>('ANNUAL')
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try { setState(await api<SubscriptionState>('/me/subscription')) }
    catch (error) {
      if (!silent) showToast({ tone: 'accent', title: 'Abonnement indisponible', description: userErrorMessage(error, 'Les informations de votre abonnement n’ont pas pu être chargées. Vérifiez votre connexion puis réessayez.') })
    }
    finally { if (!silent) setLoading(false) }
  }, [showToast])
  useEffect(() => { void load() }, [load])
  // Synchroniser l'état de l'abonnement avec le webhook SasPay après le retour du checkout.
  useEffect(() => {
    if (!state?.pending) return
    const timer = window.setInterval(() => { void load(true) }, 4000)
    return () => window.clearInterval(timer)
  }, [state?.pending, load])

  async function startPayment(plan: Plan) {
    setSending(plan)
    try {
      const result = await api<{ checkoutUrl: string }>('/me/subscription/renewal', {
        method: 'POST',
        body: JSON.stringify({ plan }),
      })
      window.location.assign(result.checkoutUrl)
    } catch (error) {
      showToast({ tone: 'accent', title: 'Paiement impossible', description: userErrorMessage(error, 'Le paiement de votre abonnement n’a pas pu être lancé. Vérifiez votre abonnement avant de recommencer.') })
      await load()
    } finally { setSending(null) }
  }

  const expiry = state?.expiresAt ? new Date(state.expiresAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Non définie'
  const expired = state?.expired ?? false
  const pendingPlan: Plan | null = state?.pending ? (state.pending.durationMonths === 12 ? 'ANNUAL' : 'MONTHLY') : null
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <div className="text-center">
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-brand-700">Studify · Espace vendeur</p>
        <h2 className="mt-2 text-2xl font-black tracking-tight text-ink sm:text-3xl">Renouvelez votre abonnement</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">Choisissez la formule qui convient à votre activité et continuez à développer votre boutique sur Studify.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className={`relative flex flex-col overflow-hidden p-5 transition ${selectedPlan === 'MONTHLY' ? 'border-2 border-brand-600 shadow-md' : 'border border-line'}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-700"><CalendarDays className="h-5 w-5" /></div>
            {selectedPlan === 'MONTHLY' && <span className="rounded-full bg-brand-50 px-3 py-1 text-[10px] font-extrabold text-brand-700">Sélectionné</span>}
          </div>
          <h3 className="mt-4 text-lg font-black text-ink">Abonnement mensuel</h3>
          <p className="mt-1 text-xs text-ink-muted">Souplesse et renouvellement chaque mois</p>
          <div className="mt-5 flex items-end gap-2">
            <span className="text-3xl font-black tracking-tight text-ink">500</span>
            <span className="pb-1 text-sm font-bold text-ink">FCFA</span>
            <span className="pb-1 text-xs text-ink-muted">/ mois</span>
          </div>
          <ul className="my-5 flex-1 space-y-3 border-t border-line pt-4 text-xs font-semibold text-ink">
            <li className="flex items-center gap-2"><Store className="h-4 w-4 text-brand-700" /> Boutique en ligne Studify</li>
            <li className="flex items-center gap-2"><Zap className="h-4 w-4 text-brand-700" /> Gestion des annonces</li>
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand-700" /> Fonctionnalités vendeur</li>
            <li className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-brand-700" /> Accès pendant 1 mois</li>
          </ul>
          <Button type="button" fullWidth variant={selectedPlan === 'MONTHLY' ? 'primary' : 'outline'} disabled={Boolean(state?.pending) || loading || Boolean(sending)} onClick={() => setSelectedPlan('MONTHLY')}>
            Choisir mensuel
          </Button>
        </Card>

        <Card className={`relative flex flex-col overflow-hidden p-5 transition ${selectedPlan === 'ANNUAL' ? 'border-2 border-brand-600 shadow-md' : 'border border-line'}`}>
          <div className="absolute right-0 top-0 rounded-bl-xl bg-brand-700 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-white">Économique</div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-100 text-brand-700"><Crown className="h-5 w-5" /></div>
            {selectedPlan === 'ANNUAL' && <span className="rounded-full bg-brand-50 px-3 py-1 text-[10px] font-extrabold text-brand-700">Sélectionné</span>}
          </div>
          <h3 className="mt-4 text-lg font-black text-ink">Abonnement annuel</h3>
          <p className="mt-1 text-xs text-ink-muted">Une année complète pour votre activité</p>
          <div className="mt-5 flex items-end gap-2">
            <span className="text-3xl font-black tracking-tight text-ink">5 500</span>
            <span className="pb-1 text-sm font-bold text-ink">FCFA</span>
            <span className="pb-1 text-xs text-ink-muted">/ 12 mois</span>
          </div>
          <p className="mt-1 text-[11px] font-bold text-emerald-700">Environ 458 FCFA par mois</p>
          <ul className="my-5 flex-1 space-y-3 border-t border-line pt-4 text-xs font-semibold text-ink">
            <li className="flex items-center gap-2"><Store className="h-4 w-4 text-brand-700" /> Boutique en ligne Studify</li>
            <li className="flex items-center gap-2"><Zap className="h-4 w-4 text-brand-700" /> Gestion des annonces</li>
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand-700" /> Fonctionnalités vendeur</li>
            <li className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-brand-700" /> Accès pendant 12 mois</li>
          </ul>
          <Button type="button" fullWidth variant={selectedPlan === 'ANNUAL' ? 'primary' : 'outline'} disabled={Boolean(state?.pending) || loading || Boolean(sending)} onClick={() => setSelectedPlan('ANNUAL')}>
            Choisir annuel
          </Button>
        </Card>
      </div>

      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="inline-flex items-center gap-2 text-ink-muted"><Clock3 className="h-4 w-4" /> Échéance actuelle : <strong className="text-ink">{expiry}</strong></span>
          {loading ? <span className="text-ink-muted">Chargement…</span> : <span className={expired ? 'rounded-full bg-rose-50 px-3 py-1.5 font-extrabold text-rose-700' : 'rounded-full bg-emerald-50 px-3 py-1.5 font-extrabold text-emerald-700'}>{expired ? 'Abonnement expiré' : 'Abonnement actif'}</span>}
        </div>
        {state?.pending ? (
          <div className="space-y-3">
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              Paiement {pendingPlan === 'ANNUAL' ? 'annuel' : 'mensuel'} de {state.pending.amount.toLocaleString('fr-FR')} FCFA initié le {new Date(state.pending.submittedAt).toLocaleString('fr-FR')}. Votre abonnement sera prolongé après confirmation de SasPay.
            </p>
            {state.pending.checkoutUrl && <a href={state.pending.checkoutUrl} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3.5 text-sm font-extrabold text-white transition hover:bg-brand-800" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Reprendre le paiement</a>}
          </div>
        ) : (
          <>
            <Button type="button" fullWidth loading={Boolean(sending)} disabled={loading || Boolean(sending)} onClick={() => void startPayment(selectedPlan)} iconLeft={<CheckCircle2 className="h-4 w-4" />}>
              Renouveler avec l’offre {PLANS[selectedPlan].label.toLowerCase()} · {PLANS[selectedPlan].amount.toLocaleString('fr-FR')} FCFA
            </Button>
            <p className="text-center text-[11px] leading-relaxed text-ink-muted">Paiement sécurisé via SasPay. La durée choisie est ajoutée à votre abonnement uniquement après confirmation du paiement.</p>
          </>
        )}
      </Card>
    </div>
  )
}
