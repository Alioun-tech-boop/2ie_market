import { useCallback, useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CalendarDays, MapPin, Ticket, ChevronDown, ChevronUp } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { eventsApi } from '../lib/events'

export default function MyTicketsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const Wrapper = embedded ? 'section' : 'main'
  const [bookings,setBookings]=useState<Awaited<ReturnType<typeof eventsApi.myTickets>>['bookings']>([])
  const [standBookings,setStandBookings]=useState<Awaited<ReturnType<typeof eventsApi.myStandBookings>>['bookings']>([])
  const [error,setError]=useState('')
  const [selected,setSelected]=useState<string|null>(null)
  const loadBookings = useCallback(async (silent = false) => {
    try {
      const [tickets, stands] = await Promise.all([
        eventsApi.myTickets(),
        eventsApi.myStandBookings().catch(() => ({ bookings: [] })),
      ])
      setBookings(tickets.bookings)
      setStandBookings(stands.bookings)
      setError('')
    } catch {
      if (!silent) setError('Impossible de charger vos réservations.')
    }
  }, [])
  useEffect(() => { void loadBookings() }, [loadBookings])
  // Les webhooks peuvent arriver après le retour de SasPay : actualiser
  // billets et stands tant qu'une réservation n'a pas encore son statut final.
  useEffect(() => {
    const pending = bookings.some((booking) => booking.paymentStatus === 'PENDING')
      || standBookings.some((booking) => booking.paymentStatus === 'PENDING')
    if (!pending) return
    const timer = window.setInterval(() => { void loadBookings(true) }, 4000)
    return () => window.clearInterval(timer)
  }, [bookings, standBookings, loadBookings])
  return <Wrapper className={embedded ? "min-w-0 space-y-6" : "min-h-screen bg-canvas py-8 sm:py-12"}><div className="container-premium max-w-4xl space-y-6">
    <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-[.18em] text-brand-600">Votre espace</p><h1 className="mt-1 text-3xl font-black text-ink">Mes billets</h1><p className="mt-2 text-sm text-ink-muted">Ouvrez une réservation pour consulter les informations de l’événement et son QR code partagé.</p></div><Link to="/evenements" className="text-sm font-black text-brand-700">Événements</Link></div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {standBookings.length>0&&<section className="space-y-3"><div><h2 className="text-xl font-black text-ink">Mes stands exposants</h2><p className="mt-1 text-sm text-ink-muted">Vos réservations d’espaces d’exposition, séparées de vos billets d’entrée.</p></div>{standBookings.map(booking=><Card key={booking.id} className="overflow-hidden p-0"><div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">{booking.event.coverUrl&&<img src={booking.event.coverUrl} alt={`Affiche ${booking.event.title}`} className="h-24 w-full rounded-xl object-cover sm:w-36"/>}<div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-black text-ink">{booking.event.title}</h3><span className={booking.paymentStatus==='PAID'?'rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-black text-emerald-700':'rounded-full bg-amber-50 px-3 py-1 text-[11px] font-black text-amber-700'}>{booking.paymentStatus==='PAID'?'Payé':'En attente'}</span></div><p className="mt-1 text-sm font-semibold text-ink-muted">{booking.standOffer.name} · {booking.quantity} stand(s)</p>{booking.standOffer.description&&<p className="mt-1 text-xs text-ink-muted">{booking.standOffer.description}</p>}<p className="mt-1 text-xs text-ink-muted">{new Date(booking.event.startsAt).toLocaleString('fr-FR')} · {booking.event.location}</p><p className="mt-2 text-sm font-black text-brand-700">{booking.totalCents.toLocaleString('fr-FR')} FCFA</p><p className="mt-1 break-all font-mono text-[11px] text-ink-muted">Référence : {booking.reference}</p></div></div></Card>)}</section>}
    {bookings.length===0 && standBookings.length===0 && !error && <Card className="p-12 text-center"><Ticket className="mx-auto h-10 w-10 text-brand-500"/><h2 className="mt-4 text-lg font-black text-ink">Aucun billet pour le moment</h2><Link to="/evenements" className="mt-3 inline-block text-sm font-bold text-brand-700">Découvrir les événements</Link></Card>}
    {bookings.map(booking=>{
      const open=selected===booking.id
      const paid=booking.paymentStatus==='PAID'||booking.paymentStatus==='FREE_CONFIRMED'
      return <Card key={booking.id} className="overflow-hidden p-0">
        <button type="button" onClick={()=>setSelected(open?null:booking.id)} className="flex w-full items-center justify-between gap-3 p-5 text-left sm:p-6">
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-black text-ink">{booking.event.title}</h2><span className={paid?'rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-black text-emerald-700':'rounded-full bg-amber-50 px-3 py-1 text-[11px] font-black text-amber-700'}>{booking.paymentStatus==='PAID'?'Payé':booking.paymentStatus==='FREE_CONFIRMED'?'Gratuit confirmé':'En attente'}</span></div><p className="mt-1 text-xs font-semibold text-ink-muted">{booking.ticketType.name} · {booking.quantity} entrée(s) · Réservation {booking.reference}</p><p className="mt-1 text-xs text-ink-muted">{new Date(booking.event.startsAt).toLocaleString('fr-FR')} · {booking.event.location}</p></div>
          {open?<ChevronUp className="h-5 w-5 shrink-0"/>:<ChevronDown className="h-5 w-5 shrink-0"/>}
        </button>
        {open&&<div className="space-y-5 border-t border-line p-5 sm:p-6">
          {booking.event.coverUrl&&<img src={booking.event.coverUrl} alt={'Affiche '+booking.event.title} className="max-h-64 w-full rounded-2xl object-cover"/>}
          <div><p className="text-xs font-black uppercase tracking-wider text-brand-700">Informations de l’événement</p><h3 className="mt-1 text-xl font-black text-ink">{booking.event.title}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink-muted">{booking.event.description}</p></div>
          <div className="grid gap-3 rounded-2xl bg-brand-50 p-4 text-sm sm:grid-cols-2">
            <p className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0"/><span><b>Date :</b> {new Date(booking.event.startsAt).toLocaleString('fr-FR')}{booking.event.endsAt?' – '+new Date(booking.event.endsAt).toLocaleString('fr-FR'):''}</span></p>
            <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0"/><span><b>Lieu :</b> {booking.event.location}</span></p>
            <p><b>Établissement :</b> {booking.event.establishment ? (booking.event.establishment.acronym ?? booking.event.establishment.name) : 'Événement public'}</p>
            <p><b>Catégorie :</b> {booking.ticketType.name}</p>
            <p><b>Quantité achetée :</b> {booking.quantity} billet(s)</p>
            <p><b>Montant payé :</b> {booking.totalCents.toLocaleString('fr-FR')} FCFA</p>
            <p><b>Référence de réservation :</b> {booking.reference}</p>
          </div>
          <div className="rounded-2xl border border-line p-4"><div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-black text-ink">QR code partagé de la réservation</h3><span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-black text-brand-700">{booking.quantity} billet(s)</span></div><div className="flex flex-col items-center gap-3 sm:flex-row"><img alt={`QR code partagé pour ${booking.quantity} billets`} className="h-52 w-52 rounded-xl bg-white p-2" src={`https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(`studify-booking:${booking.reference}`)}`}/><div className="text-center sm:text-left"><p className="text-sm font-black text-ink">{booking.quantity} entrée(s) dans un seul QR code</p><p className="mt-1 text-xs leading-5 text-ink-muted">Présentez ce QR code une seule fois à l’entrée. Le scan valide toute la réservation et affiche le nombre total de billets.</p><p className="mt-2 break-all font-mono text-xs font-bold text-ink-muted">{booking.reference}</p></div></div></div>
          {!paid&&<p className="rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">Le paiement n’est pas encore confirmé : les QR codes ne sont pas utilisables.</p>}
        </div>}
      </Card>
    })}
  </div></Wrapper>
}
