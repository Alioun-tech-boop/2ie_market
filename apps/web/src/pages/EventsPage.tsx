import { useEffect, useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { CalendarDays, MapPin, Plus, Ticket, Users } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { eventsApi, type StudifyEvent } from '../lib/events'

const dateLabel = (value: string) => new Date(value).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

export default function EventsPage() {
  const [events, setEvents] = useState<StudifyEvent[]>([])
  const [isRepresentative, setIsRepresentative] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState('')
  const [posterFile, setPosterFile] = useState<File | null>(null)
  const [startsAt, setStartsAt] = useState('')
  const [visibility, setVisibility] = useState<'PUBLIC' | 'ESTABLISHMENT'>('ESTABLISHMENT')
  const [quota, setQuota] = useState('100')
  const [price, setPrice] = useState('0')

  async function load() {
    setLoading(true)
    try {
      const [list, representation] = await Promise.all([eventsApi.list(), eventsApi.representation().catch(() => ({ establishment: null }))])
      setEvents(list.events)
      setIsRepresentative(Boolean(representation.establishment))
    } catch { setError('Les événements sont momentanément indisponibles.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true); setError('')
    try {
      if (!posterFile) throw new Error('Sélectionnez une affiche pour cet événement.')
      const { coverUrl } = await eventsApi.uploadPoster(posterFile)
      const created = await eventsApi.create({
        title, description, location, coverUrl, startsAt: new Date(startsAt).toISOString(), visibility, status: 'DRAFT',
        ticketTypes: [{ name: Number(price) > 0 ? 'Entrée payante' : 'Entrée gratuite', priceCents: Number(price), quota: Number(quota) }],
      })
      window.location.assign(created.checkoutUrl)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Impossible de créer cet événement.') }
    finally { setSaving(false) }
  }

  return <main className="min-h-screen bg-canvas py-8 sm:py-12">
    <div className="container-premium max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-black uppercase tracking-[.18em] text-brand-600">La vie des campus</p><h1 className="mt-1 text-3xl font-black tracking-tight text-ink">Événements</h1><p className="mt-2 text-sm text-ink-muted">Découvrez les activités et rencontres des établissements.</p></div>
        <div className="flex gap-2"><Link to="/billets"><Button variant="outline" iconLeft={<Ticket className="h-4 w-4" />}>Mes billets</Button></Link>{isRepresentative && <><Link to="/evenements/controle"><Button variant="outline" iconLeft={<Ticket className="h-4 w-4" />}>Contrôler</Button></Link><Button onClick={() => setShowForm(!showForm)} iconLeft={<Plus className="h-4 w-4" />}>Créer un événement</Button></>}</div>
      </div>
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p>}
      {showForm && <Card className="p-5 sm:p-7"><form onSubmit={(e) => void submit(e)} className="grid gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-xl font-black text-ink">Nouvel événement</h2><p className="sm:col-span-2 text-sm text-ink-muted">Les frais de création de 1 000 FCFA sont obligatoires. La publication sera automatique après confirmation du paiement et, si les billets sont payants, après l’achat d’au moins un lot de tickets.</p>
        <label className="grid gap-1 text-sm font-bold text-ink">Titre<input required minLength={3} value={title} onChange={e=>setTitle(e.target.value)} className="h-11 rounded-xl border border-line px-3 font-medium" /></label>
        <label className="grid gap-1 text-sm font-bold text-ink">Lieu<input required value={location} onChange={e=>setLocation(e.target.value)} className="h-11 rounded-xl border border-line px-3 font-medium" /></label>
        <label className="grid gap-1 text-sm font-bold text-ink sm:col-span-2">Description<textarea required minLength={10} rows={4} value={description} onChange={e=>setDescription(e.target.value)} className="rounded-xl border border-line p-3 font-medium" /></label>
        <label className="grid gap-2 text-sm font-bold text-ink sm:col-span-2">Affiche de l’événement<input required type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setPosterFile(e.target.files?.[0]??null)} className="block w-full rounded-xl border border-line p-3 font-medium file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:font-bold file:text-brand-700" /><span className="text-[11px] font-medium text-ink-muted">JPEG, PNG ou WebP · 2 Mo maximum. L’affiche est obligatoire.</span>{posterFile&&<span className="text-xs text-emerald-700">Affiche sélectionnée : {posterFile.name}</span>}</label>
        <label className="grid gap-1 text-sm font-bold text-ink">Date et heure<input required type="datetime-local" min={new Date().toISOString().slice(0,16)} value={startsAt} onChange={e=>setStartsAt(e.target.value)} className="h-11 rounded-xl border border-line px-3 font-medium" /></label>
        <label className="grid gap-1 text-sm font-bold text-ink">Nombre de places<input required type="number" min="1" max="100000" value={quota} onChange={e=>setQuota(e.target.value)} className="h-11 rounded-xl border border-line px-3 font-medium" /></label>
        <label className="grid gap-1 text-sm font-bold text-ink">Prix du billet (FCFA)<input required type="number" min="0" max="100000000" value={price} onChange={e=>setPrice(e.target.value)} className="h-11 rounded-xl border border-line px-3 font-medium" /><span className="text-[11px] font-medium text-ink-muted">0 = gratuit. Pour vendre des billets payants, le représentant doit acheter des lots : 200 tickets pour 100 FCFA.</span></label>
        <label className="grid gap-1 text-sm font-bold text-ink sm:col-span-2">Visibilité<select value={visibility} onChange={e=>setVisibility(e.target.value as typeof visibility)} className="h-11 rounded-xl border border-line px-3 font-medium"><option value="ESTABLISHMENT">Réservé à mon établissement</option><option value="PUBLIC">Public — tous les établissements</option></select></label>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={()=>setShowForm(false)}>Annuler</Button><Button type="submit" loading={saving}>Payer 1 000 FCFA et continuer</Button></div>
      </form></Card>}
      {loading ? <div className="py-16 text-center text-sm text-ink-muted">Chargement des événements…</div> : events.length === 0 ? <Card className="p-12 text-center"><CalendarDays className="mx-auto h-10 w-10 text-brand-500" /><h2 className="mt-4 text-lg font-black text-ink">Aucun événement pour le moment</h2><p className="mt-1 text-sm text-ink-muted">Les événements publiés apparaîtront ici.</p></Card> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{events.map(event=><Card key={event.id} className="overflow-hidden p-0"><div className="aspect-[16/9] bg-brand-50">{event.coverUrl ? <img src={event.coverUrl} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center"><CalendarDays className="h-12 w-12 text-brand-300" /></div>}</div><div className="space-y-3 p-5"><div className="flex items-center justify-between gap-2"><span className="rounded-full bg-brand-50 px-3 py-1 text-[11px] font-black text-brand-700">{event.establishment.acronym ?? event.establishment.name}</span><span className="text-[11px] font-bold text-emerald-700">{event.ticketTypes.some((ticket) => ticket.priceCents > 0) ? "Billets payants disponibles" : "Entrée gratuite"}</span></div><h2 className="line-clamp-2 text-lg font-black text-ink">{event.title}</h2><p className="line-clamp-2 text-sm text-ink-muted">{event.description}</p><div className="space-y-1.5 text-xs font-semibold text-ink-muted"><p className="flex items-center gap-2"><CalendarDays className="h-4 w-4" />{dateLabel(event.startsAt)}</p><p className="flex items-center gap-2"><MapPin className="h-4 w-4" />{event.location}</p><p className="flex items-center gap-2"><Users className="h-4 w-4" />{event.ticketTypes.reduce((sum,t)=>sum+t.quota-t.soldCount,0)} places restantes</p></div><Link to="/evenements/$id" params={{id:event.id}} className="block rounded-xl bg-black px-4 py-3 text-center text-sm font-black text-white hover:bg-neutral-800">Voir l’événement</Link></div></Card>)}</div>}
    </div>
  </main>
}
