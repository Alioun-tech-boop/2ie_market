import { useRef, useState } from 'react'
import { Camera, CameraOff, CheckCircle2, ScanLine, XCircle } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { eventsApi } from '../lib/events'
import { userErrorMessage } from '../lib/auth'

type Detector = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> }
const scanResultLabels: Record<string, string> = { VALID: 'Billet accepté', REPEATED: 'Billet déjà contrôlé', INVALID: 'Billet invalide ou réservation introuvable', REVOKED: 'Billet annulé ou indisponible' }
type DetectorWindow = Window & { BarcodeDetector?: new (options?: { formats: string[] }) => Detector }

export default function TicketScannerPage({ accessToken, embedded = false }: { accessToken?: string; embedded?: boolean }) {
  const Wrapper = embedded ? 'section' : 'main'
  const [password,setPassword]=useState('')
  const [scannerLabel,setScannerLabel]=useState('')
  const shared=Boolean(accessToken)
  const video=useRef<HTMLVideoElement>(null)
  const stream=useRef<MediaStream|null>(null)
  const [active,setActive]=useState(false)
  const [manual,setManual]=useState('')
  const [busy,setBusy]=useState(false)
  const [result,setResult]=useState<Awaited<ReturnType<typeof eventsApi.scan>>|null>(null)
  const [error,setError]=useState('')
  async function stop(){stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;setActive(false)}
  async function verify(value:string){if(!value.trim()||busy)return;setBusy(true);setError('');try{setResult(shared && accessToken ? await eventsApi.scanShared(accessToken,value.trim(),password,scannerLabel) : await eventsApi.scan(value.trim()));await stop()}catch(e){setError(userErrorMessage(e, 'Le billet n’a pas pu être contrôlé. Vérifiez le code du billet et votre connexion puis réessayez.'))}finally{setBusy(false)}}
  async function start(){
    setError('');setResult(null)
    if(shared&&password.length<8){setError('Saisissez le mot de passe transmis par le représentant.');return}
    const DetectorCtor=(window as DetectorWindow).BarcodeDetector
    if(!DetectorCtor){setError('La lecture caméra automatique n’est pas prise en charge par ce navigateur. Utilisez le champ de saisie ci-dessous.');return}
    try{
      stream.current=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
      if(video.current){video.current.srcObject=stream.current;await video.current.play()}
      setActive(true)
      const detector=new DetectorCtor({formats:['qr_code']})
      const loop=async()=>{
        if(!stream.current||!video.current)return
        try{const codes=await detector.detect(video.current);if(codes[0]?.rawValue){await verify(codes[0].rawValue);return}}catch{/* La caméra peut ne pas encore fournir une image exploitable. */}
        if(stream.current)window.setTimeout(()=>void loop(),450)
      }
      window.setTimeout(()=>void loop(),450)
    }catch{setError('Impossible d’accéder à la caméra. Autorisez son utilisation ou saisissez le code du billet.')}
  }
  return <Wrapper className={embedded ? "min-w-0 space-y-5" : "min-h-screen bg-canvas py-8"}><div className="container-premium max-w-xl space-y-5"><div><p className="text-xs font-black uppercase tracking-[.18em] text-brand-600">{shared?"Équipe de contrôle":"Espace représentant"}</p><h1 className="mt-1 text-3xl font-black text-ink">Contrôle des billets</h1><p className="mt-2 text-sm text-ink-muted">Chaque scan est enregistré. Une réservation acceptée est marquée comme contrôlée ; toute nouvelle tentative est refusée.</p></div>
    <Card className="space-y-4 p-5">{shared&&<div className="grid gap-2 sm:grid-cols-2"><label className="grid gap-1 text-sm font-bold text-ink">Mot de passe<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Mot de passe communiqué par le représentant" className="h-11 rounded-xl border border-line px-3"/></label><label className="grid gap-1 text-sm font-bold text-ink">Votre nom / équipe<input value={scannerLabel} onChange={e=>setScannerLabel(e.target.value)} placeholder="Ex. Équipe entrée principale" className="h-11 rounded-xl border border-line px-3"/></label></div>}<video ref={video} playsInline muted className={active?'aspect-video w-full rounded-2xl bg-black object-cover':'hidden'}/><div className="flex gap-2"><Button fullWidth onClick={()=>void start()} disabled={active||(shared&&password.length<8)} iconLeft={<Camera className="h-4 w-4"/>}>Ouvrir la caméra</Button><Button variant="outline" onClick={()=>void stop()} disabled={!active} iconLeft={<CameraOff className="h-4 w-4"/>}>Arrêter</Button></div><div className="space-y-2 border-t border-line pt-4"><label className="text-sm font-bold text-ink">Ou saisir le code du billet</label><input value={manual} onChange={e=>setManual(e.target.value)} placeholder="Référence ou contenu QR" className="h-12 w-full rounded-xl border border-line px-3 font-mono text-sm"/><Button fullWidth loading={busy} disabled={shared&&password.length<8} onClick={()=>void verify(manual)} iconLeft={<ScanLine className="h-4 w-4"/>}>Vérifier le billet</Button></div></Card>
    {error&&<p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {result&&<Card className="p-5"><div className="flex items-center gap-3">{result.valid?<CheckCircle2 className="h-7 w-7 text-emerald-600"/>:<XCircle className="h-7 w-7 text-rose-600"/>}<div><p className="font-black text-ink">{result.message}</p><p className="text-xs font-bold text-ink-muted">{scanResultLabels[result.result] ?? 'Résultat du contrôle'}</p></div></div>{result.ticket&&<div className="mt-4 space-y-1 rounded-xl bg-neutral-50 p-4 text-sm"><p><strong>Événement :</strong> {result.ticket.event.title}</p><p><strong>Participant :</strong> {result.ticket.attendee}</p><p><strong>Catégorie :</strong> {result.ticket.category}</p>{result.ticket.quantity ? <p><strong>Nombre de billets :</strong> {result.ticket.quantity}</p> : null}<p><strong>Référence :</strong> {result.ticket.reference}</p></div>}<Button fullWidth variant="outline" className="mt-4" onClick={()=>{setResult(null);setManual('')}}>Contrôler un autre billet</Button></Card>}
  </div></Wrapper>
}
