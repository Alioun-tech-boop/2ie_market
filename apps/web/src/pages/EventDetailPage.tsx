import { useEffect, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { CalendarDays, CheckCircle2, MapPin, Ticket } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { eventsApi, type StudifyEvent } from '../lib/events'

export default function EventDetailPage() {
  const { id } = useParams({ from: '/evenements/$id' })
  const [event,setEvent]=useState<StudifyEvent|null>(null)
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState('')
  const [error,setError]=useState('')
  const [issued,setIssued]=useState<Array<{reference:string;qrPayload:string}>|null>(null)
  useEffect(()=>{eventsApi.get(id).then(r=>setEvent(r.event)).catch(()=>setError('Cet événement est introuvable ou réservé aux membres de son établissement.')).finally(()=>setLoading(false))},[id])
  async function reserve(ticketTypeId:string){setBusy(ticketTypeId);setError('');try{const r=await eventsApi.book(id,ticketTypeId);setIssued(r.booking.tickets)}catch(e){setError(e instanceof Error?e.message:'La réservation a échoué.')}finally{setBusy('')}}
  if(loading)return <main className="container-premium py-16 text-center text-sm text-ink-muted">Chargement…</main>
  if(!event)return <main className="container-premium py-16"><Card className="p-8 text-center"><h1 className="text-xl font-black">Événement indisponible</h1><p className="mt-2 text-sm text-ink-muted">{error}</p><Link to="/evenements" className="mt-4 inline-block text-sm font-bold text-brand-700">Retour aux événements</Link></Card></main>
  return <main className="min-h-screen bg-canvas py-8"><div className="container-premium max-w-4xl space-y-5"><Link to="/evenements" className="text-sm font-bold text-brand-700">← Tous les événements</Link><Card className="overflow-hidden p-0"><div className="aspect-[16/8] bg-brand-50">{event.coverUrl?<img src={event.coverUrl} alt="" className="h-full w-full object-cover"/>:<div className="flex h-full items-center justify-center"><CalendarDays className="h-16 w-16 text-brand-300"/></div>}</div><div className="space-y-4 p-5 sm:p-8"><span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-black text-brand-700">{event.establishment.acronym??event.establishment.name}</span><h1 className="text-3xl font-black text-ink">{event.title}</h1><div className="flex flex-wrap gap-4 text-sm font-semibold text-ink-muted"><span className="flex items-center gap-2"><CalendarDays className="h-4 w-4"/>{new Date(event.startsAt).toLocaleString('fr-FR')}</span><span className="flex items-center gap-2"><MapPin className="h-4 w-4"/>{event.location}</span></div><p className="whitespace-pre-wrap text-sm leading-7 text-ink-muted">{event.description}</p></div></Card>
  <Card className="space-y-4 p-5 sm:p-7"><h2 className="text-xl font-black text-ink">Billetterie</h2>{event.ticketTypes.map(type=><div key={type.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4"><div><p className="font-black text-ink">{type.name}</p><p className="mt-1 text-xs text-ink-muted">{Math.max(0,type.quota-type.soldCount)} places restantes</p></div><div className="text-right"><p className="font-black text-ink">{type.priceCents===0?'Gratuit':`${type.priceCents.toLocaleString('fr-FR')} FCFA`}</p>{type.priceCents===0?<Button size="sm" loading={busy===type.id} onClick={()=>void reserve(type.id)}>Réserver</Button>:<p className="mt-1 text-[11px] font-bold text-amber-700">Paiement bientôt disponible avec Sas Pay</p>}</div></div>)}</Card>
  {error&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
  {issued&&<Card className="space-y-4 p-5"><div className="flex items-center gap-2"><CheckCircle2 className="h-6 w-6 text-emerald-600"/><h2 className="text-lg font-black text-ink">Réservation confirmée</h2></div><p className="text-sm text-ink-muted">Chaque billet possède son propre QR code. Il reste valide après plusieurs scans.</p><div className="grid gap-3 sm:grid-cols-2">{issued.map(ticket=><div key={ticket.reference} className="flex items-center gap-3 rounded-xl border border-line p-3"><img alt="QR code du billet" className="h-28 w-28" src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(ticket.qrPayload)}`}/><div><p className="text-[10px] font-black uppercase text-ink-muted">Billet individuel</p><p className="mt-1 break-all font-mono text-xs font-black">{ticket.reference}</p></div></div>)}</div><Link to="/billets" className="inline-flex items-center gap-2 text-sm font-black text-brand-700"><Ticket className="h-4 w-4"/>Voir tous mes billets</Link></Card>}
  </div></main>
}
