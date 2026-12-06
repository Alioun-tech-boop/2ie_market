import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, RefreshCw, Wallet } from 'lucide-react'
import { adminApi, type AdminEventWallet, type AdminEventWalletDetail, type AdminPaymentWalletSummary } from '../../lib/admin'
import { userErrorMessage } from '../../lib/auth'
import { Button } from '../ui/Button'

function formatXof(value: number | null | undefined) {
  if (value === null || value === undefined) return 'Non communiqué'
  return `${new Intl.NumberFormat('fr-FR').format(value)} FCFA`
}

function purposeLabel(value: string) {
  const labels: Record<string, string> = {
    EVENT_TICKET_LOT: 'Lots de billets',
    EVENT_TICKET_SALE: 'Ventes de billets',
    EVENT_STAND_SALE: 'Réservations de stands',
    EVENT_CREATION_FEE: 'Frais de création',
    MERCHANT_SUBSCRIPTION: 'Abonnements',
  }
  return labels[value] ?? value
}

function statusLabel(value: string) {
  return value === 'SUCCEEDED' ? 'Réussi' : value === 'FAILED' ? 'Échoué' : value
}

export function AdminPaymentsPanel() {
  const [platform, setPlatform] = useState<AdminPaymentWalletSummary[]>([])
  const [events, setEvents] = useState<AdminEventWallet[]>([])
  const [selected, setSelected] = useState<AdminEventWalletDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [platformResult, eventResult] = await Promise.all([
        adminApi.paymentWallets(),
        adminApi.eventPaymentWallets(),
      ])
      setPlatform(platformResult.wallets)
      setEvents(eventResult.wallets)
    } catch (cause) {
      setError(userErrorMessage(cause, 'Les portefeuilles de paiement n’ont pas pu être chargés. Actualisez la page puis réessayez.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function openEventWallet(eventId: string) {
    setDetailLoading(true)
    setError('')
    try {
      const result = await adminApi.eventPaymentWallet(eventId)
      setSelected(result.wallet)
    } catch (cause) {
      setError(userErrorMessage(cause, 'Les détails de ce portefeuille n’ont pas pu être chargés. Vérifiez votre accès puis réessayez.'))
    } finally {
      setDetailLoading(false)
    }
  }

  const platformSucceeded = platform.filter((item) => item.destinationKey === 'STUDIFY_PLATFORM' && item.status === 'SUCCEEDED')
  const platformAmount = platformSucceeded.reduce((sum, item) => sum + item.amountXof, 0)
  const platformCount = platformSucceeded.reduce((sum, item) => sum + item.transactions, 0)

  if (selected) {
    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <button type="button" onClick={() => setSelected(null)} className="mb-2 inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-950">
              <ArrowLeft className="h-4 w-4" /> Tous les portefeuilles
            </button>
            <h2 className="text-xl font-extrabold text-slate-950">{selected.event.title}</h2>
            <p className="mt-1 text-xs font-semibold text-slate-500">Portefeuille comptable de cet événement</p>
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className="font-bold text-slate-700">Compte de versement : </span>
              {selected.event.payoutAccount ? <span className="font-semibold text-slate-900">{selected.event.payoutAccount.provider === 'ORANGE_MONEY' ? 'Orange Money' : selected.event.payoutAccount.provider === 'MOOV_MONEY' ? 'Moov Money' : selected.event.payoutAccount.provider} · {selected.event.payoutAccount.phone}</span> : <span className="text-slate-500">Non renseigné pour cet événement.</span>}
              <span className="mt-1 block text-slate-500">Délai annoncé : 72 heures après réception des fonds par Studify.</span>
            </div>
          </div>
          <Button size="sm" variant="outline" loading={detailLoading} onClick={() => void openEventWallet(selected.event.id)} iconLeft={<RefreshCw className="h-4 w-4" />}>Actualiser</Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Recettes enregistrées" value={formatXof(selected.amountXof)} />
          <Metric label="Montant net SasPay" value={formatXof(selected.netXof)} />
          <Metric label="Montant chargé" value={formatXof(selected.chargedXof)} />
          <Metric label="Transactions réussies" value={String(selected.successfulTransactions)} />
        </div>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-4 py-3"><h3 className="text-sm font-extrabold text-slate-900">Répartition par activité</h3></div>
          {selected.byPurpose.length ? selected.byPurpose.map((row) => (
            <div key={row.purpose + row.status} className="grid grid-cols-2 gap-2 border-b border-slate-100 px-4 py-3 text-xs last:border-0 sm:grid-cols-4">
              <span className="font-bold text-slate-800">{purposeLabel(row.purpose)}</span>
              <span className="text-slate-500">{statusLabel(row.status)} · {row.transactions} opération(s)</span>
              <span className="font-semibold text-slate-700">{formatXof(row.amountXof)}</span>
              <span className="text-slate-500">Net : {formatXof(row.netXof)}</span>
            </div>
          )) : <p className="px-4 py-8 text-center text-sm text-slate-500">Aucune transaction enregistrée pour cet événement.</p>}
        </div>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-4 py-3"><h3 className="text-sm font-extrabold text-slate-900">Dernières transactions</h3></div>
          {selected.recentTransactions.length ? (
            <div className="divide-y divide-slate-100">
              {selected.recentTransactions.map((entry) => (
                <div key={entry.id} className="grid gap-1 px-4 py-3 text-xs sm:grid-cols-[1.2fr_1fr_1fr_auto] sm:items-center">
                  <div><p className="font-bold text-slate-800">{purposeLabel(entry.purpose)}</p><p className="mt-0.5 text-slate-400">{entry.providerTransactionId}</p></div>
                  <span className="text-slate-500">{new Date(entry.receivedAt).toLocaleString('fr-FR')}</span>
                  <span className="font-semibold text-slate-700">{formatXof(entry.amount)}</span>
                  <span className={entry.status === 'SUCCEEDED' ? 'font-bold text-emerald-700' : 'font-bold text-rose-700'}>{statusLabel(entry.status)}</span>
                </div>
              ))}
            </div>
          ) : <p className="px-4 py-8 text-center text-sm text-slate-500">Aucune transaction pour le moment.</p>}
        </div>
      </section>
    )
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-extrabold text-slate-950">Portefeuilles SasPay</h2><p className="mt-1 text-xs text-slate-500">Suivi comptable des encaissements par destination.</p></div>
        <Button size="sm" variant="outline" loading={loading} onClick={() => void load()} iconLeft={<RefreshCw className="h-4 w-4" />}>Actualiser</Button>
      </div>
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Metric label="Studify · abonnements et frais" value={formatXof(platformAmount)} detail={`${platformCount} transaction(s) réussie(s)`} />
        <Metric label="Portefeuilles événementiels" value={String(events.length)} detail="Un registre distinct par événement" />
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3"><Wallet className="h-4 w-4 text-brand-600" /><h3 className="text-sm font-extrabold text-slate-900">Portefeuilles par événement</h3></div>
        {loading ? <p className="px-4 py-8 text-center text-sm text-slate-500">Chargement…</p> : events.length ? (
          <div className="divide-y divide-slate-100">
            {events.map((item) => (
              <button key={item.event.id} type="button" onClick={() => void openEventWallet(item.event.id)} className="grid w-full gap-2 px-4 py-4 text-left transition-colors hover:bg-slate-50 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
                <span><span className="block text-sm font-bold text-slate-900">{item.event.title}</span><span className="mt-1 block text-[11px] text-slate-500">{item.transactions} transaction(s) réussie(s) · {item.event.status}</span></span>
                <span className="text-sm font-extrabold text-slate-900">{formatXof(item.amountXof)}</span>
                <span className="text-xs font-bold text-brand-700">Consulter →</span>
              </button>
            ))}
          </div>
        ) : <p className="px-4 py-8 text-center text-sm text-slate-500">Aucun encaissement événementiel enregistré. Les portefeuilles apparaîtront après les premiers paiements confirmés.</p>}
      </div>
      <p className="text-[11px] leading-relaxed text-slate-500">Important : ces portefeuilles sont des registres comptables internes. Les fonds sont encore encaissés sur le compte marchand SasPay unique jusqu’à activation d’une séparation réelle des règlements par SasPay.</p>
    </section>
  )
}

function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-[11px] font-bold text-slate-500">{label}</p><p className="mt-2 text-xl font-extrabold tracking-tight text-slate-950">{value}</p>{detail && <p className="mt-1 text-[11px] text-slate-400">{detail}</p>}</div>
}
