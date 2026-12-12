import { useEffect, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { CalendarDays, CheckCircle2, MapPin, Share2, Ticket, Wallet } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { eventsApi, type StudifyEvent } from '../lib/events'
import { userErrorMessage } from '../lib/auth'

type TicketStock = Awaited<ReturnType<typeof eventsApi.ticketStock>>

export default function EventDetailPage({ eventId, onBack }: { eventId?: string; onBack?: () => void } = {}) {
  const routeParams = useParams({ strict: false }) as { id?: string }
  const id = eventId ?? routeParams.id ?? ''
  const [event,setEvent]=useState<StudifyEvent|null>(null)
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState('')
  const [error,setError]=useState('')
  const [issued,setIssued]=useState<{reference:string;quantity:number;qrPayload:string}|null>(null)
  const [isRepresentative,setIsRepresentative]=useState(false)
  const [stock,setStock]=useState<TicketStock|null>(null)
  const [lotCount,setLotCount]=useState('1')
  const [buyingLots,setBuyingLots]=useState(false)
  const [scannerAccess,setScannerAccess]=useState<{eligible:boolean;active:boolean;expiresAt:string|null}|null>(null)
  const [scannerCredentials,setScannerCredentials]=useState<{url:string;password:string;expiresAt:string;eventTitle:string}|null>(null)
  const [scannerBusy,setScannerBusy]=useState(false)
  const [standQuantity,setStandQuantity]=useState<Record<string,string>>({})
  const [buyingStand,setBuyingStand]=useState('')
  const [retryingFee,setRetryingFee]=useState(false)

  useEffect(()=>{
    let active=true
    Promise.all([
      eventsApi.get(id),
      eventsApi.representation().catch(()=>({establishment:null})),
    ]).then(async ([result,representation])=>{
      if(!active)return
      setEvent(result.event)
      const isRep=Boolean(representation.establishment && representation.establishment.id===(result.event.establishment?.id ?? null))
      setIsRepresentative(isRep)
      if(isRep){
        try { const current=await eventsApi.ticketStock(id); if(active)setStock(current) } catch { if(active)setStock(null) }
        try { const access=await eventsApi.scannerAccess(id); if(active)setScannerAccess(access) } catch { if(active)setScannerAccess(null) }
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
      setIssued({reference:result.booking.reference,quantity:result.booking.quantity??result.booking.tickets.length,qrPayload:`studify-booking:${result.booking.reference}`})
    }catch(e){setError(userErrorMessage(e, 'La réservation n’a pas pu être effectuée. Vérifiez la disponibilité des billets puis réessayez.'))}
    finally{setBusy('')}
  }

  async function shareEvent(){
    if(!event)return
    const url = `${window.location.origin}/evenements/${event.id}`
    const shareData = { title: event.title, text: `Découvre cet événement sur Studify : ${event.title}`, url }
    try {
      if (navigator.share) await navigator.share(shareData)
      else { await navigator.clipboard.writeText(url); window.alert('Lien de l’événement copié.') }
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') return
      try { await navigator.clipboard.writeText(url); window.alert('Lien de l’événement copié.') }
      catch { window.prompt('Copiez le lien de cet événement :', url) }
    }
  }

  async function retryCreationFee(){
    setRetryingFee(true);setError('')
    try{
      const result=await eventsApi.retryCreationFee(id)
      window.location.assign(result.checkoutUrl)
    }catch(e){setError(userErrorMessage(e, 'Le paiement des frais de création n’a pas pu être relancé. Vérifiez son statut avant de recommencer.'));setRetryingFee(false)}
  }

  async function purchaseStand(offerId:string){
    const quantity=Number(standQuantity[offerId]??'1')
    const offer=event?.standOffers.find(item=>item.id===offerId)
    if(!offer||!Number.isInteger(quantity)||quantity<1||quantity>10||quantity>offer.quota-offer.soldCount){
      setError('Choisissez une quantité disponible, comprise entre 1 et 10 stands.')
      return
    }
    setBuyingStand(offerId);setError('')
    try{
      const result=await eventsApi.purchaseStand(id,offerId,quantity)
      window.location.assign(result.checkoutUrl)
    }catch(e){setError(userErrorMessage(e, 'Le paiement du stand n’a pas pu être créé. Vérifiez la disponibilité de l’offre puis réessayez.'));setBuyingStand('')}
  }

  async function purchaseLots(){
    const count=Number(lotCount)
    if(!Number.isInteger(count)||count<1||count>500){setError('Choisissez entre 1 et 500 lots.');return}
    setBuyingLots(true);setError('')
    try{
      const result=await eventsApi.purchaseLots(id,count)
      window.location.assign(result.checkoutUrl)
    }catch(e){setError(userErrorMessage(e, 'L’achat des lots de billets n’a pas pu être lancé. Vérifiez la quantité et réessayez.'));setBuyingLots(false)}
  }


  async function createScannerAccess(){
    setScannerBusy(true);setError('')
    try{const credentials=await eventsApi.createScannerAccess(id);setScannerCredentials(credentials);setScannerAccess({eligible:true,active:true,expiresAt:credentials.expiresAt})}
    catch(e){setError(userErrorMessage(e, 'L’accès au scanner n’a pas pu être créé. Vérifiez votre autorisation puis réessayez.'))}
    finally{setScannerBusy(false)}
  }
  async function revokeScannerAccess(){
    setScannerBusy(true)
    try{await eventsApi.revokeScannerAccess(id);setScannerAccess(current=>current?{...current,active:false}:current);setScannerCredentials(null)}
    catch(e){setError(userErrorMessage(e, 'Le lien du scanner n’a pas pu être désactivé. Réessayez dans quelques instants.'))}
    finally{setScannerBusy(false)}
  }

  if(loading)return <main className="container-premium py-16 text-center text-sm text-ink-muted">Chargement…</main>
  if(!event)return <main className="container-premium py-16"><Card className="p-8 text-center"><h1 className="text-xl font-black">Événement indisponible</h1><p className="mt-2 text-sm text-ink-muted">{error}</p><button type="button" onClick={onBack ?? (() => window.location.assign("/evenements"))} className="mt-4 inline-block text-sm font-bold text-brand-700">Retour aux événements</button></Card></main>

  return <main className="min-w-0 bg-canvas py-8"><div className="container-premium max-w-4xl space-y-5">
    <button type="button" onClick={onBack ?? (() => window.location.assign("/evenements"))} className="text-sm font-bold text-brand-700">← Tous les événements</button>
    <Card className="overflow-hidden p-0">
      <div className="aspect-[16/8] bg-brand-50">{event.coverUrl?<img src={event.coverUrl} alt="" className="h-full w-full object-cover"/>:<div className="flex h-full items-center justify-center"><CalendarDays className="h-16 w-16 text-brand-300"/></div>}</div>
      <div className="space-y-4 p-5 sm:p-8">
        <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-black text-brand-700">{event.establishment ? (event.establishment.acronym ?? event.establishment.name) : 'Événement public'}</span>
        <h1 className="text-3xl font-black text-ink">{event.title}</h1>
        <button type="button" onClick={() => void shareEvent()} className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-extrabold text-ink transition hover:bg-neutral-50"><Share2 className="h-4 w-4"/>Partager l’événement</button>
        <div className="flex flex-wrap gap-4 text-sm font-semibold text-ink-muted"><span className="flex items-center gap-2"><CalendarDays className="h-4 w-4"/>{new Date(event.startsAt).toLocaleString('fr-FR')}</span><span className="flex items-center gap-2"><MapPin className="h-4 w-4"/>{event.location}</span></div>
        <p className="whitespace-pre-wrap text-sm leading-7 text-ink-muted">{event.description}</p>
      </div>
    </Card>

    {isRepresentative&&event.status==='DRAFT'&&(event.creationFeeStatus==='INITIATING'||event.creationFeeStatus==='PENDING')&&<Card className="space-y-2 border-brand-100 p-5"><h2 className="font-black text-ink">Paiement des frais de création en cours</h2><p className="text-sm text-ink-muted">Les frais de 1 000 FCFA sont en attente de confirmation par SasPay. La publication sera automatique après confirmation et, si nécessaire, après l’achat d’un lot de billets.</p></Card>}

    {isRepresentative&&event.status==='DRAFT'&&(event.creationFeeStatus==='FAILED'||event.creationFeeStatus==='UNPAID')&&<Card className="space-y-3 border-amber-200 p-5"><div><h2 className="font-black text-ink">Paiement de création non confirmé</h2><p className="mt-1 text-sm text-ink-muted">L’événement reste en brouillon. Relancez le paiement de 1 000 FCFA pour permettre sa publication dès que les autres conditions sont remplies.</p></div><Button loading={retryingFee} onClick={()=>void retryCreationFee()}>Régler à nouveau les 1 000 FCFA</Button></Card>}

    {event.standOffers.length>0&&<Card className="space-y-4 p-5 sm:p-7">
      <div><h2 className="text-xl font-black text-ink">Stands exposants</h2><p className="mt-1 text-sm text-ink-muted">Réservez un espace d’exposition pour présenter vos produits ou services. Les stands sont indépendants des billets d’entrée.</p></div>
      {event.standOffers.map(offer=>{
        const available=Math.max(0,offer.quota-offer.soldCount)
        return <div key={offer.id} className="grid gap-3 rounded-2xl border border-line p-4 sm:grid-cols-[1fr_auto] sm:items-center">
          <div><h3 className="font-black text-ink">{offer.name}</h3>{offer.description&&<p className="mt-1 text-sm text-ink-muted">{offer.description}</p>}<p className="mt-2 text-xs font-semibold text-ink-muted">{available} stand(s) disponible(s)</p><p className="mt-1 text-lg font-black text-brand-700">{offer.priceCents.toLocaleString('fr-FR')} FCFA <span className="text-xs font-semibold text-ink-muted">/ stand</span></p></div>
          <div className="flex items-end gap-2"><label className="grid gap-1 text-xs font-bold text-ink">Quantité<input aria-label={`Quantité de ${offer.name}`} type="number" min="1" max={Math.min(10,available)} value={standQuantity[offer.id]??'1'} onChange={e=>setStandQuantity(current=>({...current,[offer.id]:e.target.value}))} className="h-10 w-20 rounded-lg border border-line px-2" disabled={available===0}/></label><Button size="sm" loading={buyingStand===offer.id} disabled={available===0||Boolean(buyingStand)} onClick={()=>void purchaseStand(offer.id)}>{available===0?'Épuisé':'Acheter'}</Button></div>
        </div>
      })}
    </Card>}

    {isRepresentative&&<Card className="space-y-4 border-brand-100 p-5 sm:p-7">
      <div className="flex items-center gap-2"><Wallet className="h-5 w-5 text-brand-700"/><h2 className="text-xl font-black text-ink">Stock de tickets du représentant</h2></div>
      <p className="text-sm text-ink-muted">Vous devez acheter les lots avant de pouvoir vendre des billets payants. Chaque lot contient 200 tickets et coûte 100 FCFA. Vous fixez librement le prix de revente lors de la création de la catégorie.</p>
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-brand-50 p-3"><p className="text-[10px] font-bold text-ink-muted">Achetés</p><p className="mt-1 text-xl font-black text-ink">{stock?.totals.purchased??0}</p></div>
        <div className="rounded-xl bg-emerald-50 p-3"><p className="text-[10px] font-bold text-ink-muted">Disponibles</p><p className="mt-1 text-xl font-black text-emerald-700">{stock?.totals.available??0}</p></div>
        <div className="rounded-xl bg-slate-100 p-3"><p className="text-[10px] font-bold text-ink-muted">Vendus</p><p className="mt-1 text-xl font-black text-ink">{stock?.totals.sold??0}</p></div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="grid flex-1 gap-1 text-sm font-bold text-ink">Nombre de lots<input type="number" min="1" max="500" value={lotCount} onChange={e=>setLotCount(e.target.value)} className="h-11 rounded-xl border border-line px-3 font-semibold"/></label>
        <div className="text-sm font-bold text-ink">{Math.max(0,Number(lotCount)||0)*200} tickets · {Math.max(0,Number(lotCount)||0)*100} FCFA</div>
        <Button loading={buyingLots} onClick={()=>void purchaseLots()}>Acheter les lots</Button>
      </div>
      <p className="text-[11px] text-ink-muted">Le stock est crédité uniquement après confirmation du paiement SasPay.</p>
      <div className="space-y-3 rounded-2xl border border-line p-4">
        <div><h3 className="font-black text-ink">Équipe de contrôle des billets</h3><p className="mt-1 text-xs text-ink-muted">Après achat d’au moins un lot payé, créez un lien et un mot de passe à partager avec vos collaborateurs. Ils pourront scanner les billets sans compte Studify.</p></div>
        {scannerAccess?.eligible ? <div className="flex flex-wrap items-center gap-2"><span className={scannerAccess.active?'rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700':'rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600'}>{scannerAccess.active?'Accès actif':'Accès non configuré ou révoqué'}</span>{scannerAccess.expiresAt&&<span className="text-xs text-ink-muted">Expire le {new Date(scannerAccess.expiresAt).toLocaleString('fr-FR')}</span>}</div>:<p className="text-xs font-semibold text-amber-700">L’accès sera disponible après confirmation du paiement de votre premier lot.</p>}
        <div className="flex flex-wrap gap-2"><Button size="sm" loading={scannerBusy} disabled={!scannerAccess?.eligible} onClick={()=>void createScannerAccess()}>{scannerAccess?.active?'Renouveler le lien et le mot de passe':'Créer l’accès collaborateur'}</Button>{scannerAccess?.active&&<Button size="sm" variant="outline" loading={scannerBusy} onClick={()=>void revokeScannerAccess()}>Révoquer l’accès</Button>}</div>
        {scannerCredentials&&<div className="space-y-3 rounded-xl bg-brand-50 p-4"><p className="text-sm font-black text-ink">Accès à transmettre à vos collaborateurs</p><label className="grid gap-1 text-xs font-bold text-ink">Lien du scanner<span className="break-all rounded-lg bg-white p-3 font-mono text-xs">{scannerCredentials.url}</span></label><Button size="sm" variant="outline" onClick={()=>void navigator.clipboard.writeText(scannerCredentials.url)}>Copier le lien</Button><label className="grid gap-1 text-xs font-bold text-ink">Mot de passe<span className="rounded-lg bg-white p-3 font-mono text-lg tracking-widest">{scannerCredentials.password}</span></label><Button size="sm" variant="outline" onClick={()=>void navigator.clipboard.writeText(scannerCredentials.password)}>Copier le mot de passe</Button><p className="text-[11px] text-ink-muted">Le mot de passe ne sera affiché qu’une seule fois. Conservez-le avant de quitter cette page. Pour le changer, renouvelez l’accès : l’ancien lien et l’ancien mot de passe seront invalidés.</p></div>}
      </div>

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
    {issued&&<Card className="space-y-4 p-5"><div className="flex items-center gap-2"><CheckCircle2 className="h-6 w-6 text-emerald-600"/><h2 className="text-lg font-black text-ink">Réservation confirmée</h2></div><p className="text-sm text-ink-muted">Votre réservation comprend {issued.quantity} billet(s) et utilise un seul QR code partagé.</p><div className="flex flex-col items-center gap-3 rounded-xl border border-line p-4 sm:flex-row"><img alt={`QR code partagé pour ${issued.quantity} billets`} className="h-44 w-44" src={`https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodeURIComponent(issued.qrPayload)}`}/><div><p className="font-black text-ink">{issued.quantity} entrée(s)</p><p className="mt-1 break-all font-mono text-xs text-ink-muted">{issued.reference}</p></div></div><Link to="/billets" className="inline-flex items-center gap-2 text-sm font-black text-brand-700"><Ticket className="h-4 w-4"/>Voir mes billets</Link></Card>}
  </div></main>
}
