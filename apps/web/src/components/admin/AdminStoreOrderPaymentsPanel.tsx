import { useCallback, useEffect, useState } from 'react'
import { CreditCard, ShieldCheck, Store } from 'lucide-react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useToast } from '../ui/Toast'
import { userErrorMessage } from '../../lib/auth'
import { adminApi, type AdminStoreOrderPayment } from '../../lib/admin'

export function AdminStoreOrderPaymentsPanel() {
  const { showToast } = useToast()
  const [stores, setStores] = useState<AdminStoreOrderPayment[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setStores((await adminApi.storesForOrderPayments()).stores)
    } catch (error) {
      showToast({ tone: 'accent', title: 'Boutiques indisponibles', description: userErrorMessage(error, 'Impossible de charger les boutiques. Actualisez la page puis réessayez.') })
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => { void load() }, [load])

  async function toggle(store: AdminStoreOrderPayment) {
    const enabled = !store.requiresSasPayForOrders
    const confirmed = window.confirm(
      enabled
        ? `Activer le paiement SasPay obligatoire pour toutes les nouvelles commandes de « ${store.name} » ?`
        : `Désactiver le paiement SasPay obligatoire pour les nouvelles commandes de « ${store.name} » ?`,
    )
    if (!confirmed) return
    setBusy(store.id)
    try {
      const result = await adminApi.setStoreOrderPayment(store.id, enabled)
      setStores((current) => current.map((item) => item.id === store.id ? { ...item, requiresSasPayForOrders: result.store.requiresSasPayForOrders } : item))
      showToast({ tone: 'success', title: enabled ? 'Paiement SasPay activé' : 'Paiement SasPay désactivé', description: 'Le paramètre s’applique uniquement aux nouvelles commandes.' })
    } catch (error) {
      showToast({ tone: 'accent', title: 'Modification impossible', description: userErrorMessage(error, 'Le paramètre n’a pas pu être modifié. Actualisez la page puis réessayez.') })
    } finally {
      setBusy(null)
    }
  }

  return <div className="space-y-4">
    <Card className="p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><ShieldCheck className="h-5 w-5" /></span>
        <div>
          <h2 className="text-base font-extrabold text-ink">Règlement obligatoire avant traitement</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">Lorsqu’une boutique est activée, le client règle le total de sa commande via SasPay. Le vendeur ne reçoit la commande qu’après confirmation du webhook signé. Les commandes déjà créées ne sont pas modifiées.</p>
        </div>
      </div>
    </Card>
    {loading ? <Card className="p-6 text-sm text-ink-muted">Chargement des boutiques…</Card> : stores.length === 0 ? <Card className="p-6 text-sm text-ink-muted">Aucune boutique validée.</Card> : <div className="space-y-3">
      {stores.map((store) => <Card key={store.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-canvas text-ink-muted"><Store className="h-4 w-4" /></span>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-ink">{store.name}</p>
            <p className="truncate text-xs text-ink-muted">{store.owner.firstName} {store.owner.lastName} · {store.owner.email}</p>
            <p className="mt-1 text-[11px] font-semibold text-ink-soft">{store.isActive ? 'Boutique active' : 'Boutique inactive'}</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <span className={`rounded-full px-3 py-1.5 text-[11px] font-bold ${store.requiresSasPayForOrders ? 'bg-emerald-50 text-emerald-700' : 'bg-canvas text-ink-muted'}`}>
            {store.requiresSasPayForOrders ? 'SasPay obligatoire' : 'Paiement à la remise'}
          </span>
          <Button size="sm" variant={store.requiresSasPayForOrders ? 'outline' : 'primary'} loading={busy === store.id} disabled={busy !== null || !store.isActive} iconLeft={<CreditCard className="h-4 w-4" />} onClick={() => void toggle(store)}>
            {store.requiresSasPayForOrders ? 'Désactiver' : 'Activer'}
          </Button>
        </div>
      </Card>)}
    </div>}
  </div>
}
