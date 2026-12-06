import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Bike, Clock3, MapPin, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useToast } from '../ui/Toast'
import { userErrorMessage } from '../../lib/auth'
import { adminApi, type AdminCourier } from '../../lib/admin'

const DAYS = [
  ['MONDAY', 'Lundi'], ['TUESDAY', 'Mardi'], ['WEDNESDAY', 'Mercredi'],
  ['THURSDAY', 'Jeudi'], ['FRIDAY', 'Vendredi'], ['SATURDAY', 'Samedi'], ['SUNDAY', 'Dimanche'],
] as const
const field = 'h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10'

const empty = {
  fullName: '', phoneE164: '+226', cities: 'Ouagadougou',
  serviceDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'],
  startTime: '08:00', endTime: '18:00', notes: '',
}

export function AdminCouriersPanel() {
  const { showToast } = useToast()
  const [couriers, setCouriers] = useState<AdminCourier[]>([])
  const [form, setForm] = useState({ ...empty })
  const [editing, setEditing] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try { setCouriers((await adminApi.couriers()).couriers) }
    catch (error) { showToast({ tone: 'accent', title: 'Livreurs indisponibles', description: userErrorMessage(error, 'La liste des livreurs n’a pas pu être chargée. Actualisez la page puis réessayez.') }) }
    finally { setLoading(false) }
  }, [showToast])
  useEffect(() => { void load() }, [load])

  function reset() { setEditing(null); setForm({ ...empty, serviceDays: [...empty.serviceDays] }) }
  function edit(courier: AdminCourier) {
    setEditing(courier.id)
    setForm({ fullName: courier.fullName, phoneE164: courier.phoneE164, cities: courier.coverageCities.join(', '), serviceDays: courier.serviceDays, startTime: courier.startTime, endTime: courier.endTime, notes: courier.notes ?? '' })
  }
  function toggleDay(day: string) {
    setForm((value) => ({ ...value, serviceDays: value.serviceDays.includes(day) ? value.serviceDays.filter((item) => item !== day) : [...value.serviceDays, day] }))
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      const payload = {
        fullName: form.fullName.trim(), phoneE164: form.phoneE164.trim(),
        coverageCities: [...new Set(form.cities.split(',').map((city) => city.trim()).filter(Boolean))],
        serviceDays: form.serviceDays, startTime: form.startTime, endTime: form.endTime,
        isActive: true, notes: form.notes.trim() || null,
      }
      if (editing) await adminApi.updateCourier(editing, payload)
      else await adminApi.createCourier(payload)
      showToast({ tone: 'success', title: editing ? 'Livreur mis à jour' : 'Livreur ajouté', description: 'Les disponibilités sont enregistrées.' })
      reset()
      await load()
    } catch (error) {
      showToast({ tone: 'accent', title: 'Enregistrement impossible', description: userErrorMessage(error, 'Le livreur n’a pas pu être enregistré. Vérifiez les coordonnées et les horaires puis réessayez.') })
    } finally { setSaving(false) }
  }
  async function deactivate(courier: AdminCourier) {
    if (!window.confirm('Désactiver ' + courier.fullName + ' ?')) return
    try { await adminApi.deactivateCourier(courier.id); await load(); showToast({ tone: 'success', title: 'Livreur désactivé' }) }
    catch (error) { showToast({ tone: 'accent', title: 'Action impossible', description: userErrorMessage(error, 'La modification du livreur n’a pas pu être effectuée. Actualisez la page puis réessayez.') }) }
  }

  return <div className="space-y-5">
    <Card className="p-5 sm:p-6">
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><Bike className="h-5 w-5" /></span>
        <div><h2 className="text-base font-extrabold text-ink">{editing ? 'Modifier un livreur' : 'Ajouter un livreur'}</h2><p className="text-xs text-ink-muted">Définissez ses villes couvertes et ses plages de service.</p></div>
      </div>
      <form onSubmit={(event) => void submit(event)} className="grid gap-4 md:grid-cols-2">
        <label className="text-xs font-bold text-ink">Nom complet<input className={field+' mt-1.5'} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required maxLength={160} placeholder="Nom du livreur" /></label>
        <label className="text-xs font-bold text-ink">WhatsApp (format international)<input className={field+' mt-1.5'} value={form.phoneE164} onChange={(e) => setForm({ ...form, phoneE164: e.target.value })} required placeholder="+226XXXXXXXX" /></label>
        <label className="text-xs font-bold text-ink md:col-span-2">Villes de couverture<input className={field+' mt-1.5'} value={form.cities} onChange={(e) => setForm({ ...form, cities: e.target.value })} required placeholder="Ouagadougou, Koudougou, Bobo-Dioulasso" /><span className="mt-1 block font-normal text-ink-muted">Séparez les villes par des virgules. Utilisez les mêmes orthographes que les clients.</span></label>
        <div className="md:col-span-2"><p className="mb-2 text-xs font-bold text-ink">Jours de service</p><div className="flex flex-wrap gap-2">{DAYS.map(([key, label]) => <label key={key} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${form.serviceDays.includes(key) ? 'border-brand-400 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-muted'}`}><input type="checkbox" checked={form.serviceDays.includes(key)} onChange={() => toggleDay(key)} className="accent-[#163274]" />{label}</label>)}</div></div>
        <label className="text-xs font-bold text-ink">Heure de début<input type="time" className={field+' mt-1.5'} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} required /></label>
        <label className="text-xs font-bold text-ink">Heure de fin<input type="time" className={field+' mt-1.5'} value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} required /></label>
        <label className="text-xs font-bold text-ink md:col-span-2">Notes internes (facultatif)<textarea className={field+' mt-1.5 h-20 py-3'} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={500} /></label>
        <div className="flex flex-wrap gap-2 md:col-span-2"><Button type="submit" loading={saving} iconLeft={editing ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}>{editing ? 'Enregistrer les modifications' : 'Ajouter le livreur'}</Button>{editing && <Button type="button" variant="outline" onClick={reset}>Annuler</Button>}</div>
      </form>
    </Card>
    <div className="flex items-center justify-between"><h2 className="text-sm font-extrabold text-ink">Annuaire des livreurs</h2><span className="text-xs text-ink-muted">{couriers.length} profil(s)</span></div>
    {loading ? <Card className="p-6 text-sm text-ink-muted">Chargement…</Card> : couriers.length === 0 ? <Card className="p-8 text-center text-sm text-ink-muted">Aucun livreur enregistré.</Card> : <div className="grid gap-3 lg:grid-cols-2">{couriers.map((courier) => <Card key={courier.id} className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-extrabold text-ink">{courier.fullName}</p><p className="text-xs text-ink-muted">{courier.phoneE164}</p></div><span className={courier.isActive ? 'rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold text-emerald-700' : 'rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-extrabold text-slate-500'}>{courier.isActive ? 'Actif' : 'Inactif'}</span></div>
      <p className="flex items-start gap-2 text-xs text-ink-muted"><MapPin className="h-4 w-4 shrink-0 text-brand-600" />{courier.coverageCities.join(' · ')}</p>
      <p className="flex items-start gap-2 text-xs text-ink-muted"><Clock3 className="h-4 w-4 shrink-0 text-brand-600" />{courier.serviceDays.map((day) => DAYS.find(([key]) => key === day)?.[1] ?? day).join(', ')} · {courier.startTime}–{courier.endTime}</p>
      {courier.notes && <p className="text-xs text-ink-muted">{courier.notes}</p>}
      <div className="flex gap-2 border-t border-line pt-3"><Button size="sm" variant="outline" onClick={() => edit(courier)} iconLeft={<Pencil className="h-3.5 w-3.5" />}>Modifier</Button>{courier.isActive && <Button size="sm" variant="outline" onClick={() => void deactivate(courier)} iconLeft={<Trash2 className="h-3.5 w-3.5" />}>Désactiver</Button>}</div>
    </Card>)}</div>}
    <p className="flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-xs leading-relaxed text-brand-900"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />Le tarif est convenu directement entre le vendeur et le livreur sur WhatsApp. Studify ne fixe, ne collecte et ne reverse aucun frais de livraison.</p>
  </div>
}
