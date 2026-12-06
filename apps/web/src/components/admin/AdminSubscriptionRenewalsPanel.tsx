import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ExternalLink, RefreshCw, XCircle } from 'lucide-react'
import { useToast } from '../ui/Toast'
import { userErrorMessage } from '../../lib/auth'
import { adminApi, type OverdueSubscription, type SubscriptionRenewal } from '../../lib/admin'

export function AdminSubscriptionRenewalsPanel() {
  const { showToast } = useToast()
  const [renewals, setRenewals] = useState<SubscriptionRenewal[]>([])
  const [overdue, setOverdue] = useState<OverdueSubscription[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await adminApi.subscriptionRenewals()
      setRenewals(result.renewals)
      setOverdue(result.overdue)
    } catch (error) {
      showToast({ tone: 'accent', title: 'Renouvellements indisponibles', description: userErrorMessage(error, 'La liste des renouvellements n’a pas pu être chargée. Actualisez la page puis réessayez.') })
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => { void load() }, [load])

  async function decide(payment: SubscriptionRenewal, decision: 'APPROVE' | 'REJECT') {
    const note = notes[payment.id]?.trim() ?? ''
    if (decision === 'REJECT' && !note) {
      showToast({ tone: 'accent', title: 'Motif obligatoire', description: 'Indiquez pourquoi la demande est refusée.' })
      return
    }
    setBusyId(payment.id)
    try {
      await adminApi.decideSubscriptionRenewal(payment.id, decision, note || undefined)
      showToast({
        tone: 'success',
        title: decision === 'APPROVE' ? 'Abonnement renouvelé' : 'Demande refusée',
        description: decision === 'APPROVE'
          ? 'Un mois supplémentaire a été accordé et la boutique réactivée si le compte est actif.'
          : 'Le vendeur a été informé et pourra soumettre une nouvelle demande après régularisation.',
      })
      await load()
    } catch (error) {
      showToast({ tone: 'accent', title: 'Décision non enregistrée', description: userErrorMessage(error, 'La décision sur ce renouvellement n’a pas pu être enregistrée. Actualisez la page puis réessayez.') })
    } finally {
      setBusyId(null)
    }
  }

  if (loading && renewals.length === 0 && overdue.length === 0) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Chargement des abonnements…</div>
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-900">Renouvellement mensuel : 500 FCFA</p>
          <p className="mt-1 text-xs text-slate-500">Vérifiez le paiement reçu sur WhatsApp avant de prolonger l’abonnement d’un mois.</p>
        </div>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
          <RefreshCw className="h-3.5 w-3.5" /> Actualiser
        </button>
      </div>

      {overdue.length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
          <div className="flex items-center gap-2 text-sm font-extrabold text-rose-800">
            <AlertTriangle className="h-4 w-4" /> {overdue.length} abonnement{overdue.length > 1 ? 's' : ''} expiré{overdue.length > 1 ? 's' : ''}
          </div>
          <div className="mt-3 space-y-2">
            {overdue.map((store) => (
              <div key={store.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2 text-xs">
                <div>
                  <p className="font-bold text-slate-900">{store.name}</p>
                  <p className="text-slate-600">{store.owner.firstName} {store.owner.lastName} · {store.owner.email}</p>
                </div>
                <span className="font-semibold text-rose-700">Échu le {new Date(store.expiresAt).toLocaleDateString('fr-FR')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {renewals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
          <p className="mt-3 text-sm font-bold text-slate-900">Aucun renouvellement à vérifier</p>
          <p className="mt-1 text-xs text-slate-500">Les demandes envoyées après contact WhatsApp apparaîtront ici.</p>
        </div>
      ) : renewals.map((payment) => {
        const busy = busyId === payment.id
        return (
          <article key={payment.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-950">{payment.store.name}</h3>
                <p className="mt-1 text-xs text-slate-500">Demande reçue le {new Date(payment.submittedAt).toLocaleString('fr-FR')}</p>
              </div>
              <span className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-black text-amber-800">{payment.amount.toLocaleString('fr-FR')} FCFA · En attente</span>
            </div>
            <div className="mt-3 grid gap-3 text-xs text-slate-600 sm:grid-cols-2">
              <div>
                <p className="font-bold text-slate-900">{payment.store.owner.firstName} {payment.store.owner.lastName}</p>
                <p>{payment.store.owner.email}</p>
                <p>{payment.store.owner.phoneE164}</p>
                <p className="mt-2">Échéance actuelle : {payment.store.expiresAt ? new Date(payment.store.expiresAt).toLocaleDateString('fr-FR') : 'Non définie'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="font-bold text-slate-800">Paiement à vérifier</p>
                <p className="mt-1">Confirmez le paiement auprès du support WhatsApp : +226 01 70 83 23.</p>
                {payment.proofUrl && <a href={payment.proofUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-2 font-bold text-brand-700 underline">Ancien justificatif <ExternalLink className="h-3.5 w-3.5" /></a>}
              </div>
            </div>
            <div className="mt-4 border-t border-slate-100 pt-4">
              <label htmlFor={`subscription-note-${payment.id}`} className="mb-1.5 block text-xs font-bold text-slate-700">Motif de refus (obligatoire pour refuser)</label>
              <textarea
                id={`subscription-note-${payment.id}`}
                value={notes[payment.id] ?? ''}
                onChange={(event) => setNotes((current) => ({ ...current, [payment.id]: event.target.value }))}
                rows={2}
                maxLength={500}
                placeholder="Précisez le motif si le paiement n’est pas confirmé…"
                className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-800 outline-none focus:border-brand-500"
              />
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button type="button" disabled={busy} onClick={() => void decide(payment, 'REJECT')} className="inline-flex items-center gap-2 rounded-xl border border-rose-200 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                  <XCircle className="h-4 w-4" /> Refuser
                </button>
                <button type="button" disabled={busy} onClick={() => void decide(payment, 'APPROVE')} className="inline-flex items-center gap-2 rounded-xl bg-brand-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-900 disabled:opacity-50">
                  <CheckCircle2 className="h-4 w-4" /> {busy ? 'Traitement…' : 'Valider et prolonger'}
                </button>
              </div>
            </div>
          </article>
        )
      })}
    </section>
  )
}
