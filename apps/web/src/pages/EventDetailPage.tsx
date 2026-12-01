import { useEffect, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { CalendarDays, CheckCircle2, MapPin, Ticket, Wallet } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { eventsApi, type StudifyEvent } from '../lib/events'

type TicketStock = Awaited<ReturnType<typeof eventsApi.ticketStock>>

export default function EventDetailPage() {
  const { id } = useParams({ from: '/evenements/$id' })
  const [event,setEvent]=useState<StudifyEvent|null>(null)
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState('')
  const [error,setError]=useState('')
  const [issued,setIssued]=useState<Array<{reference:string;qrPayload:string}>|null>(null)
  const [isRepresentative,setIsRepresentative]=useState(false)
  const [stock,setStock]=useState<TicketStock|null>(null)
  const [lotCount,setLotCount]=useState('2')
  const [buyingLots,setBuyingLots]=useState(false)

  async function loadStock() {
    try { setStock(await eventsApi.ticketStock(id)) } catch { setStock(null) }
  }

  useEffect(()=>{
    let active=true
    Promise.all([
      eventsApi.get(id),
      eventsApi.representation().catch(()=>({establishment:null})),
    ]).then(async ([result,representation])=>{
      if(!active)return
      setEvent(result.event)
      const isRep=Boolean(representation.establishment && representation.establishment.id===result.event.establishment.id)
      setIsRepresentative(isRep)
      if(isRep){
        try { const current=await eventsApi.ticketStock(id); if(active)setStock(current) } catch { if(active)setStock(null) }
      }
    }).catch(()=>{if(active)setError('Cet événement est introuvable ou réservé aux membres de son établissement.')})
      .finally(()=>{if(active)setLoading(false)})
    return ()=>{active=false}
  },[id])

  async function reserve(ticketTypeId:string){
    setBusy(ticketTypeId);setError('')
    try{
      const result=await eventsApi.book(id,ticketTypeId)
      if(result.checkoutUrl){window.location.assign(result.checkoutUrl);return}
      setIssued(result.booking.tickets)
    }catch(e){setError(e instanceof Error?e.message:'La réservation a échoué.')}
    finally{setBusy('')}
  }

  async function purchaseLots(){
    const count=Number(lotCount)
    if(!Number.isInteger(count)||count<2||count>500){setError('Choisissez entre 1 et 500 lots.');return}
    setBuyingLots(true);setError('')
    try{
      const result=await eventsApi.purchaseLots(id,count)
      window.location.assign(result.checkoutUrl)
    }catch(e){setError(e instanceof Error?e.message:'Impossible de créer le paiement des lots.');setBuyingLots(false)}
  }

  if(loading)return <main className="container-premium py-16 text-center text-sm text-ink-muted">Chargement…</main>
  if(!event)return <main className="container-premium py-16"><Card className="p-8 text-center"><h1 className="text-xl font-black">Événement indisponible</h1><p className="mt-2 text-sm text-ink-muted">{error}</p><Link to="/evenements" className="mt-4 inline-block text-sm font-bold text-brand-700">Retour aux événements</Link></Card></main>

  return <main className="min-h-screen bg-canvas py-8"><div className="container-premium max-w-4xl space-y-5">
    <Link to="/evenements" className="text-sm font-bold text-brand-700">← Tous les événements</Link>
    <Card className="overflow-hidden p-0">
      <div className="aspect-[16/8] bg-brand-50">{event.coverUrl?<img src={event.coverUrl} alt="" className="h-full w-full object-cover"/>:<div className="flex h-full items-center justify-center"><CalendarDays className="h-16 w-16 text-brand-300"/></div>}</div>
      <div className="space-y-4 p-5 sm:p-8">
        <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-black text-brand-700">{event.establishment.acronym??event.establishment.name}</span>
        <h1 className="text-3xl font-black text-ink">{event.title}</h1>
        <div className="flex flex-wrap gap-4 text-sm font-semibold text-ink-muted"><span className="flex items-center gap-2"><CalendarDays className="h-4 w-4"/>{new Date(event.startsAt).toLocaleString('fr-FR')}</span><span className="flex items-center gap-2"><MapPin className="h-4 w-4"/>{event.location}</span></div>
        <p className="whitespace-pre-wrap text-sm leading-7 text-ink-muted">{event.description}</p>
      </div>
    </Card>

    {isRepresentative&&<Card className="space-y-4 border-brand-100 p-5 sm:p-7">
      <div className="flex items-center gap-2"><Wallet className="h-5 w-5 text-brand-700"/><h2 className="text-xl font-black text-ink">Stock de tickets du représentant</h2></div>
      <p className="text-sm text-ink-muted">Vous devez acheter les lots avant de pouvoir vendre des billets payants. Chaque lot contient 200 tickets et coûte 100 FCFA. SasPay exige un paiement minimum de 200 FCFA : l’achat minimum est donc de 2 lots (400 tickets). Vous fixez librement le prix de revente lors de la création de la catégorie.</p>
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-brand-50 p-3"><p className="text-[10px] font-bold text-ink-muted">Achetés</p><p className="mt-1 text-xl font-black text-ink">{stock?.totals.purchased??0}</p></div>
        <div className="rounded-xl bg-emerald-50 p-3"><p className="text-[10px] font-bold text-ink-muted">Disponibles</p><p className="mt-1 text-xl font-black text-emerald-700">{stock?.totals.available??0}</p></div>
        <div className="rounded-xl bg-slate-100 p-3"><p className="text-[10px] font-bold text-ink-muted">Vendus</p><p className="mt-1 text-xl font-black text-ink">{stock?.totals.sold??0}</p></div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="grid flex-1 gap-1 text-sm font-bold text-ink">Nombre de lots<input type="number" min="2" max="500" value={lotCount} onChange={e=>setLotCount(e.target.value)} className="h-11 rounded-xl border border-line px-3 font-semibold"/></label>
        <div className="text-sm font-bold text-ink">{Math.max(0,Number(lotCount)||0)*200} tickets · {Math.max(0,Number(lotCount)||0)*100} FCFA</div>
        <Button loading={buyingLots} onClick={()=>void purchaseLots()}>Acheter les lots</Button>
      </div>
      <p className="text-[11px] text-ink-muted">Le stock est crédité uniquement après confirmation du paiement SasPay.</p>
    </Card>}

    <Card className="space-y-4 p-5 sm:p-7">
      <h2 className="text-xl font-black text-ink">Billetterie</h2>
      {event.ticketTypes.map(type=><div key={type.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4">
        <div><p className="font-black text-ink">{type.name}</p><p className="mt-1 text-xs text-ink-muted">{Math.max(0,type.quota-type.soldCount)} places restantes</p></div>
        <div className="text-right"><p className="font-black text-ink">{type.priceCents===0?'Gratuit':`${type.priceCents.toLocaleString('fr-FR')} FCFA`}</p>
          <Button size="sm" loading={busy===type.id} disabled={type.priceCents>0&&isRepresentative} onClick={()=>void reserve(type.id)}>{type.priceCents===0?'Réserver':'Acheter'}</Button>
        </div>
      </div>)}
      {isRepresentative&&<p className="text-[11px] text-ink-muted">Les tickets payants sont destinés aux participants ; le représentant les approvisionne depuis son stock.</p>}
    </Card>

    {error&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {issued&&<Card className="space-y-4 p-5"><div className="flex items-center gap-2"><CheckCircle2 className="h-6 w-6 text-emerald-600"/><h2 className="text-lg font-black text-ink">Réservation confirmée</h2></div><p className="text-sm text-ink-muted">Chaque billet possède son propre QR code. Retrouvez vos billets dans votre espace.</p><div className="grid gap-3 sm:grid-cols-2">{issued.map(ticket=><div key={ticket.reference} className="flex items-center gap-3 rounded-xl border border-line p-3"><img alt="QR code du billet" className="h-28 w-28" src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(ticket.qrPayload)}`}/><div><p className="text-[10px] font-black uppercase text-ink-muted">Billet individuel</p><p className="mt-1 break-all font-mono text-xs font-black">{ticket.reference}</p></div></div>)}</div><Link to="/billets" className="inline-flex items-center gap-2 text-sm font-black text-brand-700"><Ticket className="h-4 w-4"/>Voir tous mes billets</Link></Card>}
  </div></main>
}
