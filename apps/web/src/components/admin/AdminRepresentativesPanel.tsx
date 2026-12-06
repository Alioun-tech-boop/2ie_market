import { useEffect, useState } from 'react'
import { BadgeCheck, Building2, UserRound } from 'lucide-react'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { marketApi, type Establishment } from '../../lib/market'
import { userErrorMessage } from '../../lib/auth'
import { adminApi } from '../../lib/admin'

type Candidate = { id: string; firstName: string; lastName: string; email: string; role: string }
export function AdminRepresentativesPanel() {
  const [schools,setSchools]=useState<Establishment[]>([])
  const [schoolId,setSchoolId]=useState('')
  const [candidates,setCandidates]=useState<Candidate[]>([])
  const [current,setCurrent]=useState<{id:string;firstName:string;lastName:string;email:string}|null>(null)
  const [selected,setSelected]=useState('')
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  async function loadSchools(){try{const r=await marketApi.establishments();setSchools(r.establishments);if(!schoolId&&r.establishments[0])setSchoolId(r.establishments[0].id)}catch(e){setError(userErrorMessage(e, 'La liste des établissements n’a pas pu être chargée. Actualisez la page puis réessayez.'))}finally{setLoading(false)}}
  async function loadCandidates(id:string){if(!id)return;setError('');try{const r=await adminApi.representativeCandidates(id);setCandidates(r.users);setCurrent(r.establishment.representativeUser);setSelected(r.establishment.representativeUser?.id??'')}catch(e){setError(userErrorMessage(e, 'Les utilisateurs de cet établissement n’ont pas pu être chargés. Vérifiez votre connexion puis réessayez.'))}}
  useEffect(()=>{void loadSchools()},[])
  useEffect(()=>{if(schoolId)void loadCandidates(schoolId)},[schoolId])
  async function save(){setSaving(true);setError('');try{const r=await adminApi.setRepresentative(schoolId,selected||null);setCurrent(r.establishment.representativeUser);setSelected(r.establishment.representativeUser?.id??'')}catch(e){setError(userErrorMessage(e, 'La désignation du représentant n’a pas pu être enregistrée. Vérifiez l’établissement et l’utilisateur sélectionnés puis réessayez.'))}finally{setSaving(false)}}
  return <div className="space-y-5">
    <Card className="space-y-4 p-5 sm:p-6"><div className="flex items-start gap-3"><Building2 className="mt-1 h-5 w-5 text-brand-600"/><div><h2 className="font-black text-ink">Désignation du représentant</h2><p className="mt-1 text-sm text-ink-muted">Un représentant actif par établissement. Son rôle de compte (client ou commerçant) reste inchangé.</p></div></div>
    {loading?<p className="text-sm text-ink-muted">Chargement…</p>:<><label className="grid gap-1 text-sm font-bold text-ink">Établissement<select value={schoolId} onChange={e=>setSchoolId(e.target.value)} className="h-11 rounded-xl border border-line px-3">{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    {current?<div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3"><p className="text-xs font-black text-emerald-800">Représentant actuellement désigné</p><p className="mt-1 text-sm font-bold text-ink">{current.firstName} {current.lastName}</p><p className="text-xs text-ink-muted">{current.email}</p></div>:<p className="rounded-xl bg-neutral-50 p-3 text-sm text-ink-muted">Aucun représentant désigné.</p>}
    <label className="grid gap-1 text-sm font-bold text-ink">Choisir un utilisateur existant<select value={selected} onChange={e=>setSelected(e.target.value)} className="h-11 rounded-xl border border-line px-3"><option value="">Aucun représentant</option>{candidates.map(c=><option key={c.id} value={c.id}>{c.firstName} {c.lastName} — {c.email}</option>)}</select></label>
    <Button loading={saving} onClick={()=>void save()} iconLeft={<BadgeCheck className="h-4 w-4"/>}>Enregistrer la désignation</Button></>}
    {error&&<p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}</Card>
    <Card className="p-5"><div className="flex items-start gap-3"><UserRound className="h-5 w-5 text-brand-600"/><div><h3 className="font-black text-ink">Droits du représentant</h3><p className="mt-1 text-sm leading-6 text-ink-muted">Il peut créer et gérer les événements de son établissement, suivre les réservations, et contrôler les billets. Il ne reçoit pas les droits d’administration de Studify.</p></div></div></Card>
  </div>
}
