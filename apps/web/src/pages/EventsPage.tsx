import { useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, MapPin, Plus, Users } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { eventsApi, type StudifyEvent } from '../lib/events'
import { userErrorMessage } from '../lib/auth'
import EventDetailPage from './EventDetailPage'
import MyTicketsPage from './MyTicketsPage'
import TicketScannerPage from './TicketScannerPage'

const dateLabel = (value: string) => new Date(value).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

type EventsPageProps = { initialView?: 'discover' | 'tickets' | 'scanner'; initialEventId?: string }

export default function EventsPage({ initialView = 'discover', initialEventId }: EventsPageProps) {
  const [activeView, setActiveView] = useState<'discover' | 'tickets' | 'scanner'>(initialView)
  const [selectedEventId, setSelectedEventId] = useState<string | null>(initialEventId ?? null)
  const [events, setEvents] = useState<StudifyEvent[]>([])
  const [isRepresentative, setIsRepresentative] = useState(false)
  const [isGlobalRepresentative, setIsGlobalRepresentative] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState('')
  const [posterFile, setPosterFile] = useState<File | null>(null)
  const [payoutProvider, setPayoutProvider] = useState<'ORANGE_MONEY' | 'MOOV_MONEY'>('ORANGE_MONEY')
  const [payoutPhone, setPayoutPhone] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [visibility, setVisibility] = useState<'PUBLIC' | 'ESTABLISHMENT'>('ESTABLISHMENT')
  const [ticketTypes, setTicketTypes] = useState([{ name: 'Standard', description: '', price: '0', quota: '100' }])
  const [standOffers, setStandOffers] = useState<Array<{ name: string; description: string; price: string; quota: string }>>([])

  async function load() {
    setLoading(true)
    try {
      const [list, representation] = await Promise.all([eventsApi.list(), eventsApi.representation().catch(() => ({ establishment: null }))])
      setEvents(list.events)
      setIsRepresentative(Boolean(representation.establishment))
      setIsGlobalRepresentative(Boolean(representation.establishment && representation.establishment.id === null))
    } catch { setError('Les événements sont momentanément indisponibles.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])
  useEffect(() => { if (initialEventId) setSelectedEventId(initialEventId) }, [initialEventId])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true); setError('')
    try {
      if (!posterFile) throw new Error('Sélectionnez une affiche pour cet événement.')
      const { coverUrl } = await eventsApi.uploadPoster(posterFile)
      const created = await eventsApi.create({
        title, description, location, coverUrl, payoutProvider, payoutPhone, startsAt: new Date(startsAt).toISOString(), visibility, status: 'DRAFT',
        ticketTypes: ticketTypes.map(t => ({ name: t.name, description: t.description || null, priceCents: Number(t.price), quota: Number(t.quota) })),
        standOffers: standOffers.map(s => ({ name: s.name, description: s.description || null, priceCents: Number(s.price), quota: Number(s.quota) })),
      })
      window.location.assign(created.checkoutUrl)
    } catch (cause) { setError(userErrorMessage(cause, 'Votre événement n’a pas pu être créé. Vérifiez les champs obligatoires et l’affiche puis réessayez.')) }
    finally { setSaving(false) }
  }

  if (selectedEventId) return <EventDetailPage eventId={selectedEventId} onBack={() => setSelectedEventId(null)} />

  const moduleNavigation = <nav aria-label="Navigation des événements" className="flex flex-wrap gap-2 rounded-2xl bg-white p-2 shadow-sm">
    <button type="button" onClick={() => setActiveView('discover')} aria-current={activeView === 'discover' ? 'page' : undefined} className={activeView === 'discover' ? 'rounded-xl bg-black px-4 py-2.5 text-sm font-bold text-white' : 'rounded-xl px-4 py-2.5 text-sm font-bold text-neutral-600 hover:bg-neutral-100'}>Découvrir</button>
    <Link to="/billets" aria-current={activeView === 'tickets' ? 'page' : undefined} className={activeView === 'tickets' ? 'rounded-xl bg-black px-4 py-2.5 text-sm font-bold text-white' : 'rounded-xl px-4 py-2.5 text-sm font-bold text-neutral-600 hover:bg-neutral-100'}>Mes billets et stands</Link>
    {isRepresentative && <Link to="/evenements/controle" aria-current={activeView === 'scanner' ? 'page' : undefined} className={activeView === 'scanner' ? 'rounded-xl bg-black px-4 py-2.5 text-sm font-bold text-white' : 'rounded-xl px-4 py-2.5 text-sm font-bold text-neutral-600 hover:bg-neutral-100'}>Contrôle des billets</Link>}
  </nav>

  if (activeView === 'tickets') return <main className="min-w-0 bg-canvas py-8 sm:py-12"><div className="container-premium max-w-6xl space-y-5">{moduleNavigation}<MyTicketsPage embedded /></div></main>
  if (activeView === 'scanner') return <main className="min-w-0 bg-canvas py-8 sm:py-12"><div className="container-premium max-w-6xl space-y-5">{moduleNavigation}<TicketScannerPage embedded /></div></main>

  return <main className="min-w-0 bg-canvas py-8 sm:py-12">
    <div className="container-premium max-w-6xl space-y-5">{moduleNavigation}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-black uppercase tracking-[.18em] text-brand-600">La vie des campus</p><h1 className="mt-1 text-3xl font-black tracking-tight text-ink">Événements</h1><p className="mt-2 text-sm text-ink-muted">Découvrez les activités et rencontres des établissements.</p></div>
        <div className="flex gap-2">{isRepresentative && <Button onClick={() => setShowForm(!showForm)} iconLeft={<Plus className="h-4 w-4" />}>Créer un événement</Button>}</div>
      </div>
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p>}
      {showForm && <Card className="p-5 sm:p-7"><form onSubmit={(e) => void submit(e)} className="grid gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-xl font-black text-ink">Nouvel événement</h2><p className="sm:col-span-2 text-sm text-ink-muted">Les frais de création de 1 000 FCFA sont obligatoires. La publication sera automatique après confirmation du paiement et, si les billets sont payants, après l’achat d’au moins un lot de tickets.</p>
        <label className="grid gap-1 text-sm font-bold text-ink">Titre<input required minLength={3} value={title} onChange={e=>setTitle(e.target.value)} className="h-11 rounded-xl border border-line px-3 font-medium" /></label>
        <label className="grid gap-1 text-sm font-bold text-ink">Lieu<input required value={location} onChange={e=>setLocation(e.target.value)} className="h-11 rounded-xl border border-line px-3 font-medium" /></label>
        <label className="grid gap-1 text-sm font-bold text-ink sm:col-span-2">Description<textarea required minLength={10} rows={4} value={description} onChange={e=>setDescription(e.target.value)} className="rounded-xl border border-line p-3 font-medium" /></label>
        <label className="grid gap-2 text-sm font-bold text-ink sm:col-span-2">Affiche de l’événement<input required type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setPosterFile(e.target.files?.[0]??null)} className="block w-full rounded-xl border border-line p-3 font-medium file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:font-bold file:text-brand-700" /><span className="text-[11px] font-medium text-ink-muted">JPEG, PNG ou WebP · 2 Mo maximum. L’affiche est obligatoire.</span>{posterFile&&<span className="text-xs text-emerald-700">Affiche sélectionnée : {posterFile.name}</span>}</label>
        <div className="grid gap-3 rounded-2xl border border-brand-200 bg-brand-50/70 p-4 sm:col-span-2">
          <div><h3 className="font-black text-ink">Compte de réception des fonds</h3><p className="mt-1 text-xs leading-relaxed text-ink-muted">Indiquez le numéro Orange Money ou Moov Money sur lequel les recettes de cet événement devront être versées.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-bold text-ink">Service de paiement<select required value={payoutProvider} onChange={e=>setPayoutProvider(e.target.value as typeof payoutProvider)} className="h-11 rounded-xl border border-line bg-white px-3 font-medium"><option value="ORANGE_MONEY">Orange Money</option><option value="MOOV_MONEY">Moov Money</option></select></label>
            <label className="grid gap-1 text-sm font-bold text-ink">Numéro de réception<input required type="tel" inputMode="tel" autoComplete="tel" placeholder="70 12 34 56 ou +226 70 12 34 56" value={payoutPhone} onChange={e=>setPayoutPhone(e.target.value)} className="h-11 rounded-xl border border-line bg-white px-3 font-medium" /><span className="text-[11px] font-medium text-ink-muted">Numéro burkinabè à 8 chiffres. Vérifiez-le attentivement.</span></label>
          </div>
          <p className="rounded-xl bg-white px-3 py-3 text-sm font-bold leading-relaxed text-brand-900">Après réception des fonds par Studify, le versement sur ce compte sera effectué dans un délai maximum de 72 heures.</p>
        </div>
        <label className="grid gap-1 text-sm font-bold text-ink">Date et heure<input required type="datetime-local" min={new Date().toISOString().slice(0,16)} value={startsAt} onChange={e=>setStartsAt(e.target.value)} className="h-11 rounded-xl border border-line px-3 font-medium" /></label>
        <div className="sm:col-span-2 space-y-3"><div className="flex items-center justify-between"><h3 className="font-black text-ink">Types de billets</h3><Button type="button" size="sm" variant="outline" disabled={ticketTypes.length>=10} onClick={()=>setTicketTypes(v=>v.length>=10?v:[...v,{name:'VIP',description:'',price:'0',quota:'50'}])}>Ajouter un type</Button></div>{ticketTypes.map((t,i)=><div key={i} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-4"><input required aria-label="Nom du billet" placeholder="Standard, VIP, VVIP..." value={t.name} onChange={e=>setTicketTypes(v=>v.map((x,j)=>j===i?{...x,name:e.target.value}:x))} className="h-10 rounded-lg border border-line px-3"/><input aria-label="Prix FCFA" type="number" min="0" value={t.price} onChange={e=>setTicketTypes(v=>v.map((x,j)=>j===i?{...x,price:e.target.value}:x))} className="h-10 rounded-lg border border-line px-3" placeholder="Prix FCFA"/><input aria-label="Quota" type="number" min="1" value={t.quota} onChange={e=>setTicketTypes(v=>v.map((x,j)=>j===i?{...x,quota:e.target.value}:x))} className="h-10 rounded-lg border border-line px-3" placeholder="Quota"/><div className="flex gap-2"><input aria-label="Description" placeholder="Description" value={t.description} onChange={e=>setTicketTypes(v=>v.map((x,j)=>j===i?{...x,description:e.target.value}:x))} className="h-10 min-w-0 flex-1 rounded-lg border border-line px-3"/>{ticketTypes.length>1&&<Button type="button" size="sm" variant="outline" onClick={()=>setTicketTypes(v=>v.filter((_,j)=>j!==i))}>×</Button>}</div></div>)}<p className="text-[11px] text-ink-muted">Pour les catégories payantes, achat préalable de lots de 200 tickets à 100 FCFA.</p></div>
        <div className="sm:col-span-2 space-y-3"><div className="flex items-center justify-between"><h3 className="font-black text-ink">Stands exposants (facultatif)</h3><Button type="button" size="sm" variant="outline" disabled={standOffers.length>=20} onClick={()=>setStandOffers(v=>v.length>=20?v:[...v,{name:'Stand standard',description:'',price:'10000',quota:'5'}])}>Ajouter un stand</Button></div>{standOffers.map((s,i)=><div key={i} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-4"><input required placeholder="Nom du stand" value={s.name} onChange={e=>setStandOffers(v=>v.map((x,j)=>j===i?{...x,name:e.target.value}:x))} className="h-10 rounded-lg border border-line px-3"/><input required type="number" min="1" placeholder="Prix FCFA" value={s.price} onChange={e=>setStandOffers(v=>v.map((x,j)=>j===i?{...x,price:e.target.value}:x))} className="h-10 rounded-lg border border-line px-3"/><input required type="number" min="1" placeholder="Quantité" value={s.quota} onChange={e=>setStandOffers(v=>v.map((x,j)=>j===i?{...x,quota:e.target.value}:x))} className="h-10 rounded-lg border border-line px-3"/><div className="flex gap-2"><input placeholder="Description / emplacement" value={s.description} onChange={e=>setStandOffers(v=>v.map((x,j)=>j===i?{...x,description:e.target.value}:x))} className="h-10 min-w-0 flex-1 rounded-lg border border-line px-3"/><Button type="button" size="sm" variant="outline" onClick={()=>setStandOffers(v=>v.filter((_,j)=>j!==i))}>×</Button></div></div>)}</div>
        {!isGlobalRepresentative ? <label className="grid gap-1 text-sm font-bold text-ink sm:col-span-2">Visibilité<select value={visibility} onChange={e=>setVisibility(e.target.value as typeof visibility)} className="h-11 rounded-xl border border-line px-3 font-medium"><option value="ESTABLISHMENT">Réservé à mon établissement</option><option value="PUBLIC">Public — tous les établissements</option></select></label> : <p className="sm:col-span-2 rounded-xl bg-brand-50 p-3 text-sm font-bold text-brand-800">Cet événement sera public et visible par tous les utilisateurs de Studify.</p>}
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={()=>setShowForm(false)}>Annuler</Button><Button type="submit" loading={saving}>Payer 1 000 FCFA et continuer</Button></div>
      </form></Card>}
      {loading ? <div className="py-16 text-center text-sm text-ink-muted">Chargement des événements…</div> : events.length === 0 ? <Card className="p-12 text-center"><CalendarDays className="mx-auto h-10 w-10 text-brand-500" /><h2 className="mt-4 text-lg font-black text-ink">Aucun événement pour le moment</h2><p className="mt-1 text-sm text-ink-muted">Les événements publiés apparaîtront ici.</p></Card> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{events.map(event=><Card key={event.id} className="overflow-hidden p-0"><div className="aspect-[16/9] bg-brand-50">{event.coverUrl ? <img src={event.coverUrl} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center"><CalendarDays className="h-12 w-12 text-brand-300" /></div>}</div><div className="space-y-3 p-5"><div className="flex items-center justify-between gap-2"><span className="rounded-full bg-brand-50 px-3 py-1 text-[11px] font-black text-brand-700">{event.establishment ? (event.establishment.acronym ?? event.establishment.name) : 'Événement public'}</span><span className="text-[11px] font-bold text-emerald-700">{event.ticketTypes.some((ticket) => ticket.priceCents > 0) ? "Billets payants disponibles" : "Entrée gratuite"}</span></div><h2 className="line-clamp-2 text-lg font-black text-ink">{event.title}</h2><p className="line-clamp-2 text-sm text-ink-muted">{event.description}</p><div className="space-y-1.5 text-xs font-semibold text-ink-muted"><p className="flex items-center gap-2"><CalendarDays className="h-4 w-4" />{dateLabel(event.startsAt)}</p><p className="flex items-center gap-2"><MapPin className="h-4 w-4" />{event.location}</p><p className="flex items-center gap-2"><Users className="h-4 w-4" />{event.ticketTypes.reduce((sum,t)=>sum+t.quota-t.soldCount,0)} places restantes</p></div><button type="button" onClick={() => setSelectedEventId(event.id)} className="block w-full rounded-xl bg-black px-4 py-3 text-center text-sm font-black text-white transition-colors hover:bg-neutral-800">Voir l’événement</button></div></Card>)}</div>}
    </div>
  </main>
}
