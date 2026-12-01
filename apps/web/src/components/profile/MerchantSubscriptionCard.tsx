import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CalendarDays, CheckCircle2, Clock3, Crown, ExternalLink, ShieldCheck, Store, Zap } from 'lucide-react'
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

const ANNUAL_PRICE = 5500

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
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <div className="text-center">
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-brand-700">Studify · Espace vendeur</p>
        <h2 className="mt-2 text-2xl font-black tracking-tight text-ink sm:text-3xl">Renouvelez votre abonnement</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">Continuez à présenter vos produits et à développer votre boutique sur Studify.</p>
      </div>

      <Card className="relative overflow-hidden border-2 border-brand-200 p-0 shadow-lg">
        <div className="absolute right-0 top-0 rounded-bl-2xl bg-brand-700 px-4 py-2 text-[11px] font-extrabold uppercase tracking-wide text-white">
          Offre annuelle
        </div>
        <div className="bg-gradient-to-br from-brand-50 via-white to-white px-5 pb-6 pt-8 sm:px-8 sm:pt-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-md">
            <Crown className="h-6 w-6" />
          </div>
          <h3 className="mt-5 text-xl font-black text-ink sm:text-2xl">Abonnement vendeur Studify</h3>
          <p className="mt-1 text-sm text-ink-muted">Une année complète pour votre activité</p>
          <div className="mt-6 flex flex-wrap items-end gap-x-2 gap-y-1">
            <span className="text-4xl font-black tracking-tight text-ink sm:text-5xl">{(state?.amount ?? ANNUAL_PRICE).toLocaleString('fr-FR')}</span>
            <span className="pb-1 text-lg font-bold text-ink">FCFA</span>
            <span className="pb-1.5 text-sm text-ink-muted">/ 12 mois</span>
          </div>
          <p className="mt-2 text-xs font-semibold text-emerald-700">Soit environ 458 FCFA par mois</p>

          <div className="mt-7 space-y-4 border-t border-brand-100 pt-6">
            <p className="text-sm font-extrabold text-ink">Votre abonnement comprend :</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <span className="rounded-xl bg-brand-100 p-2 text-brand-700"><Store className="h-4 w-4" /></span>
                <span className="text-sm font-semibold leading-snug text-ink">Votre boutique en ligne sur Studify</span>
              </div>
              <div className="flex items-start gap-3">
                <span className="rounded-xl bg-brand-100 p-2 text-brand-700"><Zap className="h-4 w-4" /></span>
                <span className="text-sm font-semibold leading-snug text-ink">Publication et gestion de vos annonces</span>
              </div>
              <div className="flex items-start gap-3">
                <span className="rounded-xl bg-brand-100 p-2 text-brand-700"><ShieldCheck className="h-4 w-4" /></span>
                <span className="text-sm font-semibold leading-snug text-ink">Accès aux fonctionnalités vendeur</span>
              </div>
              <div className="flex items-start gap-3">
                <span className="rounded-xl bg-brand-100 p-2 text-brand-700"><CalendarDays className="h-4 w-4" /></span>
                <span className="text-sm font-semibold leading-snug text-ink">12 mois d’accès après confirmation du paiement</span>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 border-t border-line bg-white px-5 py-5 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-2 text-ink-muted"><Clock3 className="h-4 w-4" /> Échéance actuelle : <strong className="text-ink">{expiry}</strong></span>
            {loading ? <span className="text-ink-muted">Chargement…</span> : <span className={expired ? 'rounded-full bg-rose-50 px-3 py-1.5 font-extrabold text-rose-700' : 'rounded-full bg-emerald-50 px-3 py-1.5 font-extrabold text-emerald-700'}>{expired ? 'Abonnement expiré' : 'Abonnement actif'}</span>}
          </div>

          {state?.pending ? (
            <div className="space-y-3">
              <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                Paiement initié le {new Date(state.pending.submittedAt).toLocaleString('fr-FR')}. Vos 12 mois seront ajoutés après confirmation de SasPay.
              </p>
              {state.pending.checkoutUrl && <a href={state.pending.checkoutUrl} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3.5 text-sm font-extrabold text-white transition hover:bg-brand-800" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Reprendre le paiement</a>}
            </div>
          ) : (
            <>
              <Button type="button" fullWidth loading={sending} disabled={loading} onClick={() => void startPayment()} iconLeft={<CheckCircle2 className="h-4 w-4" />}>
                Renouveler pour {(state?.amount ?? ANNUAL_PRICE).toLocaleString('fr-FR')} FCFA
              </Button>
              <p className="text-center text-[11px] leading-relaxed text-ink-muted">Paiement sécurisé via SasPay. Votre abonnement est prolongé de 12 mois uniquement après confirmation du paiement.</p>
            </>
          )}
        </div>
      </Card>
    </div>
  )
}
