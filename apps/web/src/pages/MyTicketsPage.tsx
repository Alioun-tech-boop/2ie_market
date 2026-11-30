import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CalendarDays, MapPin, Ticket } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { eventsApi } from '../lib/events'

export default function MyTicketsPage() {
  const [bookings,setBookings]=useState<Awaited<ReturnType<typeof eventsApi.myTickets>>['bookings']>([])
  const [error,setError]=useState('')
  useEffect(()=>{eventsApi.myTickets().then(r=>setBookings(r.bookings)).catch(()=>setError('Impossible de charger vos billets.'))},[])
  return <main className="min-h-screen bg-canvas py-8 sm:py-12"><div className="container-premium max-w-4xl space-y-6">
    <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-[.18em] text-brand-600">Votre espace</p><h1 className="mt-1 text-3xl font-black text-ink">Mes billets</h1><p className="mt-2 text-sm text-ink-muted">Retrouvez vos billets et leurs QR codes individuels.</p></div><Link to="/evenements" className="text-sm font-black text-brand-700">Événements</Link></div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {bookings.length===0 && !error && <Card className="p-12 text-center"><Ticket className="mx-auto h-10 w-10 text-brand-500"/><h2 className="mt-4 text-lg font-black text-ink">Aucun billet pour le moment</h2><Link to="/evenements" className="mt-3 inline-block text-sm font-bold text-brand-700">Découvrir les événements</Link></Card>}
    {bookings.map(booking=><Card key={booking.id} className="space-y-4 p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="text-lg font-black text-ink">{booking.event.title}</h2><p className="mt-1 text-xs font-semibold text-ink-muted">{booking.ticketType.name} · Réservation {booking.reference}</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700">Confirmée</span></div><div className="flex flex-wrap gap-4 text-xs font-semibold text-ink-muted"><span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4"/>{new Date(booking.event.startsAt).toLocaleString('fr-FR')}</span><span className="flex items-center gap-1.5"><MapPin className="h-4 w-4"/>{booking.event.location}</span></div><div className="grid gap-3 sm:grid-cols-2">{booking.tickets.map(ticket=><div key={ticket.id} className="flex items-center gap-4 rounded-2xl border border-line p-3"><img alt="QR code unique du billet" className="h-28 w-28 rounded-lg bg-white" src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(ticket.qrPayload)}`}/><div className="min-w-0"><p className="text-[10px] font-black uppercase tracking-wider text-ink-muted">Billet individuel</p><p className="mt-1 break-all font-mono text-xs font-black text-ink">{ticket.reference}</p><p className="mt-2 text-[11px] font-bold text-emerald-700">{ticket.status==='VALID'?'Valide':'Annulé'}</p><p className="mt-1 text-[10px] text-ink-muted">QR code réutilisable</p></div></div>)}</div></Card>)}
  </div></main>
}
